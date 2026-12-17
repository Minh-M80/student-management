module.exports = (sequelize, DataTypes) => {
  const Course = sequelize.define(
    'Course',
    {
      id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
      courseCode: {
        type: DataTypes.STRING(20),
        allowNull: false,
        unique: true,
        field: 'course_code',
      },
      courseName: { type: DataTypes.STRING(150), allowNull: false, field: 'course_name' },
      credits: { type: DataTypes.TINYINT.UNSIGNED, allowNull: false, defaultValue: 3 },
      teacherId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, field: 'teacher_id' },
      description: { type: DataTypes.TEXT, allowNull: true },
      createdAt: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW,
        field: 'created_at',
      },
      updatedAt: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW,
        field: 'updated_at',
      },
    },
    { tableName: 'courses', modelName: 'Course', timestamps: false },
  );

  Course.associate = (models) => {
    Course.belongsTo(models.Teacher, { foreignKey: 'teacherId' });
  };

  return Course;
};
