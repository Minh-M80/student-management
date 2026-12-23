import { useCallback, useEffect, useState } from 'react';
import { Alert, Button, Form, Input, message, Modal, Popconfirm, Space, Table, Typography } from 'antd';
import { teachersApi } from '../api.js';
import { usePermission } from '../../../core/auth/usePermission.js';
import { useSearchParams } from 'react-router-dom';

function TeacherPage() {
  const { can } = usePermission();
  const [searchParams] = useSearchParams();
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState({ page: 1, pageSize: 10, total: 0 });
  const [q, setQ] = useState(() => searchParams.get('q') || '');
  const [editing, setEditing] = useState(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [form] = Form.useForm();

  const load = useCallback(async (page = meta.page, pageSize = meta.pageSize, search = q) => {
    setLoading(true); setError('');
    try {
      const response = await teachersApi.list({ page, pageSize, q: search || undefined });
      setRows(response.data.data); setMeta(response.data.meta);
    } catch (requestError) { setError(requestError.response?.data?.message || 'Không tải được danh sách giảng viên.'); }
    finally { setLoading(false); }
  }, [meta.page, meta.pageSize, q]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const nextQuery = searchParams.get('q') || '';
    setQ((current) => current === nextQuery ? current : nextQuery);
  }, [searchParams]);

  function addTeacher() { setEditing(null); form.resetFields(); setOpen(true); }
  function editTeacher(row) {
    setEditing(row);
    form.setFieldsValue({
      ...row, fullName: row.user?.fullName, email: row.user?.email,
      phone: row.user?.phone,
    });
    setOpen(true);
  }
  async function submit(values) {
    try {
      if (editing) await teachersApi.update(editing.id, values);
      else await teachersApi.create(values);
      message.success(editing ? 'Đã cập nhật giảng viên' : 'Đã tạo giảng viên và tài khoản');
      setOpen(false); setEditing(null); form.resetFields(); await load();
    } catch (requestError) {
      const fieldErrors = requestError.response?.data?.errors || [];
      if (fieldErrors.length) form.setFields(fieldErrors.map((item) => ({ name: item.field.split('.'), errors: [item.message] })));
      setError(requestError.response?.data?.message || 'Không lưu được giảng viên.');
    }
  }
  async function remove(id) {
    try { await teachersApi.remove(id); message.success('Đã xóa giảng viên'); await load(); }
    catch (requestError) { setError(requestError.response?.data?.message || 'Không xóa được giảng viên.'); }
  }

  const columns = [
    { title: 'Mã giảng viên', dataIndex: 'teacherCode' },
    { title: 'Họ và tên', render: (_, row) => row.user?.fullName },
    { title: 'Email', render: (_, row) => row.user?.email },
    { title: 'Khoa', dataIndex: 'department' },
    { title: 'Trình độ', dataIndex: 'degree' },
    { title: 'Chuyên môn', dataIndex: 'specialization' },
    { title: 'Thao tác', render: (_, row) => <Space>
      {can('teacher.update') && <Button size="small" onClick={() => editTeacher(row)}>Sửa</Button>}
      {can('teacher.delete') && <Popconfirm title="Xóa hồ sơ giảng viên và tài khoản liên kết?" onConfirm={() => remove(row.id)}><Button danger size="small">Xóa</Button></Popconfirm>}
    </Space> },
  ];

  return <Space direction="vertical" size="middle" className="page-stack">
    <Typography.Title level={3}>Quản lý giảng viên</Typography.Title>
    {error && <Alert type="error" showIcon message={error} />}
    <Space wrap>
      <Input.Search value={q} allowClear placeholder="Tìm mã, tên, username, email" onSearch={(value) => setQ(value)} />
      {can('teacher.create') && <Button type="primary" onClick={addTeacher}>Thêm giảng viên</Button>}
    </Space>
    <Table rowKey="id" columns={columns} dataSource={rows} loading={loading} pagination={{ current: meta.page, pageSize: meta.pageSize, total: meta.total, onChange: (page, size) => load(page, size) }} />
    <Modal title={editing ? 'Cập nhật giảng viên' : 'Thêm giảng viên'} open={open} onCancel={() => { setOpen(false); setEditing(null); }} onOk={() => form.submit()}>
      <Form form={form} layout="vertical" onFinish={submit}>
        {!editing && <>
          <Form.Item label="Tên đăng nhập" name="username" rules={[{ required: true }, { pattern: /^[a-z0-9_]{3,50}$/ }]}><Input /></Form.Item>
          <Form.Item label="Email" name="email" rules={[{ required: true }, { type: 'email' }]}><Input /></Form.Item>
          <Form.Item label="Mật khẩu khởi tạo" name="password" rules={[{ required: true }, { min: 8 }]}><Input.Password /></Form.Item>
        </>}
        <Form.Item label="Họ và tên" name="fullName" rules={[{ required: true }]}><Input /></Form.Item>
        {editing && <Form.Item label="Email" name="email" rules={[{ type: 'email' }]}><Input /></Form.Item>}
        <Form.Item label="Số điện thoại" name="phone"><Input /></Form.Item>
        <Form.Item label="Mã giảng viên" name="teacherCode" rules={[{ required: true }]}><Input /></Form.Item>
        <Form.Item label="Khoa" name="department"><Input /></Form.Item>
        <Form.Item label="Trình độ" name="degree"><Input /></Form.Item>
        <Form.Item label="Chuyên môn" name="specialization"><Input /></Form.Item>
      </Form>
    </Modal>
  </Space>;
}

export default TeacherPage;
