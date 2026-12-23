module.exports = (sequelize, DataTypes) => sequelize.define(
  'KbDocument',
  {
    id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
    sourceType: { type: DataTypes.STRING(50), allowNull: false, field: 'source_type' },
    sourceId: { type: DataTypes.STRING(50), allowNull: true, field: 'source_id' },
    title: { type: DataTypes.STRING(255), allowNull: false },
    content: { type: DataTypes.TEXT('medium'), allowNull: false },
    requiredPermission: { type: DataTypes.STRING(100), allowNull: true, field: 'required_permission' },
    ownerUserId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, field: 'owner_user_id' },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'created_at' },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'updated_at' },
  },
  { tableName: 'kb_documents', timestamps: false, underscored: false },
);
