import { Button, Layout, Menu, Typography } from 'antd';
import { LogoutOutlined } from '@ant-design/icons';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useContext, useMemo } from 'react';
import { AuthContext } from '../auth/AuthContext.jsx';
import { usePermission } from '../auth/usePermission.js';
import { resolveIcon } from './icons.js';

const { Header, Sider, Content } = Layout;

function MainLayout({ menuItems = [], widgets = [] }) {
  const location = useLocation();
  const navigate = useNavigate();
  const auth = useContext(AuthContext) || {};
  const { can } = usePermission();
  const visibleMenus = useMemo(
    () =>
      [...menuItems]
        .filter((item) => !item.permission || can(item.permission))
        .sort((left, right) => (left.order || 0) - (right.order || 0)),
    [menuItems, can],
  );

  const items = visibleMenus.map((item) => ({
    key: item.key || item.path,
    icon: resolveIcon(item.icon),
    label: item.label,
  }));
  const activeMenu = visibleMenus.find(
    (item) => item.path && location.pathname.startsWith(item.path),
  );
  const userName = auth.user?.fullName || auth.user?.username || 'Khách';

  return (
    <Layout className="app-layout">
      <Sider breakpoint="lg" collapsedWidth="0" className="app-sider">
        <div className="brand">Student Management</div>
        <Menu
          theme="dark"
          mode="inline"
          selectedKeys={[activeMenu?.key || '']}
          items={items}
          onClick={({ key }) => {
            const target = visibleMenus.find((item) => (item.key || item.path) === key);
            if (target?.path) navigate(target.path);
          }}
        />
      </Sider>
      <Layout>
        <Header className="app-header">
          <Typography.Text strong>{userName}</Typography.Text>
          <Button
            icon={<LogoutOutlined />}
            onClick={async () => {
              try {
                await auth.logout?.();
              } catch (_error) {
                // The local session is cleared in AuthContext even if the server is unavailable.
              }
              navigate('/login', { replace: true });
            }}
          >
            Đăng xuất
          </Button>
        </Header>
        <Content className="app-content">
          <Outlet />
          {widgets.map((Widget, index) => (
            <Widget key={Widget.name || index} />
          ))}
        </Content>
      </Layout>
    </Layout>
  );
}

export default MainLayout;
