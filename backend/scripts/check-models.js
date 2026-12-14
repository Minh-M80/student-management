const express = require('express');
const { connect, sequelize } = require('../src/core/db');
const { loadModules } = require('../src/core/loader');

async function checkModels() {
  try {
    await connect();
    const { models } = await loadModules(express());
    const requiredModels = ['User', 'Role', 'Permission', 'RolePermission', 'RefreshToken'];
    for (const modelName of requiredModels) {
      if (!models[modelName]) {
        throw new Error('Loader did not register model ' + modelName + '.');
      }
    }

    const admin = await models.User.findOne({
      where: { username: 'admin' },
      attributes: ['id', 'username', 'fullName', 'roleId'],
      include: [
        {
          model: models.Role,
          as: 'role',
          attributes: ['code', 'name', 'level'],
          include: [
            {
              model: models.Permission,
              as: 'permissions',
              attributes: ['code'],
              through: { attributes: ['scope'] },
            },
          ],
        },
      ],
    });

    if (!admin) {
      throw new Error('Sample user "admin" was not found. Load database/student_management.sql first.');
    }

    console.log(
      JSON.stringify(
        {
          username: admin.username,
          fullName: admin.fullName,
          role: admin.role?.code,
          permissionCount: admin.role?.permissions?.length || 0,
        },
        null,
        2,
      ),
    );
  } finally {
    await sequelize.close();
  }
}

checkModels().catch((error) => {
  console.error(error.message);
  if (error.cause?.message) console.error('Database detail: ' + error.cause.message);
  process.exitCode = 1;
});
