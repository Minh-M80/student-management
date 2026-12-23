const DEFAULT_CHUNK_SIZE = 800;
const DEFAULT_CHUNK_OVERLAP = 100;

function positiveInteger(value, fallback, name) {
  const parsed = Number(value ?? fallback);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new TypeError(`${name} must be a positive integer.`);
  }
  return parsed;
}

function splitSentences(content) {
  const paragraphs = String(content || '')
    .replace(/\r\n?/g, '\n')
    .split(/\n+/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
  const sentences = [];
  const sentenceEnd = /[.!?。！？]+(?:["')\]]+)?(?=\s|$)/g;

  for (const paragraph of paragraphs) {
    let start = 0;
    let match = sentenceEnd.exec(paragraph);
    while (match) {
      const end = sentenceEnd.lastIndex;
      const sentence = paragraph.slice(start, end).trim();
      if (sentence) sentences.push(sentence);
      start = end;
      match = sentenceEnd.exec(paragraph);
    }

    const remainder = paragraph.slice(start).trim();
    if (remainder) sentences.push(remainder);
    sentenceEnd.lastIndex = 0;
  }

  return sentences;
}

function chunkDocument({ title, content }, options = {}) {
  const heading = String(title || '').trim();
  const text = String(content || '').trim();
  const chunkSize = positiveInteger(options.chunkSize ?? process.env.RAG_CHUNK_SIZE, DEFAULT_CHUNK_SIZE, 'RAG_CHUNK_SIZE');
  const overlap = Number(options.chunkOverlap ?? process.env.RAG_CHUNK_OVERLAP ?? DEFAULT_CHUNK_OVERLAP);

  if (!Number.isInteger(overlap) || overlap < 0 || overlap >= chunkSize) {
    throw new TypeError('RAG_CHUNK_OVERLAP must be an integer from 0 to RAG_CHUNK_SIZE - 1.');
  }

  const sentences = splitSentences(text);
  const prefix = heading ? `${heading}\n` : '';
  if (sentences.length === 0) return prefix.trim() ? [prefix.trim()] : [];

  const bodyLimit = Math.max(1, chunkSize - prefix.length);
  const chunks = [];
  let start = 0;

  while (start < sentences.length) {
    let end = start;
    let body = '';

    while (end < sentences.length) {
      const candidate = body ? `${body} ${sentences[end]}` : sentences[end];
      if (body && candidate.length > bodyLimit) break;
      body = candidate;
      end += 1;
      // Keep a long sentence intact even when it exceeds the target size.
      if (body.length > bodyLimit) break;
    }

    chunks.push(`${prefix}${body}`.trim());
    if (end >= sentences.length) break;

    let nextStart = end;
    let overlapLength = 0;
    while (nextStart > start + 1) {
      const previousSentence = sentences[nextStart - 1];
      const candidateLength = overlapLength + previousSentence.length + (overlapLength ? 1 : 0);
      if (candidateLength > overlap) break;
      overlapLength = candidateLength;
      nextStart -= 1;
    }
    start = Math.max(start + 1, nextStart);
  }

  return chunks;
}

module.exports = { chunkDocument, splitSentences, DEFAULT_CHUNK_SIZE, DEFAULT_CHUNK_OVERLAP };
