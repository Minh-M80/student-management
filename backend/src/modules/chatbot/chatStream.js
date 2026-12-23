const { once } = require('node:events');
const AppError = require('../../core/utils/AppError');
const { persistCompletedTurn } = require('./chatHistory');

const HEARTBEAT_MS = 15_000;
const EVENT_NAMES = new Set(['token', 'sources', 'done', 'error']);

async function writeChunk(res, chunk, signal) {
  if (signal.aborted || res.destroyed || res.writableEnded) {
    throw signal.reason || new Error('Chat connection closed.');
  }
  if (!res.write(chunk)) await once(res, 'drain', { signal });
}

async function writeEvent(res, event, data, signal) {
  if (!EVENT_NAMES.has(event)) throw new TypeError('Unknown chat event.');
  await writeChunk(res, 'event: ' + event + '\ndata: ' + JSON.stringify(data) + '\n\n', signal);
}

async function streamPreparedChat({ res, provider, prompt, session, ChatMessage, question }) {
  const controller = new AbortController();
  const { signal } = controller;
  const onClose = () => {
    if (!res.writableEnded) controller.abort(new Error('Chat connection closed.'));
  };
  const onError = (error) => controller.abort(error);
  res.once('close', onClose);
  res.once('error', onError);
  let heartbeat;

  try {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    heartbeat = setInterval(() => {
      if (signal.aborted || res.destroyed || res.writableEnded || res.writableNeedDrain) return;
      try {
        res.write(': heartbeat\n\n');
      } catch (error) {
        controller.abort(error);
      }
    }, HEARTBEAT_MS);
    heartbeat.unref?.();

    let answer = '';
    if (!prompt.canAnswer) {
      answer = prompt.fallbackAnswer || '';
      if (answer) await writeEvent(res, 'token', { text: answer }, signal);
    } else {
      for await (const part of provider.chat({
        system: prompt.system,
        messages: prompt.messages,
        stream: true,
        signal,
      })) {
        if (typeof part !== 'string' || !part) continue;
        answer += part;
        await writeEvent(res, 'token', { text: part }, signal);
      }
    }

    signal.throwIfAborted();
    const sources = await persistCompletedTurn({
      session,
      ChatMessage,
      question: question ?? prompt.question,
      answer,
      sources: prompt.sources,
    });
    await writeEvent(res, 'sources', sources, signal);
    await writeEvent(res, 'done', {}, signal);
  } catch (error) {
    if (!res.headersSent) throw error;
    if (!signal.aborted) {
      console.error(
        '[chatbot] Stream failed:',
        error?.code || error?.name || 'Error',
        error?.upstreamStatus || error?.status || '',
        error?.message || '',
      );
    }
    if (!signal.aborted && !res.destroyed && !res.writableEnded) {
      try {
        await writeEvent(res, 'error', {
          code: error instanceof AppError ? error.code : 'CHAT_FAILED',
          message: error instanceof AppError
            ? error.message
            : 'Không thể hoàn tất câu trả lời. Vui lòng thử lại.',
        }, signal);
      } catch {
        controller.abort();
      }
    }
  } finally {
    if (heartbeat) clearInterval(heartbeat);
    res.removeListener('close', onClose);
    res.removeListener('error', onError);
    if (res.headersSent && !res.destroyed && !res.writableEnded) res.end();
  }
}

module.exports = { streamPreparedChat, writeEvent, HEARTBEAT_MS };
