import { useEffect, useMemo, useState } from 'react';
import { useQueries } from '@tanstack/react-query';
import { Alert, Button, Card, Empty, Input, Pagination, Spin, Tag, Typography } from 'antd';
import { SearchOutlined } from '@ant-design/icons';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { usePermission } from '../../../core/auth/usePermission.js';
import HighlightedText from '../components/HighlightedText.jsx';
import { searchGlobal } from '../api.js';
import '../search.css';

const { Title, Text } = Typography;

function productCode(product) {
  return product.ProductCode || `SP${String(product.ProductID).padStart(6, '0')}`;
}

function parsePage(value) {
  const page = Number(value);
  return Number.isInteger(page) && page > 0 ? page : 1;
}

function makeGroups(results, counts, canReadStudents, canReadTeachers, canReadUsers, canReadClasses) {
  const groups = [
    {
      key: 'products',
      label: 'Sản phẩm',
      path: '/products',
      count: counts.products,
      items: (results?.products || []).map((record) => ({
        key: `product-${record.ProductID}`,
        label: record.ProductName,
        highlight: record._highlight?.ProductName ?? record.ProductName,
        detail: productCode(record),
        searchValue: productCode(record),
        path: '/products',
      })),
    },
    {
      key: 'courses',
      label: 'Môn học',
      path: '/courses',
      count: counts.courses,
      items: (results?.courses || []).map((record) => ({
        key: `course-${record.id}`,
        label: record.courseName,
        highlight: record._highlight?.courseName ?? record.courseName,
        detail: record.courseCode,
        searchValue: record.courseCode,
        path: '/courses',
      })),
    },
  ];

  if (canReadClasses) {
    groups.push({
      key: 'classes',
      label: 'Lớp học',
      path: '/classes',
      count: counts.classes,
      items: (results?.classes || []).map((record) => ({
        key: `class-${record.id}`,
        label: record.className,
        highlight: record._highlight?.className ?? record.className,
        detail: record.classCode,
        searchValue: record.classCode,
        path: '/classes',
      })),
    });
  }

  if (canReadTeachers) {
    groups.push({
      key: 'teachers',
      label: 'Giảng viên',
      path: '/teachers',
      count: counts.teachers,
      items: (results?.teachers || []).map((record) => ({
        key: `teacher-${record.id}`,
        label: record.fullName,
        highlight: record._highlight?.fullName ?? record.fullName,
        detail: record.teacherCode,
        searchValue: record.teacherCode,
        path: '/teachers',
      })),
    });
  }

  if (canReadStudents) {
    groups.push({
      key: 'students',
      label: 'Sinh viên',
      path: '/students',
      count: counts.students,
      items: (results?.students || []).map((record) => ({
        key: `student-${record.id}`,
        label: record.fullName,
        highlight: record._highlight?.fullName ?? record.fullName,
        detail: record._highlight?.studentCode ?? record.studentCode,
        searchValue: record.studentCode,
        path: '/students',
      })),
    });
  }

  if (canReadUsers) {
    groups.push({
      key: 'users',
      label: 'Người dùng',
      path: '/users',
      count: counts.users,
      items: (results?.users || []).map((record) => ({
        key: `user-${record.id}`,
        label: record.fullName,
        highlight: record._highlight?.fullName ?? record.fullName,
        detail: record._highlight?.username ?? record.username,
        searchValue: record.username,
        path: '/users',
      })),
    });
  }

  return groups.filter((group) => group.items.length > 0);
}

