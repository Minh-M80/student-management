module.exports = (sequelize, DataTypes) => {
  const Student = sequelize.define(
    'Student',
    {
      id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
      userId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, unique: true, field: 'user_id' },
      studentCode: { type: DataTypes.STRING(20), allowNull: false, unique: true, field: 'student_code' },
      classId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, field: 'class_id' },
      dateOfBirth: { type: DataTypes.DATEONLY, allowNull: true, field: 'date_of_birth' },
      gender: { type: DataTypes.ENUM('male', 'female', 'other'), allowNull: true },
      address: { type: DataTypes.STRING(255), allowNull: true },
      enrolledYear: { type: DataTypes.INTEGER, allowNull: true, field: 'enrolled_year' },
      status: {
        type: DataTypes.ENUM('studying', 'reserved', 'graduated', 'dropped'),
        allowNull: false,
        defaultValue: 'studying',
      },
      createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'created_at' },
      updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'updated_at' },
    },
    { tableName: 'students', modelName: 'Student', timestamps: false },
  );

  Student.associate = (models) => {
    Student.belongsTo(models.User, { foreignKey: 'userId', as: 'user' });
    if (models.Class) Student.belongsTo(models.Class, { foreignKey: 'classId', as: 'class' });
  };

  return Student;
};
