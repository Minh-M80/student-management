module.exports = (sequelize, DataTypes) => {
  const Teacher = sequelize.define(
    'Teacher',
    {
      id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
      userId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, unique: true, field: 'user_id' },
      teacherCode: { type: DataTypes.STRING(20), allowNull: false, unique: true, field: 'teacher_code' },
      department: { type: DataTypes.STRING(100), allowNull: true },
      degree: { type: DataTypes.STRING(50), allowNull: true },
      specialization: { type: DataTypes.STRING(150), allowNull: true },
      createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'created_at' },
      updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'updated_at' },
    },
    { tableName: 'teachers', modelName: 'Teacher', timestamps: false },
  );

  Teacher.associate = (models) => {
    Teacher.belongsTo(models.User, { foreignKey: 'userId', as: 'user' });
  };

  return Teacher;
};
