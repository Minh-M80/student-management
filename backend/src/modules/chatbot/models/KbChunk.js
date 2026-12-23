module.exports = (sequelize, DataTypes) => {
  const KbChunk = sequelize.define(
    'KbChunk',
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      documentId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, field: 'document_id' },
      chunkIndex: { type: DataTypes.INTEGER, allowNull: false, field: 'chunk_index' },
      content: { type: DataTypes.TEXT, allowNull: false },
      embedding: { type: DataTypes.JSON, allowNull: true },
      createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'created_at' },
    },
    { tableName: 'kb_chunks', timestamps: false, underscored: false },
  );

  KbChunk.associate = (models) => {
    KbChunk.belongsTo(models.KbDocument, { foreignKey: 'documentId', as: 'document' });
  };

  return KbChunk;
};
