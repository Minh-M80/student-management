const AppError = require('../../../core/utils/AppError');

const API_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta';
const REQUEST_TIMEOUT_MS = 30_000;
const MAX_RETRIES = 2;
const RETRY_BASE_DELAY_MS = 250;

function requiredEnvironment(name) {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new AppError('AI_NOT_CONFIGURED', `Thiếu cấu hình ${name} cho AI_PROVIDER=gemini.`, 503);
  }
  return value;
}

function modelResource(name) {
  return name.startsWith('models/') ? name : `models/${name}`;
}

function modelUrlPath(model) {
  const modelName = model.startsWith('models/') ? model.slice('models/'.length) : model;
  return `models/${encodeURIComponent(modelName)}`;
}

function createRequestContext(parentSignal) {
  const controller = new AbortController();
  const onParentAbort = () => controller.abort(parentSignal.reason);

  if (parentSignal?.aborted) onParentAbort();
  else parentSignal?.addEventListener('abort', onParentAbort, { once: true });

  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort(new Error('AI provider request timed out after 30 seconds.'));
  }, REQUEST_TIMEOUT_MS);

  return {
    signal: controller.signal,
    wasTimedOut: () => timedOut,
    cleanup() {
      clearTimeout(timeout);
      parentSignal?.removeEventListener('abort', onParentAbort);
    },
  };
}

function isRetryableNetworkError(error, context, parentSignal) {
  if (parentSignal?.aborted) return false;
  if (error?.upstreamStatus === 429 || error?.status === 429) return true;
  return context.wasTimedOut() || error instanceof TypeError || error?.name === 'TypeError';
}

function delay(milliseconds, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason || new Error('AI request was aborted.'));
      return;
    }

    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, milliseconds);
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal.reason || new Error('AI request was aborted.'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

async function openRequest(url, body, parentSignal) {
  const apiKey = requiredEnvironment('AI_API_KEY');
  const context = createRequestContext(parentSignal);

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify(body),
      signal: context.signal,
    });

    if (!response.ok) {
      const errorPayload = await response.json().catch(() => null);
      const upstreamMessage = errorPayload?.error?.message
        ? String(errorPayload.error.message).slice(0, 200)
        : '';
      await response.body?.cancel().catch(() => {});
      const detail = upstreamMessage ? ` (${upstreamMessage})` : '';
      const error = response.status === 429
        ? new AppError('RATE_LIMITED', `Dịch vụ AI đang quá tải.${detail}`, 429)
        : new AppError('AI_PROVIDER_ERROR', `Dịch vụ AI trả về lỗi HTTP ${response.status}${detail}`, 502);
      error.upstreamStatus = response.status;
      throw error;
    }

    return { response, context };
  } catch (error) {
    context.cleanup();
    if (parentSignal?.aborted) throw parentSignal.reason || error;
    if (context.wasTimedOut()) {
      const timeoutError = new Error('Gemini API request timed out after 30 seconds.');
      timeoutError.retryable = true;
      throw timeoutError;
    }
    throw error;
  }
}

async function requestWithRetry(url, body, parentSignal, readResponse) {
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
    let request;
    try {
      request = await openRequest(url, body, parentSignal);
      return await readResponse(request.response, request.context);
    } catch (error) {
      if (request) request.context.cleanup();
      const retryable = error?.retryable || (request
        ? isRetryableNetworkError(error, request.context, parentSignal)
        : error?.status === 429 || error instanceof TypeError);

      if (!retryable || attempt === MAX_RETRIES || parentSignal?.aborted) throw error;
      await delay(RETRY_BASE_DELAY_MS * (2 ** attempt), parentSignal);
    }
  }

  throw new Error('Gemini API request failed.');
}

function responseText(response) {
  return (response?.candidates?.[0]?.content?.parts || [])
    .map((part) => part.text || '')
    .join('');
}

function normalizeMessages(messages) {
  if (!Array.isArray(messages)) throw new TypeError('chat(messages) expects an array.');

  return messages.map((message) => {
    if (!message || typeof message !== 'object') {
      throw new TypeError('Each chat message must have a role and content.');
    }
    const role = message.role === 'assistant' || message.role === 'model' ? 'model' : 'user';
    const content = typeof message.content === 'string' ? message.content : '';
    return { role, parts: [{ text: content }] };
  });
}

