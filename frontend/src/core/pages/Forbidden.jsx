import { Button, Result } from 'antd';
import { useNavigate } from 'react-router-dom';

function Forbidden() {
  const navigate = useNavigate();
  return (
    <Result
      status="403"
      title="Không có quyền truy cập"
      subTitle="Tài khoản của bạn chưa được cấp quyền cho chức năng này."
      extra={<Button type="primary" onClick={() => navigate('/')}>Về trang tổng quan</Button>}
    />
  );
}

export default Forbidden;
