import { useEffect, useState } from 'react';
import {
  Alert,
  AutoComplete,
  Button,
  InputNumber,
  Select,
  Space,
  Table,
  Typography,
  message,
} from 'antd';
import { classifyTotalScore, gradesApi } from '../api.js';

function scoreFor(row, drafts, field) {
  const draft = drafts[row.enrollmentId];
  if (draft && Object.prototype.hasOwnProperty.call(draft, field)) return draft[field];
  return row[field] ?? null;
}

function calculateTotal(midterm, finalScore) {
  if (midterm == null || finalScore == null) return null;
  const midtermHundredths = Math.round(Number(midterm) * 100);
  const finalHundredths = Math.round(Number(finalScore) * 100);
  return Math.round((midtermHundredths * 40 + finalHundredths * 60) / 100) / 100;
}

function GradeEntryPage({ canEdit }) {
  const [courses, setCourses] = useState([]);
  const [courseId, setCourseId] = useState();
  const [semester, setSemester] = useState('');
  const [semesterOptions, setSemesterOptions] = useState([]);
  const [rows, setRows] = useState([]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [total, setTotal] = useState(0);
  const [drafts, setDrafts] = useState({});
  const [refreshKey, setRefreshKey] = useState(0);
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function loadOptions() {
      setOptionsLoading(true);
      const [courseResult, gradeResult] = await Promise.allSettled([
        gradesApi.courses({ page: 1, pageSize: 15 }),
        gradesApi.list({ page: 1, pageSize: 15 }),
      ]);

      if (!active) return;
      if (courseResult.status === 'fulfilled') {
        setCourses(courseResult.value.data.data);
      } else {
        setError(courseResult.reason.response?.data?.message || 'Không tải được danh sách môn học.');
      }
      if (gradeResult.status === 'fulfilled') {
        const values = gradeResult.value.data.data.map((row) => row.semester).filter(Boolean);
        setSemesterOptions(Array.from(new Set(values)).sort().reverse());
      }
      setOptionsLoading(false);
    }
    loadOptions();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    if (!courseId || !semester.trim()) {
      setRows([]);
      setTotal(0);
      setLoading(false);
      return () => { active = false; };
    }

    setLoading(true);
    setError('');
    gradesApi
      .list({ page, pageSize, courseId, semester: semester.trim() })
      .then((response) => {
        if (!active) return;
        setRows(response.data.data);
        setTotal(response.data.meta.total);
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || 'Không tải được danh sách điểm.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [courseId, page, pageSize, refreshKey, semester]);

  function hasPendingChanges() {
    return Object.keys(drafts).length > 0;
  }

  function changeCourse(value) {
    if (hasPendingChanges()) {
      message.warning('Hãy lưu các thay đổi trước khi đổi môn học.');
      return;
    }
    setCourseId(value);
    setPage(1);
  }

  function changeSemester(value) {
    if (hasPendingChanges()) {
      message.warning('Hãy lưu các thay đổi trước khi đổi học kỳ.');
      return;
    }
    setSemester(value || '');
    setPage(1);
  }

  function changeScore(row, field, value) {
    setDrafts((current) => {
      const previous = current[row.enrollmentId] || {
        midtermScore: row.midtermScore ?? null,
        finalScore: row.finalScore ?? null,
      };
      return {
        ...current,
        [row.enrollmentId]: { ...previous, [field]: value },
      };
    });
  }

  async function saveAll() {
    const pending = Object.entries(drafts);
    if (!pending.length) return;
    setSaving(true);
    setError('');
    const results = await Promise.allSettled(
      pending.map(([enrollmentId, values]) =>
        gradesApi.update(enrollmentId, {
          midtermScore: values.midtermScore,
          finalScore: values.finalScore,
        }),
      ),
    );
    const failedIds = new Set();
    let savedCount = 0;
    results.forEach((result, index) => {
      if (result.status === 'fulfilled') savedCount += 1;
      else failedIds.add(pending[index][0]);
    });

    setDrafts((current) =>
      Object.fromEntries(Object.entries(current).filter(([id]) => failedIds.has(id))),
    );
    if (savedCount) {
      message.success(`Đã lưu điểm cho ${savedCount} sinh viên`);
      setRefreshKey((value) => value + 1);
    }
    if (failedIds.size) setError(`Không lưu được ${failedIds.size} dòng. Các dòng lỗi vẫn được giữ để thử lại.`);
    setSaving(false);
  }

  const columns = [
    { title: 'Mã sinh viên', render: (_, row) => row.student?.studentCode || '—', width: 130 },
    { title: 'Họ và tên', render: (_, row) => row.student?.fullName || '—' },
    {
      title: 'Giữa kỳ',
      width: 150,
      render: (_, row) => (
        <InputNumber
          min={0}
          max={10}
          step={0.01}
          precision={2}
          value={scoreFor(row, drafts, 'midtermScore')}
          disabled={!canEdit || saving}
          style={{ width: '100%' }}
          onChange={(value) => changeScore(row, 'midtermScore', value)}
        />
      ),
    },
    {
      title: 'Cuối kỳ',
      width: 150,
      render: (_, row) => (
        <InputNumber
          min={0}
          max={10}
          step={0.01}
          precision={2}
          value={scoreFor(row, drafts, 'finalScore')}
          disabled={!canEdit || saving}
          style={{ width: '100%' }}
          onChange={(value) => changeScore(row, 'finalScore', value)}
        />
      ),
    },
    {
      title: 'Tổng kết dự kiến',
      width: 150,
      render: (_, row) => {
        const calculated = calculateTotal(
          scoreFor(row, drafts, 'midtermScore'),
          scoreFor(row, drafts, 'finalScore'),
        );
        return calculated == null ? '—' : calculated.toFixed(2);
      },
    },
    {
      title: 'Điểm chữ',
      width: 100,
      render: (_, row) => {
        const total = calculateTotal(
          scoreFor(row, drafts, 'midtermScore'),
          scoreFor(row, drafts, 'finalScore'),
        );
        return classifyTotalScore(total).letterGrade || '—';
      },
    },
    {
      title: 'Nhận xét tự động',
      width: 180,
      render: (_, row) => {
        const total = calculateTotal(
          scoreFor(row, drafts, 'midtermScore'),
          scoreFor(row, drafts, 'finalScore'),
        );
        return classifyTotalScore(total).note || 'Chưa đủ điểm';
      },
    },
  ];

  return (
    <Space direction="vertical" size="middle" className="page-stack">
      <Typography.Title level={3}>Nhập điểm</Typography.Title>
      {error && <Alert type="error" showIcon message={error} />}
      {!canEdit && <Alert type="info" showIcon message="Bạn có quyền xem điểm nhưng chưa được cấp quyền nhập điểm." />}
      <Space wrap>
        <Select
          showSearch
          allowClear
          loading={optionsLoading}
          placeholder="Chọn môn học"
          value={courseId}
          style={{ width: 280 }}
          optionFilterProp="label"
          options={courses.map((course) => ({
            value: course.id,
            label: `${course.courseCode} — ${course.courseName}`,
          }))}
          onChange={changeCourse}
        />
        <AutoComplete
          allowClear
          value={semester || undefined}
          style={{ width: 220 }}
          options={semesterOptions.map((value) => ({ value }))}
          placeholder="Chọn hoặc nhập học kỳ"
          onChange={changeSemester}
        />
        <Button type="primary" onClick={saveAll} loading={saving} disabled={!canEdit || !hasPendingChanges()}>
          Lưu hàng loạt ({Object.keys(drafts).length})
        </Button>
      </Space>
      {!courseId || !semester.trim() ? (
        <Alert type="info" showIcon message="Chọn môn học và học kỳ để tải danh sách sinh viên." />
      ) : (
        <Table
          rowKey="enrollmentId"
          columns={columns}
          dataSource={rows}
          loading={loading}
          pagination={{
            current: page,
            pageSize,
            total,
            showSizeChanger: true,
            pageSizeOptions: ['10', '15'],
            onChange: (nextPage, nextPageSize) => {
              setPage(nextPageSize !== pageSize ? 1 : nextPage);
              setPageSize(nextPageSize);
            },
          }}
        />
      )}
    </Space>
  );
}

export default GradeEntryPage;
