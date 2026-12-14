import { Button, Result } from 'antd';
import { useNavigate } from 'react-router-dom';

function NotFound() {
  const navigate = useNavigate();
  return (
    <Result
      status="404"
      title="Không tìm thấy trang"
      subTitle="Đường dẫn này không tồn tại."
      extra={<Button type="primary" onClick={() => navigate('/')}>Về trang tổng quan</Button>}
    />
  );
}

export default NotFound;
