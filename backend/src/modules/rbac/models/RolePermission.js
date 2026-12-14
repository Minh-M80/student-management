module.exports = (sequelize, DataTypes) => {
  const RolePermission = sequelize.define(
    'RolePermission',
    {
      roleId: {
        type: DataTypes.INTEGER.UNSIGNED,
        primaryKey: true,
        allowNull: false,
        field: 'role_id',
      },
      permissionId: {
        type: DataTypes.INTEGER.UNSIGNED,
        primaryKey: true,
        allowNull: false,
        field: 'permission_id',
      },
      scope: {
        type: DataTypes.ENUM('own', 'all'),
        allowNull: false,
        defaultValue: 'all',
      },
    },
    {
      tableName: 'role_permissions',
      modelName: 'RolePermission',
      timestamps: false,
      underscored: false,
    },
  );

  RolePermission.associate = (models) => {
    RolePermission.belongsTo(models.Role, { foreignKey: 'roleId', as: 'role' });
    RolePermission.belongsTo(models.Permission, {
      foreignKey: 'permissionId',
      as: 'permission',
    });
  };

  return RolePermission;
};
