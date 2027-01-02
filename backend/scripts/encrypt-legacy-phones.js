const app = require('../src/app');
const { sequelize, connect } = require('../src/core/db');
const { QueryTypes } = require('sequelize');
const { encryptValue, isEncryptedValue } = require('../src/core/utils/fieldEncryption');

function redactPhoneFields(value) {
  if (Array.isArray(value)) return value.map(redactPhoneFields);
  if (!value || typeof value !== 'object') return value;

  return Object.fromEntries(Object.entries(value).map(([key, nested]) => [
    key,
    key.toLowerCase() === 'phone' && nested ? '[REDACTED]' : redactPhoneFields(nested),
  ]));
}

async function main() {
  await connect();
  try {
    await app.initialize();
    const users = await sequelize.models.User.findAll({
      attributes: ['id', 'phone'],
      raw: true,
    });
    const legacyPhones = users.filter((user) => user.phone && !isEncryptedValue(user.phone));
    const auditLogs = await sequelize.models.AuditLog.findAll({
      attributes: ['id', 'detail'],
      raw: true,
    });
    const auditDetailsWithPhone = auditLogs
      .map((row) => ({ ...row, redactedDetail: redactPhoneFields(row.detail) }))
      .filter((row) => JSON.stringify(row.detail) !== JSON.stringify(row.redactedDetail));

    console.log(`Database: ${sequelize.config.database}`);
    console.log(`Legacy phone values found: ${legacyPhones.length}`);
    console.log(`Audit details with phone values: ${auditDetailsWithPhone.length}`);
    if (!process.argv.includes('--apply')) {
      console.log('Dry run only. Re-run with --apply to encrypt these values.');
      return;
    }

    await sequelize.transaction(async (transaction) => {
      for (const user of legacyPhones) {
        await sequelize.query(
          'UPDATE users SET phone = :phone WHERE id = :id',
          {
            replacements: {
              id: user.id,
              phone: encryptValue(user.phone, 'users.phone'),
            },
            type: QueryTypes.UPDATE,
            transaction,
          },
        );
      }
      for (const row of auditDetailsWithPhone) {
        await sequelize.models.AuditLog.update(
          { detail: row.redactedDetail },
          { where: { id: row.id }, transaction },
        );
      }
    });
    console.log(
      `Encrypted ${legacyPhones.length} legacy phone values and redacted ${auditDetailsWithPhone.length} audit details.`,
    );
  } finally {
    await sequelize.close();
  }
}

main().catch((error) => {
  console.error('Phone encryption migration failed:', error.message);
  process.exitCode = 1;
});
