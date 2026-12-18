const HEALTH_TIMEOUT_MS = 1500;

const host = process.env.MEILI_HOST?.trim() || 'http://localhost:7700';
const apiKey = process.env.MEILI_MASTER_KEY?.trim();

let meiliClientPromise;
let healthClientPromise;

async function createClient(options = {}) {
  const { Meilisearch } = await import('meilisearch');

  return new Meilisearch({
    host,
    ...(apiKey ? { apiKey } : {}),
    ...options,
  });
}

function getMeiliClient() {
  if (!meiliClientPromise) meiliClientPromise = createClient();
  return meiliClientPromise;
}

function getHealthClient() {
  if (!healthClientPromise) {
    healthClientPromise = createClient({ timeout: HEALTH_TIMEOUT_MS });
  }
  return healthClientPromise;
}

async function isHealthy() {
  try {
    const client = await getHealthClient();
    const health = await client.health();
    return health?.status === 'available';
  } catch {
    return false;
  }
}

module.exports = {
  getMeiliClient,
  isHealthy,
};
