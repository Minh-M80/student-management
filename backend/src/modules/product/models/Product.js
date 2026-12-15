module.exports = (sequelize, DataTypes) => {
  const Product = sequelize.define('Product', {
    ProductID: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, autoIncrement: true, primaryKey: true },
    ProductName: { type: DataTypes.STRING(255), allowNull: false },
    PathImage: { type: DataTypes.STRING(500), allowNull: true },
    ProductType: { type: DataTypes.STRING(100), allowNull: false },
    Quantity: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    Unit: { type: DataTypes.STRING(50), allowNull: false },
    Price: { type: DataTypes.DECIMAL(15, 2), allowNull: false, defaultValue: 0 },
    Description: { type: DataTypes.TEXT, allowNull: true },
    CreateDate: { type: DataTypes.DATE, allowNull: false, defaultValue: sequelize.literal('CURRENT_TIMESTAMP') },
    UpdateDate: { type: DataTypes.DATE, allowNull: false, defaultValue: sequelize.literal('CURRENT_TIMESTAMP') },
  }, {
    tableName: 'products',
    timestamps: false,
    freezeTableName: true,
  });

  return Product;
};
