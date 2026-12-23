const { createClient } = require('redis');
const config = require('../config');

const RETRY_DELAY_MS = 10 * 1000;
let client;
let connectPromise;
let retryAfter = 0;

function getClient() {
  if (!config.redis.url || Date.now() < retryAfter) return null;
  if (!client) {
    client = createClient({
      url: config.redis.url,
      socket: {
        connectTimeout: 1000,
        reconnectStrategy: (retries) => (retries > 2 ? false : Math.min(retries * 100, 500)),
      },
    });
    client.on('error', (error) => {
      console.warn(`[redis] Cache connection unavailable: ${error.message}`);
    });
  }
  return client;
}

async function withRedis(operation) {
  const activeClient = getClient();
  if (!activeClient) return null;
  try {
    if (!activeClient.isReady) {
      if (!connectPromise) {
        connectPromise = activeClient.connect().catch((error) => {
          retryAfter = Date.now() + RETRY_DELAY_MS;
          client = null;
          throw error;
        }).finally(() => {
          connectPromise = null;
        });
      }
      await connectPromise;
    }
    return await operation(activeClient);
  } catch (_error) {
    retryAfter = Date.now() + RETRY_DELAY_MS;
    return null;
  }
}

module.exports = { withRedis };
