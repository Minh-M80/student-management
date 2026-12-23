module.exports = (sequelize, DataTypes) => {
  const Enrollment = sequelize.define(
    'Enrollment',
    {
      id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
      studentId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, field: 'student_id' },
      courseId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, field: 'course_id' },
      semester: { type: DataTypes.STRING(20), allowNull: false },
      createdAt: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW,
        field: 'created_at',
      },
    },
    {
      tableName: 'enrollments',
      modelName: 'Enrollment',
      timestamps: false,
      indexes: [
        {
          name: 'uq_enroll',
          unique: true,
          fields: ['student_id', 'course_id', 'semester'],
        },
      ],
    },
  );

  Enrollment.associate = (models) => {
    Enrollment.belongsTo(models.Student, { foreignKey: 'studentId' });
    Enrollment.belongsTo(models.Course, { foreignKey: 'courseId' });
  };

  return Enrollment;
};
