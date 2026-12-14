module.exports = (sequelize, DataTypes) =>
  sequelize.define(
    'AuditLog',
    {
      id: {
        type: DataTypes.BIGINT.UNSIGNED,
        primaryKey: true,
        autoIncrement: true,
      },
      userId: {
        type: DataTypes.INTEGER.UNSIGNED,
        allowNull: true,
        field: 'user_id',
      },
      action: {
        type: DataTypes.STRING(50),
        allowNull: false,
      },
      resource: {
        type: DataTypes.STRING(50),
        allowNull: false,
      },
      resourceId: {
        type: DataTypes.STRING(50),
        allowNull: true,
        field: 'resource_id',
      },
      detail: {
        type: DataTypes.JSON,
        allowNull: true,
      },
      createdAt: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW,
        field: 'created_at',
      },
    },
    {
      tableName: 'audit_logs',
      modelName: 'AuditLog',
      timestamps: false,
      underscored: false,
    },
  );
