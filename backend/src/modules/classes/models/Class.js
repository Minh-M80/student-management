module.exports = (sequelize, DataTypes) => {
  const Class = sequelize.define(
    'Class',
    {
      id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
      classCode: {
        type: DataTypes.STRING(20),
        allowNull: false,
        unique: true,
        field: 'class_code',
      },
      className: { type: DataTypes.STRING(150), allowNull: false, field: 'class_name' },
      homeroomTeacherId: {
        type: DataTypes.INTEGER.UNSIGNED,
        allowNull: true,
        field: 'homeroom_teacher_id',
      },
      schoolYear: { type: DataTypes.STRING(20), allowNull: true, field: 'school_year' },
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
    { tableName: 'classes', modelName: 'Class', timestamps: false },
  );

  Class.associate = (models) => {
    Class.belongsTo(models.Teacher, {
      foreignKey: 'homeroomTeacherId',
      as: 'homeroomTeacher',
    });
    Class.hasMany(models.Student, { foreignKey: 'classId', as: 'students' });
  };

  return Class;
};
