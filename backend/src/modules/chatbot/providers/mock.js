const { createHash } = require('node:crypto');

const EMBEDDING_DIMENSIONS = 64;
const MOCK_ANSWER = 'Đây là câu trả lời mẫu từ provider mock.';

function hashEmbedding(text) {
  const values = [];

  for (let block = 0; values.length < EMBEDDING_DIMENSIONS; block += 1) {
    const digest = createHash('sha256')
      .update(`${block}:${text}`, 'utf8')
      .digest();

    for (let offset = 0; offset < digest.length && values.length < EMBEDDING_DIMENSIONS; offset += 2) {
      const unsigned = digest.readUInt16BE(offset);
      values.push((unsigned / 32767.5) - 1);
    }
  }

  const magnitude = Math.sqrt(values.reduce((sum, value) => sum + value * value, 0));
  return values.map((value) => value / magnitude);
}

function createMockProvider() {
  return {
    name: 'mock',
    async embed(texts) {
      if (!Array.isArray(texts) || texts.some((text) => typeof text !== 'string')) {
        throw new TypeError('embed(texts) expects an array of strings.');
      }
      return texts.map(hashEmbedding);
    },
    async *chat({ signal } = {}) {
      if (signal?.aborted) throw signal.reason || new Error('AI request was aborted.');
      yield MOCK_ANSWER;
    },
  };
}

module.exports = { createMockProvider, EMBEDDING_DIMENSIONS };
