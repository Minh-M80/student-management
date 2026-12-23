import { useEffect, useState } from 'react';
import { Alert, Card, Col, Row, Select, Space, Statistic, Table, Typography } from 'antd';
import { gradesApi } from '../api.js';

function MyGradesPage() {
  const [rows, setRows] = useState([]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [total, setTotal] = useState(0);
  const [semester, setSemester] = useState('');
  const [semesters, setSemesters] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(false);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    gradesApi
      .list({ page, pageSize, semester: semester || undefined })
      .then((response) => {
        if (!active) return;
        const result = response.data;
        setRows(result.data);
        setTotal(result.meta.total);
        setSemesters((current) =>
          Array.from(new Set([...current, ...result.data.map((row) => row.semester).filter(Boolean)])).sort().reverse(),
        );
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || 'Không tải được bảng điểm.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [page, pageSize, semester]);

  useEffect(() => {
    let active = true;
    setSummaryLoading(true);
    gradesApi
      .summary({ semester: semester || undefined })
      .then((response) => {
        if (active) setSummary(response.data.data);
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || 'Không tải được điểm trung bình.');
      })
      .finally(() => {
        if (active) setSummaryLoading(false);
      });

    return () => { active = false; };
  }, [semester]);

  const columns = [
    { title: 'Mã môn', render: (_, row) => row.course?.courseCode || '—', width: 110 },
    { title: 'Môn học', render: (_, row) => row.course?.courseName || '—' },
    { title: 'Học kỳ', dataIndex: 'semester', width: 120 },
    { title: 'Tín chỉ', render: (_, row) => row.course?.credits ?? '—', width: 80 },
    { title: 'Giữa kỳ', dataIndex: 'midtermScore', render: (value) => value ?? '—', width: 90 },
    { title: 'Cuối kỳ', dataIndex: 'finalScore', render: (value) => value ?? '—', width: 90 },
    { title: 'Tổng kết', dataIndex: 'totalScore', render: (value) => value ?? '—', width: 95 },
    { title: 'Điểm chữ', dataIndex: 'letterGrade', render: (value) => value || '—', width: 90 },
    { title: 'Ghi chú', dataIndex: 'note', render: (value) => value || '—' },
  ];

  return (
    <Space direction="vertical" size="middle" className="page-stack">
      <Typography.Title level={3}>Điểm của tôi</Typography.Title>
      {error && <Alert type="error" showIcon message={error} />}
      <Row gutter={[16, 16]}>
        <Col xs={24} sm={8}>
          <Card loading={summaryLoading}>
            {summary?.averageScore == null ? (
              <Statistic title="Điểm trung bình có trọng số" value="—" />
            ) : (
              <Statistic title="Điểm trung bình có trọng số" value={summary.averageScore} precision={2} suffix="/ 10" />
            )}
          </Card>
        </Col>
        <Col xs={12} sm={8}>
          <Card loading={summaryLoading}>
            <Statistic title="Tín chỉ đã tính" value={summary?.totalCredits ?? 0} />
          </Card>
        </Col>
        <Col xs={12} sm={8}>
          <Card loading={summaryLoading}>
            <Statistic title="Môn đã đủ điểm" value={summary?.gradedCourseCount ?? 0} />
          </Card>
        </Col>
      </Row>
      <Space wrap>
        <Select
          allowClear
          placeholder="Tất cả học kỳ"
          value={semester || undefined}
          style={{ width: 220 }}
          options={semesters.map((value) => ({ value, label: value }))}
          onChange={(value) => {
            setSemester(value || '');
            setPage(1);
          }}
        />
      </Space>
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
    </Space>
  );
}

export default MyGradesPage;
