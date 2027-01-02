import { useEffect, useState } from 'react';
import { Alert, Button, Card, Descriptions, Form, Input, message, Typography } from 'antd';
import api from '../../../core/api/client.js';
import { useAuth } from '../../../core/auth/AuthContext.jsx';

function ProfilePage() {
  const { user, setUser } = useAuth();
  const [profileForm] = Form.useForm();
  const [twoFactorForm] = Form.useForm();
  const [profileError, setProfileError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [twoFactorError, setTwoFactorError] = useState('');
  const [twoFactorSetup, setTwoFactorSetup] = useState(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [updatingTwoFactor, setUpdatingTwoFactor] = useState(false);

  useEffect(() => {
    profileForm.setFieldsValue({
      fullName: user?.fullName || '',
      email: user?.email || '',
      phone: user?.phone || '',
    });
  }, [profileForm, user]);

  async function updateProfile(values) {
    setSavingProfile(true);
    setProfileError('');
    try {
      const response = await api.put('/auth/me', values);
      setUser(response.data.data);
      message.success('Đã cập nhật hồ sơ');
    } catch (error) {
      setProfileError(error.response?.data?.message || 'Không thể cập nhật hồ sơ.');
    } finally {
      setSavingProfile(false);
    }
  }

  async function changePassword(values) {
    setChangingPassword(true);
    setPasswordError('');
    try {
      await api.put('/auth/change-password', {
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      });
      message.success('Đổi mật khẩu thành công');
    } catch (error) {
      setPasswordError(error.response?.data?.message || 'Không thể đổi mật khẩu.');
    } finally {
      setChangingPassword(false);
    }
  }

  async function beginTwoFactorSetup() {
    setUpdatingTwoFactor(true);
    setTwoFactorError('');
    try {
      const { currentPassword } = await twoFactorForm.validateFields(['currentPassword']);
      const response = await api.post('/auth/2fa/setup', { currentPassword });
      setTwoFactorSetup(response.data.data);
      twoFactorForm.setFieldValue('totpCode', undefined);
      message.success('Đã tạo khóa xác thực. Hãy thêm khóa vào ứng dụng Authenticator.');
    } catch (error) {
      setTwoFactorError(error.response?.data?.message || 'Không thể thiết lập xác thực hai bước.');
    } finally {
      setUpdatingTwoFactor(false);
    }
  }

  async function enableTwoFactor() {
    setUpdatingTwoFactor(true);
    setTwoFactorError('');
    try {
      const { totpCode } = await twoFactorForm.validateFields(['totpCode']);
      await api.post('/auth/2fa/enable', { totpCode });
      setUser({ ...user, twoFactorEnabled: true });
      setTwoFactorSetup(null);
      twoFactorForm.resetFields();
      message.success('Đã bật xác thực hai bước');
    } catch (error) {
      setTwoFactorError(error.response?.data?.message || 'Không thể bật xác thực hai bước.');
    } finally {
      setUpdatingTwoFactor(false);
    }
  }

  async function disableTwoFactor() {
    setUpdatingTwoFactor(true);
    setTwoFactorError('');
    try {
      const { currentPassword, totpCode } = await twoFactorForm.validateFields([
        'currentPassword',
        'totpCode',
      ]);
      await api.post('/auth/2fa/disable', { currentPassword, totpCode });
      setUser({ ...user, twoFactorEnabled: false });
      twoFactorForm.resetFields();
      message.success('Đã tắt xác thực hai bước');
    } catch (error) {
      setTwoFactorError(error.response?.data?.message || 'Không thể tắt xác thực hai bước.');
    } finally {
      setUpdatingTwoFactor(false);
    }
  }

  return (
    <div className="profile-page">
      <Card>
        <Typography.Title level={3}>Hồ sơ cá nhân</Typography.Title>
        <Descriptions column={1}>
          <Descriptions.Item label="Tên đăng nhập">{user?.username}</Descriptions.Item>
          <Descriptions.Item label="Vai trò">{user?.role?.name}</Descriptions.Item>
        </Descriptions>
      </Card>
      <Card title="Cập nhật hồ sơ">
        {profileError && <Alert className="login-error" type="error" showIcon message={profileError} />}
        <Form form={profileForm} layout="vertical" onFinish={updateProfile}>
          <Form.Item label="Họ và tên" name="fullName" rules={[{ required: true, message: 'Nhập họ và tên' }, { max: 150 }]}>
            <Input autoComplete="name" />
          </Form.Item>
          <Form.Item label="Email" name="email" rules={[{ type: 'email', message: 'Email không hợp lệ' }, { max: 150 }]}>
            <Input autoComplete="email" />
          </Form.Item>
          <Form.Item label="Số điện thoại" name="phone" rules={[{ max: 20 }]}>
            <Input autoComplete="tel" />
          </Form.Item>
          <Button type="primary" htmlType="submit" loading={savingProfile}>Lưu hồ sơ</Button>
        </Form>
      </Card>
      <Card title="Đổi mật khẩu">
        {passwordError && <Alert className="login-error" type="error" showIcon message={passwordError} />}
        <Form layout="vertical" onFinish={changePassword}>
          <Form.Item label="Mật khẩu hiện tại" name="currentPassword" rules={[{ required: true, message: 'Nhập mật khẩu hiện tại' }]}>
            <Input.Password autoComplete="current-password" />
          </Form.Item>
          <Form.Item label="Mật khẩu mới" name="newPassword" rules={[{ required: true, message: 'Nhập mật khẩu mới' }, { min: 8, message: 'Mật khẩu mới phải có ít nhất 8 ký tự' }]}>
            <Input.Password autoComplete="new-password" />
          </Form.Item>
          <Form.Item
            label="Nhập lại mật khẩu mới"
            name="confirmPassword"
            dependencies={['newPassword']}
            rules={[
              { required: true, message: 'Nhập lại mật khẩu mới' },
              ({ getFieldValue }) => ({
                validator(_, value) {
                  if (!value || getFieldValue('newPassword') === value) return Promise.resolve();
                  return Promise.reject(new Error('Hai mật khẩu mới không khớp'));
                },
              }),
            ]}
          >
            <Input.Password autoComplete="new-password" />
          </Form.Item>
          <Button type="primary" htmlType="submit" loading={changingPassword}>Cập nhật mật khẩu</Button>
        </Form>
      </Card>
      <Card title="Xác thực hai bước (2FA)">
        <Typography.Paragraph>
          Mã TOTP thay đổi định kỳ trong ứng dụng Authenticator. Tài khoản mẫu đang tắt 2FA cho đến khi
          bạn chủ động thiết lập và xác nhận.
        </Typography.Paragraph>
        {twoFactorError && <Alert type="error" showIcon message={twoFactorError} style={{ marginBottom: 16 }} />}
        <Form form={twoFactorForm} layout="vertical">
          {!user?.twoFactorEnabled ? (
            <>
              <Form.Item
                label="Mật khẩu hiện tại"
                name="currentPassword"
                rules={[{ required: true, message: 'Nhập mật khẩu hiện tại' }]}
              >
                <Input.Password autoComplete="current-password" />
              </Form.Item>
              {twoFactorSetup && (
                <Alert
                  type="info"
                  showIcon
                  style={{ marginBottom: 16 }}
                  message="Thêm tài khoản vào ứng dụng Authenticator"
                  description={(
                    <div>
                      <p>Nhập khóa này thủ công trong ứng dụng Authenticator:</p>
                      <Typography.Paragraph copyable code>{twoFactorSetup.secret}</Typography.Paragraph>
                      <p>URI thiết lập:</p>
                      <Typography.Paragraph copyable style={{ overflowWrap: 'anywhere' }}>
                        {twoFactorSetup.provisioningUri}
                      </Typography.Paragraph>
                    </div>
                  )}
                />
              )}
              {twoFactorSetup && (
                <Form.Item
                  label="Mã 6 chữ số trong ứng dụng"
                  name="totpCode"
                  rules={[{ required: true, pattern: /^\d{6}$/, message: 'Nhập mã 6 chữ số hiện tại' }]}
                >
                  <Input inputMode="numeric" maxLength={6} autoComplete="one-time-code" />
                </Form.Item>
              )}
              <Button
                type="primary"
                loading={updatingTwoFactor}
                onClick={twoFactorSetup ? enableTwoFactor : beginTwoFactorSetup}
              >
                {twoFactorSetup ? 'Xác nhận và bật 2FA' : 'Thiết lập 2FA'}
              </Button>
            </>
          ) : (
            <>
              <Typography.Paragraph type="success">Xác thực hai bước đang bật.</Typography.Paragraph>
              <Form.Item
                label="Mật khẩu hiện tại"
                name="currentPassword"
                rules={[{ required: true, message: 'Nhập mật khẩu hiện tại' }]}
              >
                <Input.Password autoComplete="current-password" />
              </Form.Item>
              <Form.Item
                label="Mã 6 chữ số trong ứng dụng"
                name="totpCode"
                rules={[{ required: true, pattern: /^\d{6}$/, message: 'Nhập mã 6 chữ số hiện tại' }]}
              >
                <Input inputMode="numeric" maxLength={6} autoComplete="one-time-code" />
              </Form.Item>
              <Button danger loading={updatingTwoFactor} onClick={disableTwoFactor}>
                Tắt 2FA
              </Button>
            </>
          )}
        </Form>
      </Card>
    </div>
  );
}

export default ProfilePage;
