import { Form, Input, InputNumber, Modal, Select } from 'antd';
import { useEffect } from 'react';

function StudentFormModal({ open, student, fieldErrors = [], onCancel, onSubmit, saving, own = false }) {
  const [form] = Form.useForm();
  useEffect(() => {
    if (open) form.setFieldsValue(student ? {
      ...student,
      username: student.user?.username,
      fullName: student.user?.fullName,
      email: student.user?.email,
      phone: student.user?.phone,
    } : { gender: 'other', status: 'studying' });
    else form.resetFields();
  }, [form, open, student]);
  useEffect(() => {
    if (fieldErrors.length) {
      form.setFields(fieldErrors.map((item) => ({ name: item.field.split('.'), errors: [item.message] })));
    }
  }, [fieldErrors, form]);

  return <Modal title={own ? 'Hồ sơ của tôi' : student ? 'Cập nhật sinh viên' : 'Thêm sinh viên'} open={open} onCancel={onCancel} onOk={() => form.submit()} confirmLoading={saving} okText="Lưu">
    <Form form={form} layout="vertical" onFinish={onSubmit}>
      {!own && !student && <>
        <Form.Item label="Tên đăng nhập" name="username" rules={[{ required: true }, { pattern: /^[a-z0-9_]{3,50}$/ }]}><Input /></Form.Item>
        <Form.Item label="Mật khẩu khởi tạo" name="password" rules={[{ required: true }, { min: 8 }]}><Input.Password /></Form.Item>
      </>}
      {own ? <Form.Item label="Họ và tên" name="fullName" rules={[{ required: true }]}><Input /></Form.Item> : null}
      {!own && !student && <Form.Item label="Họ và tên" name="fullName" rules={[{ required: true }]}><Input /></Form.Item>}
      {!own && student && <Form.Item label="Họ và tên" name="fullName" rules={[{ required: true }]}><Input /></Form.Item>}
      {!own && <Form.Item label="Mã sinh viên" name="studentCode" rules={[{ required: true }]}><Input /></Form.Item>}
      {!own && <Form.Item label="Tên đăng nhập" name="username"><Input disabled={Boolean(student)} /></Form.Item>}
      {!own && <Form.Item label="Email" name="email" rules={[{ type: 'email' }]}><Input /></Form.Item>}
      <Form.Item label="Số điện thoại" name="phone"><Input /></Form.Item>
      <Form.Item label="Ảnh đại diện (URL)" name="avatar"><Input /></Form.Item>
      {!own && <Form.Item label="Lớp (ID)" name="classId"><InputNumber min={1} style={{ width: '100%' }} /></Form.Item>}
      <Form.Item label="Ngày sinh" name="dateOfBirth"><Input type="date" /></Form.Item>
      <Form.Item label="Giới tính" name="gender"><Select options={[{ value: 'male', label: 'Nam' }, { value: 'female', label: 'Nữ' }, { value: 'other', label: 'Khác' }]} /></Form.Item>
      <Form.Item label="Địa chỉ" name="address"><Input /></Form.Item>
      {!own && <>
        <Form.Item label="Năm nhập học" name="enrolledYear"><InputNumber min={1901} max={2155} style={{ width: '100%' }} /></Form.Item>
        <Form.Item label="Trạng thái học tập" name="status"><Select options={[
          { value: 'studying', label: 'Đang học' }, { value: 'reserved', label: 'Bảo lưu' },
          { value: 'graduated', label: 'Đã tốt nghiệp' }, { value: 'dropped', label: 'Đã thôi học' },
        ]} /></Form.Item>
      </>}
    </Form>
  </Modal>;
}

export default StudentFormModal;
