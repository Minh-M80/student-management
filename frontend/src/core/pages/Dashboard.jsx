import { useEffect, useState } from 'react';
import { Alert, Card, Col, Row, Spin, Typography } from 'antd';
import api from '../api/client.js';

const labels = {
  students: 'Sinh viên',
  teachers: 'Giảng viên',
  classes: 'Lớp học',
  products: 'Sản phẩm',
};

function Dashboard() {
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api.get('/dashboard/summary')
      .then((response) => { if (active) setSummary(response.data.data); })
      .catch((requestError) => { if (active) setError(requestError.response?.data?.message || 'Không tải được số liệu tổng quan.'); });
    return () => { active = false; };
  }, []);

  return <div className="page-stack">
    <Typography.Title level={3}>Tổng quan</Typography.Title>
    <Typography.Paragraph>Thống kê được hiển thị theo các quyền xem hiện tại của tài khoản.</Typography.Paragraph>
    {error && <Alert type="error" showIcon message={error} />}
    {!summary ? <Spin /> : <Row gutter={[16, 16]}>
      {Object.entries(summary).map(([key, count]) => (
        <Col xs={24} sm={12} lg={6} key={key}>
          <Card><Typography.Text type="secondary">{labels[key] || key}</Typography.Text><Typography.Title level={2}>{count}</Typography.Title></Card>
        </Col>
      ))}
      {Object.keys(summary).length === 0 && <Col span={24}><Alert type="info" message="Tài khoản chưa có quyền xem số liệu thống kê." /></Col>}
    </Row>}
  </div>;
}

export default Dashboard;
