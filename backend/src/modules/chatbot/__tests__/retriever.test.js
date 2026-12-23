const { Op } = require('sequelize');
const { retrieve, clearRetrieverCache } = require('../rag/retriever');

function makeModels({ documents, chunks }) {
  const chunkQueries = [];
  const KbDocument = {
    findAll: jest.fn(async () => documents),
  };
  const KbChunk = {
    findAll: jest.fn(async (options) => {
      chunkQueries.push(options);
      const allowedIds = options.where.documentId[Op.in].map(String);
      let rows = chunks.filter((chunk) => allowedIds.includes(String(chunk.documentId)) && chunk.embedding);
      if (options.where[Op.or]) {
        const patterns = options.where[Op.or].map((condition) => condition.content[Op.like]);
        rows = rows.filter((chunk) => patterns.some((pattern) => {
          const term = pattern.slice(1, -1).replace(/\\([\\%_])/g, '$1').toLocaleLowerCase('vi');
          return chunk.content.toLocaleLowerCase('vi').includes(term);
        }));
      }
      return rows;
    }),
  };
  return { models: { KbDocument, KbChunk }, chunkQueries };
}

describe('chatbot retriever permission filtering', () => {
  beforeEach(() => clearRetrieverCache());

  it('never loads or returns another student’s grade chunks for an own-scoped permission', async () => {
    const documents = [
      { id: 1, requiredPermission: null, ownerUserId: null },
      { id: 2, requiredPermission: 'grade.read', ownerUserId: 202 },
      { id: 3, requiredPermission: 'grade.read', ownerUserId: 101 },
    ];
    const chunks = [
      { id: 11, documentId: 1, chunkIndex: 0, content: 'Quy chế điểm', embedding: [1, 0], document: { id: 1, title: 'Quy chế' } },
      { id: 22, documentId: 2, chunkIndex: 0, content: 'Điểm riêng của sinh viên 202', embedding: [1, 0], document: { id: 2, title: 'Điểm SV202' } },
      { id: 33, documentId: 3, chunkIndex: 0, content: 'Điểm của sinh viên hiện tại', embedding: [0.99, 0.01], document: { id: 3, title: 'Điểm của tôi' } },
    ];
    const { models, chunkQueries } = makeModels({ documents, chunks });
    const provider = { embed: jest.fn(async () => [[1, 0]]) };
    const resolvePermissionScope = jest.fn(async (_roleId, code) => (code === 'grade.read' ? 'own' : null));

    const result = await retrieve({
      question: 'Điểm của tôi',
      req: { user: { id: 101, roleId: 7 } },
      models,
      provider,
      resolvePermissionScope,
      minimumSimilarity: 0,
    });

    expect(result.results.map((item) => item.documentId)).not.toContain(2);
    expect(result.sources.map((item) => item.documentId)).not.toContain(2);
    expect(chunkQueries).toHaveLength(2);
    for (const query of chunkQueries) {
      expect(query.where.documentId[Op.in].map(String)).toEqual(['1', '3']);
    }
  });

  it('does not fetch grade chunks when the user lacks grade.read', async () => {
    const documents = [
      { id: 2, requiredPermission: 'grade.read', ownerUserId: 202 },
    ];
    const { models } = makeModels({
      documents,
      chunks: [{ id: 22, documentId: 2, chunkIndex: 0, content: 'Private grade', embedding: [1, 0], document: { id: 2, title: 'Private' } }],
    });
    const provider = { embed: jest.fn(async () => [[1, 0]]) };
    const result = await retrieve({
      question: 'Điểm',
      req: { user: { id: 101, roleId: 8 } },
      models,
      provider,
      resolvePermissionScope: jest.fn(async () => null),
    });

    expect(result).toEqual({ results: [], sources: [] });
    expect(models.KbChunk.findAll).not.toHaveBeenCalled();
    expect(provider.embed).not.toHaveBeenCalled();
  });
});
