import { useCallback, useEffect, useState } from 'react';
import { Alert, Button, Input, InputNumber, message, Popconfirm, Select, Space, Table, Typography } from 'antd';
import { studentsApi } from '../api.js';
import StudentFormModal from './StudentFormModal.jsx';
import { usePermission } from '../../../core/auth/usePermission.js';
import { useSearchParams } from 'react-router-dom';

function StudentPage() {
  const { can, scopeOf } = usePermission();
  const [searchParams] = useSearchParams();
  const own = scopeOf('student.read') === 'own';
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState({ page: 1, pageSize: 10, total: 0 });
  const [filters, setFilters] = useState(() => {
    const q = searchParams.get('q');
    return q && !own ? { q } : {};
  });
  const [editing, setEditing] = useState(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState([]);

  const load = useCallback(async (page = meta.page, pageSize = meta.pageSize, nextFilters = filters) => {
    setLoading(true);
    setError('');
    try {
      const response = await studentsApi.list({ page, pageSize, ...nextFilters });
      setRows(response.data.data);
      setMeta(response.data.meta);
    } catch (requestError) { setError(requestError.response?.data?.message || 'Không tải được danh sách sinh viên.'); }
    finally { setLoading(false); }
  }, [filters, meta.page, meta.pageSize]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (own) return;
    const q = searchParams.get('q') || '';
    setFilters((current) => (current.q || '') === q
      ? current
      : { ...current, q: q || undefined });
  }, [own, searchParams]);

  async function submit(values) {
    setSaving(true);
    setError('');
    const payload = { ...values };
    if (payload.classId === '') payload.classId = null;
    try {
      if (own || editing) await studentsApi.update(editing.id, payload);
      else await studentsApi.create(payload);
      message.success(own ? 'Đã cập nhật hồ sơ' : editing ? 'Đã cập nhật sinh viên' : 'Đã tạo sinh viên');
      setOpen(false); setEditing(null); setFieldErrors([]); await load();
    } catch (requestError) {
      const fieldErrors = requestError.response?.data?.errors || [];
      if (fieldErrors.length) setFieldErrors(fieldErrors);
      setError(requestError.response?.data?.message || 'Không lưu được sinh viên.');
    }
    finally { setSaving(false); }
  }
  async function remove(id) {
    try { await studentsApi.remove(id); message.success('Đã xóa sinh viên'); await load(); }
    catch (requestError) { setError(requestError.response?.data?.message || 'Không xóa được sinh viên.'); }
  }
  function edit(row) { setEditing(row); setOpen(true); }

  if (own) {
    return <Space direction="vertical" size="middle" className="page-stack">
      <Typography.Title level={3}>Hồ sơ của tôi</Typography.Title>
      {error && <Alert type="error" showIcon message={error} />}
      {rows.length === 1 ? <DescriptionsCard student={rows[0]} onEdit={() => edit(rows[0])} canEdit={can('student.update')} /> : <Alert type="warning" showIcon message="Tài khoản chưa có hồ sơ sinh viên liên kết." />}
      {rows.length === 1 && <StudentFormModal open={open} own student={editing} fieldErrors={fieldErrors} onCancel={() => setOpen(false)} onSubmit={submit} saving={saving} />}
    </Space>;
  }

  const columns = [
    { title: 'Mã sinh viên', dataIndex: 'studentCode' },
    { title: 'Họ và tên', render: (_, row) => row.user?.fullName },
    { title: 'Email', render: (_, row) => row.user?.email },
    { title: 'Lớp', render: (_, row) => row.class?.className || (row.classId ? 'ID ' + row.classId : 'Chưa xếp lớp') },
    { title: 'Trạng thái', dataIndex: 'status' },
    { title: 'Thao tác', render: (_, row) => <Space>
      {can('student.update') && <Button size="small" onClick={() => edit(row)}>Sửa</Button>}
      {can('student.delete') && <Popconfirm title="Xóa hồ sơ sinh viên và tài khoản liên kết?" onConfirm={() => remove(row.id)}><Button danger size="small">Xóa</Button></Popconfirm>}
    </Space> },
  ];
  return <Space direction="vertical" size="middle" className="page-stack">
    <Typography.Title level={3}>Quản lý sinh viên</Typography.Title>
    {error && <Alert type="error" showIcon message={error} />}
    <Space wrap>
      <Input.Search value={filters.q || ''} placeholder="Tìm mã, tên, email" allowClear onSearch={(q) => setFilters((current) => ({ ...current, q: q || undefined }))} />
      <InputNumber placeholder="ID lớp" min={1} onChange={(classId) => { const next = { ...filters, classId: classId || undefined }; setFilters(next); load(1, meta.pageSize, next); }} />
      <Select allowClear placeholder="Trạng thái" style={{ width: 170 }} options={[
        { value: 'studying', label: 'Đang học' }, { value: 'reserved', label: 'Bảo lưu' },
        { value: 'graduated', label: 'Đã tốt nghiệp' }, { value: 'dropped', label: 'Đã thôi học' },
      ]} onChange={(status) => { const next = { ...filters, status }; setFilters(next); load(1, meta.pageSize, next); }} />
      {can('student.create') && <Button type="primary" onClick={() => { setEditing(null); setOpen(true); }}>Thêm sinh viên</Button>}
    </Space>
    <Table rowKey="id" columns={columns} dataSource={rows} loading={loading} pagination={{ current: meta.page, pageSize: meta.pageSize, total: meta.total, onChange: (page, size) => load(page, size) }} />
    <StudentFormModal open={open} student={editing} fieldErrors={fieldErrors} onCancel={() => { setOpen(false); setEditing(null); }} onSubmit={submit} saving={saving} />
  </Space>;
}

function DescriptionsCard({ student, onEdit, canEdit }) {
  return <div className="profile-summary">
    <p><strong>Mã sinh viên:</strong> {student.studentCode}</p>
    <p><strong>Họ và tên:</strong> {student.user?.fullName}</p>
    <p><strong>Email:</strong> {student.user?.email}</p>
    <p><strong>Lớp:</strong> {student.class?.className || 'Chưa xếp lớp'}</p>
    {canEdit && <Button type="primary" onClick={onEdit}>Sửa hồ sơ</Button>}
  </div>;
}

export default StudentPage;
