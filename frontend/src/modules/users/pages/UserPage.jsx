import { useCallback, useEffect, useState } from 'react';
import { Alert, Button, Form, Input, message, Modal, Popconfirm, Select, Space, Table, Tag, Typography } from 'antd';
import { usersApi } from '../api.js';
import api from '../../../core/api/client.js';
import { usePermission } from '../../../core/auth/usePermission.js';
import { useSearchParams } from 'react-router-dom';

function UserPage() {
  const { can } = usePermission();
  const [searchParams] = useSearchParams();
  const [rows, setRows] = useState([]);
  const [roles, setRoles] = useState([]);
  const [meta, setMeta] = useState({ page: 1, pageSize: 10, total: 0 });
  const [filters, setFilters] = useState(() => {
    const q = searchParams.get('q');
    return q ? { q } : {};
  });
  const [editing, setEditing] = useState(null);
  const [mode, setMode] = useState('edit');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [form] = Form.useForm();

  const load = useCallback(async (page = meta.page, pageSize = meta.pageSize, nextFilters = filters) => {
    setLoading(true);
    setError('');
    try {
      const response = await usersApi.list({ page, pageSize, ...nextFilters });
      setRows(response.data.data);
      setMeta(response.data.meta);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Không tải được danh sách người dùng.');
    } finally {
      setLoading(false);
    }
  }, [filters, meta.page, meta.pageSize]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const q = searchParams.get('q') || '';
    setFilters((current) => (current.q || '') === q
      ? current
      : { ...current, q: q || undefined });
  }, [searchParams]);
  useEffect(() => {
    if (can('role.read')) api.get('/roles').then((response) => setRoles(response.data.data || [])).catch(() => setRoles([]));
  }, [can]);

  function openCreate() {
    setMode('create');
    setEditing(null);
    form.resetFields();
    form.setFieldsValue({ status: 'active' });
  }
  function openEdit(user) {
    setMode('edit');
    setEditing(user);
    form.setFieldsValue({ ...user, roleId: user.role.id });
  }
  async function submit(values) {
    try {
      if (mode === 'create') await usersApi.create(values);
      else await usersApi.update(editing.id, values);
      message.success(mode === 'create' ? 'Đã tạo người dùng' : 'Đã cập nhật người dùng');
      setEditing(null);
      setMode('edit');
      form.resetFields();
      await load();
    } catch (requestError) {
      const fieldErrors = requestError.response?.data?.errors || [];
      if (fieldErrors.length) form.setFields(fieldErrors.map((item) => ({ name: item.field.split('.'), errors: [item.message] })));
      setError(requestError.response?.data?.message || 'Không thể lưu người dùng.');
    }
  }
  async function changeStatus(user, status) {
    try {
      await usersApi.setStatus(user.id, status);
      message.success(status === 'locked' ? 'Đã khóa tài khoản' : 'Đã mở khóa tài khoản');
      await load();
    } catch (requestError) { setError(requestError.response?.data?.message || 'Không đổi được trạng thái.'); }
  }
  async function deleteUser(id) {
    try { await usersApi.remove(id); message.success('Đã xóa người dùng'); await load(); }
    catch (requestError) { setError(requestError.response?.data?.message || 'Không xóa được người dùng.'); }
  }
  async function resetPassword(values) {
    try {
      await usersApi.resetPassword(editing.id, values.password);
      message.success('Đã đặt lại mật khẩu');
      setEditing(null);
      form.resetFields();
    } catch (requestError) { setError(requestError.response?.data?.message || 'Không đặt lại được mật khẩu.'); }
  }

  const columns = [
    { title: 'Tên đăng nhập', dataIndex: 'username' },
    { title: 'Họ và tên', dataIndex: 'fullName' },
    { title: 'Email', dataIndex: 'email' },
    { title: 'Vai trò', render: (_, row) => row.role?.name },
    { title: 'Trạng thái', dataIndex: 'status', render: (status) => <Tag color={status === 'active' ? 'green' : 'red'}>{status === 'active' ? 'Hoạt động' : 'Đã khóa'}</Tag> },
    { title: 'Thao tác', render: (_, row) => <Space wrap>
      {can('user.update') && <Button size="small" onClick={() => openEdit(row)}>Sửa</Button>}
      {can('user.update') && <Button size="small" onClick={() => { setMode('password'); setEditing(row); form.resetFields(); }}>Đặt lại mật khẩu</Button>}
      {can('user.update') && <Button size="small" onClick={() => changeStatus(row, row.status === 'active' ? 'locked' : 'active')}>{row.status === 'active' ? 'Khóa' : 'Mở khóa'}</Button>}
      {can('user.delete') && <Popconfirm title="Xóa tài khoản này?" onConfirm={() => deleteUser(row.id)}><Button danger size="small">Xóa</Button></Popconfirm>}
    </Space> },
  ];

  return <Space direction="vertical" size="middle" className="page-stack">
    <Typography.Title level={3}>Quản lý người dùng</Typography.Title>
    {error && <Alert type="error" showIcon message={error} />}
    <Space wrap>
      <Input.Search value={filters.q || ''} allowClear placeholder="Tìm tên, username, email" onSearch={(q) => setFilters((current) => ({ ...current, q: q || undefined }))} />
      <Select allowClear placeholder="Lọc vai trò" style={{ width: 190 }} options={roles.map((role) => ({ value: role.id, label: role.name }))} onChange={(roleId) => { const next = { ...filters, roleId }; setFilters(next); load(1, meta.pageSize, next); }} />
      <Select allowClear placeholder="Lọc trạng thái" style={{ width: 160 }} options={[{ value: 'active', label: 'Hoạt động' }, { value: 'locked', label: 'Đã khóa' }]} onChange={(status) => { const next = { ...filters, status }; setFilters(next); load(1, meta.pageSize, next); }} />
      {can('user.create') && <Button type="primary" onClick={openCreate}>Thêm người dùng</Button>}
    </Space>
    <Table rowKey="id" columns={columns} dataSource={rows} loading={loading} pagination={{ current: meta.page, pageSize: meta.pageSize, total: meta.total, showSizeChanger: true, onChange: (page, pageSize) => load(page, pageSize) }} />
    <Modal title={mode === 'create' ? 'Thêm người dùng' : mode === 'password' ? 'Đặt lại mật khẩu' : 'Cập nhật người dùng'} open={Boolean(editing) || mode === 'create'} onCancel={() => { setEditing(null); setMode('edit'); form.resetFields(); }} onOk={() => form.submit()} okText="Lưu">
      <Form form={form} layout="vertical" onFinish={mode === 'password' ? resetPassword : submit}>
        {mode === 'password' ? <Form.Item label="Mật khẩu mới" name="password" rules={[{ required: true }, { min: 8 }]}><Input.Password /></Form.Item> : <>
          <Form.Item label="Tên đăng nhập" name="username" rules={[{ required: mode === 'create' }, { pattern: /^[a-z0-9_]{3,50}$/, message: 'Dùng 3–50 chữ thường, số hoặc dấu gạch dưới' }]}><Input disabled={mode === 'edit'} /></Form.Item>
          <Form.Item label="Email" name="email" rules={[{ required: mode === 'create' }, { type: 'email' }]}><Input /></Form.Item>
          {mode === 'create' && <Form.Item label="Mật khẩu" name="password" rules={[{ required: true }, { min: 8 }]}><Input.Password /></Form.Item>}
          <Form.Item label="Họ và tên" name="fullName" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item label="Số điện thoại" name="phone"><Input /></Form.Item>
          <Form.Item label="Vai trò" name="roleId" rules={[{ required: true }]}><Select options={roles.map((role) => ({ value: role.id, label: role.name }))} /></Form.Item>
        </>}
      </Form>
    </Modal>
  </Space>;
}

export default UserPage;
