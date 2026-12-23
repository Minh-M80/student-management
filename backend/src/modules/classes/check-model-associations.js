const express = require('express');
const { connect, sequelize } = require('../../core/db');
const { loadModules } = require('../../core/loader');

async function checkClassAssociations() {
  try {
    await connect();
    const { models } = await loadModules(express());

    for (const modelName of ['Class', 'Teacher', 'Student']) {
      if (!models[modelName]) {
        throw new Error('Loader did not register model ' + modelName + '.');
      }
    }

    const sampleClass = await models.Class.findOne({
      where: { classCode: 'CNTT01' },
      attributes: ['id', 'classCode', 'className'],
      include: [
        {
          model: models.Teacher,
          as: 'homeroomTeacher',
          attributes: ['id', 'teacherCode'],
        },
        { model: models.Student, as: 'students', attributes: ['id', 'studentCode'] },
      ],
    });

    if (!sampleClass) {
      throw new Error('Sample class CNTT01 was not found. Load database/student_management.sql first.');
    }

    console.log(
      JSON.stringify(
        {
          classCode: sampleClass.classCode,
          className: sampleClass.className,
          homeroomTeacher: sampleClass.homeroomTeacher
            ? {
                id: sampleClass.homeroomTeacher.id,
                teacherCode: sampleClass.homeroomTeacher.teacherCode,
              }
            : null,
          students: sampleClass.students.map((student) => ({
            id: student.id,
            studentCode: student.studentCode,
          })),
        },
        null,
        2,
      ),
    );
  } finally {
    await sequelize.close();
  }
}

checkClassAssociations().catch((error) => {
  console.error(error.message);
  if (error.cause?.message) console.error('Database detail: ' + error.cause.message);
  process.exitCode = 1;
});
