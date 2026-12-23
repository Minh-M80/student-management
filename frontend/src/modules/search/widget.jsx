import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Button, Empty, Input, Modal, Spin, Typography } from 'antd';
import { SearchOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { usePermission } from '../../core/auth/usePermission.js';
import HighlightedText from './components/HighlightedText.jsx';
import { searchGlobal } from './api.js';
import './search.css';

const { Text } = Typography;

function isEditableTarget(target) {
  const tagName = target?.tagName?.toLowerCase();
  return target?.isContentEditable || ['input', 'textarea', 'select'].includes(tagName);
}

function makeGroups(results, canReadStudents, canReadTeachers, canReadUsers, canReadClasses) {
  const groups = [
    {
      key: 'products',
      label: 'Sản phẩm',
      path: '/products',
      items: (results?.products || []).map((record) => ({
        key: `product-${record.ProductID}`,
        label: record.ProductName,
        highlight: record._highlight?.ProductName ?? record.ProductName,
        detail: record.ProductCode || `SP${String(record.ProductID).padStart(6, '0')}`,
        searchValue: record.ProductCode || `SP${String(record.ProductID).padStart(6, '0')}`,
        path: '/products',
      })),
    },
    {
      key: 'courses',
      label: 'Môn học',
      items: (results?.courses || []).map((record) => ({
        key: `course-${record.id}`,
        label: record.courseName,
        highlight: record._highlight?.courseName ?? record.courseName,
        detail: record.courseCode || record.teacherName || '',
        searchValue: record.courseCode,
        path: '/courses',
      })),
    },
  ];

  if (canReadClasses) {
    groups.push({
      key: 'classes',
      label: 'Lớp học',
      items: (results?.classes || []).map((record) => ({
        key: `class-${record.id}`,
        label: record.className,
        highlight: record._highlight?.className ?? record.className,
        detail: record._highlight?.classCode ?? record.classCode,
        searchValue: record.classCode,
        path: '/classes',
      })),
    });
  }

  if (canReadTeachers) {
    groups.push({
      key: 'teachers',
      label: 'Giảng viên',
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

function SearchWidget() {
  const { can, scopeOf } = usePermission();
  const navigate = useNavigate();
  const inputRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [activeIndex, setActiveIndex] = useState(-1);

  const openSearch = useCallback(() => {
    if (!can('search.use')) return;
    setQuery('');
    setResults(null);
    setError('');
    setActiveIndex(-1);
    setOpen(true);
  }, [can]);

  const closeSearch = useCallback(() => setOpen(false), []);

  useEffect(() => {
    const handleShortcut = (event) => {
      if (
        event.key !== '/' ||
        event.altKey || event.ctrlKey || event.metaKey || event.isComposing ||
        isEditableTarget(event.target)
      ) return;
      event.preventDefault();
      openSearch();
    };
    document.addEventListener('keydown', handleShortcut);
    return () => document.removeEventListener('keydown', handleShortcut);
  }, [openSearch]);

  useEffect(() => {
    if (!open) return undefined;
    const frame = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [open]);

  useEffect(() => {
    const normalizedQuery = query.trim();
    if (!open || !normalizedQuery) {
      setResults(null);
      setError('');
      setLoading(false);
      return undefined;
    }

    const controller = new AbortController();
    setLoading(true);
    setError('');
    setResults(null);
    setActiveIndex(-1);
    const timer = window.setTimeout(async () => {
      try {
        const payload = await searchGlobal(normalizedQuery, { signal: controller.signal });
        if (!controller.signal.aborted) setResults(payload?.data || {});
      } catch (requestError) {
        if (!controller.signal.aborted) {
          setResults(null);
          setError(requestError.response?.data?.message || 'Không thể tải gợi ý tìm kiếm.');
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 250);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, query]);

  const groups = useMemo(
    () => makeGroups(
      results,
      can('student.read') && scopeOf('student.read') !== 'own',
      can('teacher.read'),
      can('user.read'),
      can('class.read'),
    ),
    [results, can, scopeOf],
  );
  const flatResults = useMemo(() => groups.flatMap((group) => group.items), [groups]);

  useEffect(() => {
    setActiveIndex(flatResults.length ? 0 : -1);
  }, [query, flatResults.length]);

  function openFullSearch() {
    const search = query.trim();
    closeSearch();
    navigate(search ? `/search?q=${encodeURIComponent(search)}` : '/search');
  }

  function selectResult(result) {
    closeSearch();
    if (result.searchValue) {
      const params = new URLSearchParams({ q: result.searchValue });
      if (result.key.startsWith('product-')) {
        params.set('page', '1');
        params.set('pageSize', '10');
      }
      navigate(`${result.path}?${params.toString()}`);
      return;
    }

    navigate(result.path);
  }

  function handleInputKeyDown(event) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((current) => flatResults.length ? (current + 1) % flatResults.length : -1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((current) => flatResults.length ? (current <= 0 ? flatResults.length - 1 : current - 1) : -1);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (flatResults[activeIndex]) selectResult(flatResults[activeIndex]);
      else openFullSearch();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      closeSearch();
    }
  }

  if (!can('search.use')) return null;

  let resultIndex = 0;

  return (
    <>
      <Button
        className="search-launcher"
        icon={<SearchOutlined />}
        onClick={openSearch}
        aria-label="Mở tìm kiếm nhanh"
      >
        Tìm nhanh <kbd>/</kbd>
      </Button>

      <Modal
        title="Tìm nhanh"
        open={open}
        onCancel={closeSearch}
        footer={null}
        width={680}
        destroyOnClose={false}
      >
        <Input
          ref={inputRef}
          autoComplete="off"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={handleInputKeyDown}
          prefix={<SearchOutlined />}
          suffix={loading ? <Spin size="small" /> : null}
          placeholder="Tìm sản phẩm, môn học, lớp học, sinh viên, giảng viên hoặc người dùng..."
          aria-label="Từ khóa tìm nhanh"
          aria-controls="quick-search-results"
          aria-activedescendant={activeIndex >= 0 ? `quick-search-option-${activeIndex}` : undefined}
        />

        <div id="quick-search-results" className="quick-search-results" role="listbox" aria-label="Kết quả tìm nhanh">
          {error && <Alert type="error" showIcon message={error} />}
          {!query.trim() && <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Nhập từ khóa để tìm nhanh" />}
          {query.trim() && !loading && !error && flatResults.length === 0 && (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Không tìm thấy kết quả" />
          )}
          {groups.map((group) => {
            const groupStart = resultIndex;
            resultIndex += group.items.length;
            return (
              <section className="quick-search-group" key={group.key} aria-label={group.label}>
                <Text className="quick-search-group-title" type="secondary">{group.label}</Text>
                {group.items.map((item, itemIndex) => {
                  const itemIndexFlat = groupStart + itemIndex;
                  return (
                    <button
                      id={`quick-search-option-${itemIndexFlat}`}
                      className={`quick-search-option${activeIndex === itemIndexFlat ? ' is-active' : ''}`}
                      type="button"
                      role="option"
                      aria-selected={activeIndex === itemIndexFlat}
                      key={item.key}
                      onMouseEnter={() => setActiveIndex(itemIndexFlat)}
                      onClick={() => selectResult(item)}
                    >
                      <span><HighlightedText value={item.highlight} /></span>
                      {item.detail && <Text type="secondary"><HighlightedText value={item.detail} /></Text>}
                    </button>
                  );
                })}
              </section>
            );
          })}
          {query.trim() && flatResults.length > 0 && (
            <Button type="link" className="quick-search-all" onClick={openFullSearch}>
              Xem tất cả kết quả cho “{query.trim()}”
            </Button>
          )}
        </div>
        <Text className="quick-search-help" type="secondary">↑ ↓ di chuyển · Enter mở · Esc đóng</Text>
      </Modal>
    </>
  );
}

export default SearchWidget;

