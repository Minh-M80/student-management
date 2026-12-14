import { Spin } from 'antd';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext.jsx';
import { usePermission } from './usePermission.js';

function ProtectedRoute({ permission, children }) {
  const { user, loading } = useAuth();
  const { can } = usePermission();
  const location = useLocation();

  if (loading) {
    return (
      <div className="route-loading">
        <Spin size="large" />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  if (permission && !can(permission)) return <Navigate to="/forbidden" replace />;
  return children || <Outlet />;
}

export default ProtectedRoute;
