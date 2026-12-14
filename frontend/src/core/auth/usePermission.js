import { useCallback, useMemo } from 'react';
import { useAuth } from './AuthContext.jsx';

export function usePermission() {
  const { user } = useAuth();
  const permissions = useMemo(() => user?.permissions || [], [user?.permissions]);
  const scopeOf = useCallback(
    (code) => {
      const permission = permissions.find((item) =>
        typeof item === 'string' ? item === code : item.code === code,
      );
      return typeof permission === 'string' ? 'all' : permission?.scope || null;
    },
    [permissions],
  );
  const can = useCallback((code) => Boolean(scopeOf(code)), [scopeOf]);
  return { can, scopeOf, permissions };
}
