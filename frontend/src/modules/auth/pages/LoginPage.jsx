import { useState } from 'react';
import { Alert, Button, Card, Form, Input, Modal, Typography } from 'antd';
import { LockOutlined, UserOutlined } from '@ant-design/icons';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../../core/auth/AuthContext.jsx';

function LoginPage() {
  const { user, loading, login } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [errorMessage, setErrorMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);

  if (loading) return null;
  if (user) return <Navigate to="/" replace />;

  async function onFinish(values) {
    setSubmitting(true);
    setErrorMessage('');
    try {
      await login(values);
      navigate(location.state?.from?.pathname || '/', { replace: true });
    } catch (error) {
      setErrorMessage(error.response?.data?.message || 'Không thể đăng nhập. Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="login-page">
      <Card className="login-card">
        <Typography.Title level={2}>Đăng nhập</Typography.Title>
        <Typography.Paragraph type="secondary">Hệ thống quản lý sinh viên</Typography.Paragraph>
        {errorMessage && (
          <Alert className="login-error" type="error" showIcon message={errorMessage} />
        )}
        <Form layout="vertical" onFinish={onFinish} requiredMark={false}>
          <Form.Item
            label="Tên đăng nhập"
            name="username"
            rules={[{ required: true, message: 'Nhập tên đăng nhập' }]}
          >
            <Input autoComplete="username" prefix={<UserOutlined />} />
          </Form.Item>
          <Form.Item
            label="Mật khẩu"
            name="password"
            rules={[{ required: true, message: 'Nhập mật khẩu' }]}
          >
            <Input.Password autoComplete="current-password" prefix={<LockOutlined />} />
          </Form.Item>
          <Form.Item
            label="Mã xác thực 2FA (nếu đã bật)"
            name="totpCode"
            rules={[{ pattern: /^\d{6}$/, message: 'Mã xác thực gồm 6 chữ số' }]}
          >
            <Input inputMode="numeric" maxLength={6} autoComplete="one-time-code" />
          </Form.Item>
          <Button type="primary" htmlType="submit" block loading={submitting}>
            Đăng nhập
          </Button>
        </Form>
        <Typography.Paragraph style={{ margin: '16px 0 0', textAlign: 'center' }}>
          <Button type="link" htmlType="button" onClick={() => setPrivacyOpen(true)}>
            Chính sách bảo mật
          </Button>
        </Typography.Paragraph>
      </Card>
      <Modal
        title="Chính sách bảo mật"
        open={privacyOpen}
        onCancel={() => setPrivacyOpen(false)}
        footer={<Button onClick={() => setPrivacyOpen(false)}>Đã hiểu</Button>}
      >
        <Typography.Paragraph>
          Hệ thống xử lý thông tin tài khoản và hồ sơ như tên đăng nhập, họ tên, email, số điện thoại,
          ảnh đại diện cùng dữ liệu học vụ cần thiết như lớp, môn học và điểm.
        </Typography.Paragraph>
        <Typography.Paragraph>
          Dữ liệu được dùng để xác thực người dùng, vận hành chức năng quản lý học tập, áp dụng phân
          quyền và ghi nhận hoạt động cần thiết cho an toàn hệ thống. Quyền truy cập phụ thuộc vai trò
          và phạm vi được cấp.
        </Typography.Paragraph>
        <Typography.Paragraph>
          Mật khẩu được lưu dưới dạng bcrypt hash. Token đăng nhập được lưu trong localStorage của
          trình duyệt; hãy đăng xuất khi dùng thiết bị chung. Nếu sử dụng chatbot, câu hỏi và ngữ cảnh
          liên quan có thể được gửi tới nhà cung cấp AI đang được cấu hình cho hệ thống. Không nhập
          mật khẩu hoặc thông tin bí mật vào chatbot.
        </Typography.Paragraph>
        <Typography.Paragraph style={{ marginBottom: 0 }}>
          Dữ liệu hồ sơ, lịch sử chat và nhật ký hệ thống được lưu trong cơ sở dữ liệu phục vụ vận hành.
          Liên hệ quản trị viên để hỏi về dữ liệu cá nhân hoặc yêu cầu điều chỉnh theo quy định của
          đơn vị vận hành.
        </Typography.Paragraph>
      </Modal>
    </main>
  );
}

export default LoginPage;
