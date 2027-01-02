const { decryptValue, encryptValue } = require('../../../core/utils/fieldEncryption');

module.exports = (sequelize, DataTypes) => {
  const User = sequelize.define(
    'User',
    {
      id: {
        type: DataTypes.INTEGER.UNSIGNED,
        primaryKey: true,
        autoIncrement: true,
      },
      username: {
        type: DataTypes.STRING(50),
        allowNull: false,
        unique: true,
      },
      email: {
        type: DataTypes.STRING(150),
        allowNull: false,
        unique: true,
      },
      passwordHash: {
        type: DataTypes.STRING(100),
        allowNull: false,
        field: 'password_hash',
      },
      fullName: {
        type: DataTypes.STRING(150),
        allowNull: false,
        field: 'full_name',
      },
      phone: {
        type: DataTypes.STRING(512),
        allowNull: true,
        get() {
          return decryptValue(this.getDataValue('phone'), 'users.phone');
        },
        set(value) {
          this.setDataValue(
            'phone',
            value === null || value === undefined || value === ''
              ? null
              : encryptValue(value, 'users.phone'),
          );
        },
      },
      avatar: {
        type: DataTypes.STRING(500),
        allowNull: true,
      },
      roleId: {
        type: DataTypes.INTEGER.UNSIGNED,
        allowNull: false,
        field: 'role_id',
      },
      status: {
        type: DataTypes.ENUM('active', 'locked'),
        allowNull: false,
        defaultValue: 'active',
      },
      twoFactorEnabled: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
        field: 'two_factor_enabled',
      },
      twoFactorSecretEncrypted: {
        type: DataTypes.STRING(512),
        allowNull: true,
        field: 'two_factor_secret_encrypted',
      },
      lastLoginAt: {
        type: DataTypes.DATE,
        allowNull: true,
        field: 'last_login_at',
      },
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
    {
      tableName: 'users',
      modelName: 'User',
      timestamps: false,
      underscored: false,
    },
  );

  User.associate = (models) => {
    User.belongsTo(models.Role, {
      foreignKey: 'roleId',
      as: 'role',
    });
  };

  return User;
};
