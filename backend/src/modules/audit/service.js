const { Op } = require('sequelize');
const { sequelize } = require('../../core/db');
const { parsePagination } = require('../../core/utils/pagination');

async function list(query) {
  const { AuditLog, User } = sequelize.models;
  const pagination = parsePagination(query);
  const where = {};
  if (query.action) where.action = { [Op.like]: '%' + query.action + '%' };
  if (query.resource) where.resource = query.resource;
  if (query.userId) where.userId = query.userId;
  const { rows, count } = await AuditLog.findAndCountAll({
    where,
    order: [['createdAt', 'DESC'], ['id', 'DESC']],
    limit: pagination.limit,
    offset: pagination.offset,
    distinct: true,
  });
  const userIds = [...new Set(rows.map((entry) => entry.userId).filter(Boolean))];
  const users = userIds.length
    ? await User.findAll({ where: { id: { [Op.in]: userIds } }, attributes: ['id', 'username', 'fullName'] })
    : [];
  const userById = new Map(users.map((user) => [user.id, user]));
  return {
    rows: rows.map((entry) => ({
      id: entry.id,
      action: entry.action,
      resource: entry.resource,
      resourceId: entry.resourceId,
      detail: entry.detail,
      createdAt: entry.createdAt,
      user: userById.has(entry.userId) ? {
        id: userById.get(entry.userId).id,
        username: userById.get(entry.userId).username,
        fullName: userById.get(entry.userId).fullName,
      } : null,
    })),
    meta: { page: pagination.page, pageSize: pagination.pageSize, total: count },
  };
}

module.exports = { list };