async function* parseSse(response, context, signal, onText) {
  if (!response.body) throw new Error('Gemini API returned an empty streaming response.');

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (true) {
      if (signal?.aborted) throw signal.reason || new Error('AI request was aborted.');
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let boundary = buffer.search(/\r?\n\r?\n/);
      while (boundary !== -1) {
        const event = buffer.slice(0, boundary);
        const separator = buffer.slice(boundary).match(/^\r?\n\r?\n/)[0];
        buffer = buffer.slice(boundary + separator.length);
        const data = event.split(/\r?\n/)
          .filter((line) => line.startsWith('data:'))
          .map((line) => line.slice(5).trim())
          .join('\n');

        if (data && data !== '[DONE]') {
          let parsed;
          try {
            parsed = JSON.parse(data);
          } catch {
            throw new Error('Gemini API returned an invalid streaming response.');
          }
          const text = responseText(parsed);
          if (text) {
            onText();
            yield text;
          }
        }
        boundary = buffer.search(/\r?\n\r?\n/);
      }
    }

    buffer += decoder.decode();
    if (buffer.trim()) {
      const data = buffer.split(/\r?\n/)
        .filter((line) => line.startsWith('data:'))
        .map((line) => line.slice(5).trim())
        .join('\n');
      if (data && data !== '[DONE]') {
        const text = responseText(JSON.parse(data));
        if (text) {
          onText();
          yield text;
        }
      }
    }
  } finally {
    context.cleanup();
    if (signal?.aborted) await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

function createGeminiProvider() {
  return {
    name: 'gemini',

    async embed(texts) {
      if (!Array.isArray(texts) || texts.some((text) => typeof text !== 'string')) {
        throw new TypeError('embed(texts) expects an array of strings.');
      }
      if (texts.length === 0) return [];

      const model = modelResource(requiredEnvironment('AI_EMBED_MODEL'));
      const embeddings = await requestWithRetry(
        `${API_BASE_URL}/${modelUrlPath(model)}:batchEmbedContents`,
        {
          requests: texts.map((text) => ({
            model,
            content: { parts: [{ text }] },
          })),
        },
        undefined,
        async (response, context) => {
          try {
            const result = await response.json();
            const vectors = result.embeddings?.map((item) => item.values);
            if (!Array.isArray(vectors) || vectors.length !== texts.length) {
              throw new Error('Gemini API returned an incomplete embedding batch.');
            }
            if (vectors.some((vector) => !Array.isArray(vector) || vector.length === 0 || vector.some((value) => !Number.isFinite(value)))) {
              throw new Error('Gemini API returned an invalid embedding vector.');
            }
            const dimensions = vectors[0].length;
            if (vectors.some((vector) => vector.length !== dimensions)) {
              throw new Error('Gemini API returned embedding vectors with inconsistent dimensions.');
            }
            return vectors;
          } finally {
            context.cleanup();
          }
        },
      );

      return embeddings;
    },

    async *chat({ system = '', messages = [], stream = true, signal } = {}) {
      const model = modelResource(requiredEnvironment('AI_CHAT_MODEL'));
      const contents = normalizeMessages(messages);
      if (contents.length === 0) throw new TypeError('chat(messages) requires at least one message.');

      const body = { contents };
      if (String(system).trim()) {
        body.systemInstruction = { parts: [{ text: String(system) }] };
      }
      const method = stream ? 'streamGenerateContent?alt=sse' : 'generateContent';
      const url = `${API_BASE_URL}/${modelUrlPath(model)}:${method}`;

      if (!stream) {
        const text = await requestWithRetry(url, body, signal, async (response, context) => {
          try {
            const result = await response.json();
            return responseText(result);
          } finally {
            context.cleanup();
          }
        });
        if (text) yield text;
        return;
      }

      let emittedText = false;
      for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
        let request;
        try {
          request = await openRequest(url, body, signal);
          yield* parseSse(request.response, request.context, signal, () => { emittedText = true; });
          return;
        } catch (error) {
          if (request) request.context.cleanup();
          const retryable = error?.retryable || (request
            ? isRetryableNetworkError(error, request.context, signal)
            : error?.status === 429 || error instanceof TypeError);
          if (!retryable || emittedText || attempt === MAX_RETRIES || signal?.aborted) throw error;
          await delay(RETRY_BASE_DELAY_MS * (2 ** attempt), signal);
        }
      }
    },
  };
}

module.exports = { createGeminiProvider, REQUEST_TIMEOUT_MS, MAX_RETRIES };
