import { Card, Typography } from 'antd';

function Dashboard() {
  return (
    <Card>
      <Typography.Title level={3}>Tổng quan</Typography.Title>
      <Typography.Paragraph>
        Chào mừng đến với hệ thống quản lý sinh viên.
      </Typography.Paragraph>
    </Card>
  );
}

export default Dashboard;
