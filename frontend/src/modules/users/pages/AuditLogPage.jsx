import { useCallback, useEffect, useState } from 'react';
import { Alert, Input, Select, Space, Table, Typography } from 'antd';
import { auditApi } from '../api.audit.js';

function AuditLogPage() {
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState({ page: 1, pageSize: 10, total: 0 });
  const [filters, setFilters] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const load = useCallback(async (page = meta.page, pageSize = meta.pageSize, query = filters) => {
    setLoading(true); setError('');
    try {
      const response = await auditApi.list({ page, pageSize, ...query });
      setRows(response.data.data); setMeta(response.data.meta);
    } catch (requestError) { setError(requestError.response?.data?.message || 'Không tải được nhật ký.'); }
    finally { setLoading(false); }
  }, [filters, meta.page, meta.pageSize]);
  useEffect(() => { load(); }, [load]);

  const columns = [
    { title: 'Thời gian', dataIndex: 'createdAt', render: (value) => value ? new Date(value).toLocaleString('vi-VN') : '' },
    { title: 'Người thực hiện', render: (_, row) => row.user?.fullName || row.user?.username || 'Tài khoản đã xóa' },
    { title: 'Thao tác', dataIndex: 'action' },
    { title: 'Đối tượng', dataIndex: 'resource' },
    { title: 'ID đối tượng', dataIndex: 'resourceId' },
    { title: 'Chi tiết', dataIndex: 'detail', render: (value) => value ? <pre className="audit-detail">{JSON.stringify(value, null, 2)}</pre> : '—' },
  ];
  function setFilter(key, value) {
    const next = { ...filters, [key]: value || undefined };
    setFilters(next); load(1, meta.pageSize, next);
  }
  return <Space direction="vertical" size="middle" className="page-stack">
    <Typography.Title level={3}>Nhật ký hệ thống</Typography.Title>
    {error && <Alert type="error" showIcon message={error} />}
    <Space wrap>
      <Input allowClear placeholder="Lọc thao tác" onChange={(event) => setFilter('action', event.target.value)} />
      <Select allowClear placeholder="Lọc đối tượng" style={{ width: 180 }} options={['user', 'role', 'student', 'teacher', 'auth'].map((value) => ({ value, label: value }))} onChange={(value) => setFilter('resource', value)} />
    </Space>
    <Table rowKey="id" columns={columns} dataSource={rows} loading={loading} pagination={{ current: meta.page, pageSize: meta.pageSize, total: meta.total, onChange: (page, pageSize) => load(page, pageSize) }} />
  </Space>;
}

export default AuditLogPage;