function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { can, scopeOf } = usePermission();
  const queryText = searchParams.get('q') || '';
  const pageSize = 10;
  const [draftQuery, setDraftQuery] = useState(queryText);

  useEffect(() => setDraftQuery(queryText), [queryText]);

  const indexNames = useMemo(() => {
    const indexes = ['products', 'courses'];
    if (can('class.read')) indexes.push('classes');
    if (can('teacher.read')) indexes.push('teachers');
    if (can('student.read') && scopeOf('student.read') !== 'own') indexes.push('students');
    if (can('user.read')) indexes.push('users');
    return indexes;
  }, [can, scopeOf]);
  const queries = useQueries({
    queries: indexNames.map((index) => {
      const page = parsePage(searchParams.get(`page_${index}`));
      return {
        queryKey: ['search-global-page', queryText, index, page, pageSize],
        queryFn: ({ signal }) => searchGlobal(queryText, { signal, index, page, pageSize }),
        enabled: Boolean(queryText.trim()),
      };
    }),
  });

  const { results, counts } = useMemo(() => {
    const nextResults = {};
    const nextCounts = {};
    indexNames.forEach((index, position) => {
      const payload = queries[position]?.data;
      nextResults[index] = payload?.data?.[index] || [];
      nextCounts[index] = Number(payload?.meta?.counts?.[index] || 0);
    });
    return { results: nextResults, counts: nextCounts };
  }, [indexNames, queries]);
  const isLoading = queries.some((query) => query.isLoading);
  const isFetching = queries.some((query) => query.isFetching);
  const error = queries.find((query) => query.error)?.error;
  const hasLoaded = queries.some((query) => query.data);
  const groups = useMemo(
    () => makeGroups(
      results,
      counts,
      can('student.read') && scopeOf('student.read') !== 'own',
      can('teacher.read'),
      can('user.read'),
      can('class.read'),
    ),
    [results, counts, can, scopeOf],
  );
  const displayError = error?.response?.data?.message || error?.message;

  function submitSearch(event) {
    event.preventDefault();
    const nextQuery = draftQuery.trim();
    const nextParams = new URLSearchParams();
    if (nextQuery) nextParams.set('q', nextQuery);
    setSearchParams(nextParams);
  }

  function changeGroupPage(index, nextPage) {
    const nextParams = new URLSearchParams(searchParams);
    const pageKey = `page_${index}`;
    if (nextPage > 1) nextParams.set(pageKey, String(nextPage));
    else nextParams.delete(pageKey);
    setSearchParams(nextParams);
  }

  function openResult(item) {
    const params = new URLSearchParams();
    if (item.searchValue) params.set('q', item.searchValue);
    if (item.path === '/products') {
      params.set('page', '1');
      params.set('pageSize', '10');
    }
    const search = params.toString();
    navigate(`${item.path}${search ? `?${search}` : ''}`);
  }

  const resultCount = groups.reduce((total, group) => total + Number(group.count ?? group.items.length), 0);

  return (
    <main className="search-page">
      <div className="search-page-heading">
        <div>
          <Title level={2}>Tìm kiếm</Title>
          <Text type="secondary">Tìm sản phẩm, môn học, lớp học, sinh viên, giảng viên và người dùng theo quyền truy cập.</Text>
        </div>
      </div>

      <Card className="search-filter-card">
        <form className="search-filter-form" onSubmit={submitSearch}>
          <Input
            allowClear
            maxLength={200}
            value={draftQuery}
            onChange={(event) => setDraftQuery(event.target.value)}
            placeholder="Nhập từ khóa tìm kiếm"
            prefix={<SearchOutlined />}
            aria-label="Từ khóa tìm kiếm"
          />
          <Button type="primary" htmlType="submit">Tìm kiếm</Button>
        </form>
      </Card>

      {displayError && <Alert type="error" showIcon message={displayError} />}
      <div className="search-results-heading">
        <Text>
          {queryText ? `Kết quả cho “${queryText}”` : 'Nhập từ khóa để tìm kiếm'}
          {queryText && hasLoaded ? ` · ${resultCount} kết quả` : ''}
        </Text>
        {(isLoading || isFetching) && <Spin size="small" aria-label="Đang tìm kiếm" />}
      </div>

      {queryText && !isLoading && !displayError && groups.length === 0 && (
        <Card><Empty description="Không tìm thấy kết quả" /></Card>
      )}

      {groups.map((group) => {
        const page = parsePage(searchParams.get(`page_${group.key}`));
        return (
          <section className="search-global-group" key={group.key} aria-label={group.label}>
            <div className="search-global-group-heading">
              <Title level={4}>{group.label}</Title>
              <Tag>{group.count ?? group.items.length} kết quả</Tag>
            </div>
            <div className="search-global-results">
              {group.items.map((item) => (
                <button
                  className="search-global-result"
                  type="button"
                  key={item.key}
                  onClick={() => openResult(item)}
                >
                  <span><HighlightedText value={item.highlight} /></span>
                  {item.detail && <Text type="secondary"><HighlightedText value={item.detail} /></Text>}
                </button>
              ))}
            </div>
            {Number(group.count) > pageSize && (
              <Pagination
                className="search-global-pagination"
                current={page}
                pageSize={pageSize}
                total={Number(group.count)}
                showSizeChanger={false}
                size="small"
                onChange={(nextPage) => changeGroupPage(group.key, nextPage)}
              />
            )}
          </section>
        );
      })}
    </main>
  );
}

export default SearchPage;
