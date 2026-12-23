const { createGeminiProvider } = require('./gemini');
const { createMockProvider } = require('./mock');

const providerFactories = {
  gemini: createGeminiProvider,
  mock: createMockProvider,
};

function createProvider(name = process.env.AI_PROVIDER || 'gemini') {
  const normalizedName = String(name).trim().toLowerCase();
  const factory = providerFactories[normalizedName];

  if (!factory) {
    throw new Error(
      `AI_PROVIDER "${normalizedName || '(empty)'}" is not supported. Supported providers: ${Object.keys(providerFactories).join(', ')}.`,
    );
  }

  return factory();
}

function getProvider() {
  return createProvider();
}

module.exports = { createProvider, getProvider };
