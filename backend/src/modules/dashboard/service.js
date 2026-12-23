const { QueryTypes } = require('sequelize');
const { sequelize } = require('../../core/db');
const permissionCache = require('../../core/services/permissionCache');

async function getSummary(actor) {
  const permissions = await permissionCache.getPermissions(actor.roleId);
  const summary = {};
  const fields = [];
  const replacements = { userId: actor.id };
  if (permissions.has('student.read')) {
    fields.push(`(SELECT COUNT(*) FROM students${permissions.get('student.read') === 'own' ? ' WHERE user_id = :userId' : ''}) AS students`);
  }
  if (permissions.has('teacher.read')) {
    fields.push(`(SELECT COUNT(*) FROM teachers${permissions.get('teacher.read') === 'own' ? ' WHERE user_id = :userId' : ''}) AS teachers`);
  }
  if (permissions.get('class.read') === 'all') fields.push('(SELECT COUNT(*) FROM classes) AS classes');
  if (permissions.get('product.read') === 'all') fields.push('(SELECT COUNT(*) FROM products) AS products');
  if (!fields.length) return summary;

  const [row] = await sequelize.query(`SELECT ${fields.join(', ')}`, {
    replacements,
    type: QueryTypes.SELECT,
  });
  for (const field of ['students', 'teachers', 'classes', 'products']) {
    if (row[field] !== undefined) summary[field] = Number(row[field] || 0);
  }
  return summary;
}

module.exports = { getSummary };
