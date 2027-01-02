function createMockMeiliIndex() {
  const succeededTask = async () => ({ status: 'succeeded' });
  return {
    addDocuments: jest.fn(() => ({ taskUid: 0, waitTask: succeededTask })),
    deleteDocuments: jest.fn(() => ({ taskUid: 0, waitTask: succeededTask })),
    deleteAllDocuments: jest.fn(() => ({ taskUid: 0, waitTask: succeededTask })),
    updateSettings: jest.fn(() => ({ taskUid: 0, waitTask: succeededTask })),
    search: jest.fn(async () => ({
      hits: [],
      estimatedTotalHits: 0,
      facetDistribution: {},
      processingTimeMs: 0,
    })),
  };
}

const mockMeiliClient = {
  health: jest.fn(async () => ({ status: 'available' })),
  index: jest.fn(() => createMockMeiliIndex()),
};

jest.mock('../src/modules/search/meili/client', () => ({
  getMeiliClient: jest.fn(async () => mockMeiliClient),
  isHealthy: jest.fn(async () => false),
}));

jest.mock('../src/modules/chatbot/providers/gemini', () => {
  const { createMockProvider } = require('../src/modules/chatbot/providers/mock');
  return {
    createGeminiProvider: jest.fn(() => createMockProvider()),
  };
});
