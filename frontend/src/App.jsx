import { Navigate, Route, Routes } from 'react-router-dom';
import MainLayout from './core/layout/MainLayout.jsx';
import Dashboard from './core/pages/Dashboard.jsx';
import Forbidden from './core/pages/Forbidden.jsx';
import NotFound from './core/pages/NotFound.jsx';
import { usePermission } from './core/auth/usePermission.js';

const routeModules = import.meta.glob('./modules/*/routes.jsx', { eager: true });
const menuModules = import.meta.glob('./modules/*/menu.js', { eager: true });
const widgetModules = import.meta.glob('./modules/*/widget.jsx', { eager: true });

const moduleRoutes = Object.values(routeModules).flatMap((module) =>
  Array.isArray(module.default) ? module.default : [],
);
const menuItems = Object.values(menuModules).flatMap((module) =>
  Array.isArray(module.default) ? module.default : [],
);
const widgets = Object.values(widgetModules)
  .map((module) => module.default)
  .filter((Widget) => typeof Widget === 'function');

function PermissionRoute({ permission, children }) {
  const { can } = usePermission();
  return permission && !can(permission) ? <Forbidden /> : children;
}

function App() {
  return (
    <Routes>
      <Route element={<MainLayout menuItems={menuItems} widgets={widgets} />}>
        <Route index element={<Dashboard />} />
        {moduleRoutes.map(({ path, element, permission }) => (
          <Route
            key={path}
            path={String(path).replace(/^\//, '')}
            element={
              <PermissionRoute permission={permission}>{element}</PermissionRoute>
            }
          />
        ))}
        <Route path="forbidden" element={<Forbidden />} />
        <Route path="404" element={<NotFound />} />
        <Route path="*" element={<NotFound />} />
      </Route>
      <Route path="/home" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default App;
