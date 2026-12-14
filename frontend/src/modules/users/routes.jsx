import UserPage from './pages/UserPage.jsx';
import AuditLogPage from './pages/AuditLogPage.jsx';

export default [
  { path: '/users', element: <UserPage />, permission: 'user.read' },
  { path: '/audit-logs', element: <AuditLogPage />, permission: 'audit.read' },
];
