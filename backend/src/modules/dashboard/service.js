const { QueryTypes } = require('sequelize');
const { sequelize } = require('../../core/db');
const permissionCache = require('../../core/services/permissionCache');

async function count(sql, replacements = {}) {
  const rows = await sequelize.query(sql, { replacements, type: QueryTypes.SELECT });
  return Number(rows[0]?.total || 0);
}

async function getSummary(actor) {
  const permissions = await permissionCache.getPermissions(actor.roleId);
  const summary = {};
  const own = actor.id;
  if (permissions.has('student.read')) {
    summary.students = await count(
      'SELECT COUNT(*) AS total FROM students' + (permissions.get('student.read') === 'own' ? ' WHERE user_id = :userId' : ''),
      permissions.get('student.read') === 'own' ? { userId: own } : {},
    );
  }
  if (permissions.has('teacher.read')) {
    summary.teachers = await count(
      'SELECT COUNT(*) AS total FROM teachers' + (permissions.get('teacher.read') === 'own' ? ' WHERE user_id = :userId' : ''),
      permissions.get('teacher.read') === 'own' ? { userId: own } : {},
    );
  }
  if (permissions.get('class.read') === 'all') summary.classes = await count('SELECT COUNT(*) AS total FROM classes');
  if (permissions.get('product.read') === 'all') summary.products = await count('SELECT COUNT(*) AS total FROM products');
  return summary;
}

module.exports = { getSummary };
