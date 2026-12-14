import { usePermission } from './usePermission.js';

function Can({ permission, children, fallback = null }) {
  const { can } = usePermission();
  return can(permission) ? children : fallback;
}

export default Can;
