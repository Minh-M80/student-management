import { useCallback, useContext } from 'react';
import { AuthContext } from './AuthContext.jsx';

export function usePermission() {
  const { user } = useContext(AuthContext) || {};
  const permissions = user?.permissions || [];
  const can = useCallback(
    (code) =>
      permissions.some((permission) =>
        typeof permission === 'string' ? permission === code : permission.code === code,
      ),
    [permissions],
  );
  return { can, permissions };
}

export function Can({ permission, children, fallback = null }) {
  const { can } = usePermission();
  return can(permission) ? children : fallback;
}
