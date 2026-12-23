import { usePermission } from '../../../core/auth/usePermission.js';
import GradeEntryPage from './GradeEntryPage.jsx';
import MyGradesPage from './MyGradesPage.jsx';

function GradePage() {
  const { can, scopeOf } = usePermission();
  if (scopeOf('grade.read') === 'own') return <MyGradesPage />;
  return <GradeEntryPage canEdit={can('grade.update')} />;
}

export default GradePage;
