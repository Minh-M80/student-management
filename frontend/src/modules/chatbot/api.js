import api from '../../core/api/client.js';
import { readChatStream } from './sse.js';

export const chatbotApi = {
  createSession: (signal) => api.post('/chatbot/sessions', {}, { signal }).then((response) => response.data.data),
  listSessions: (params) => api.get('/chatbot/sessions', { params }).then((response) => response.data),
  listMessages: (id, params) => api.get('/chatbot/sessions/' + id + '/messages', { params })
    .then((response) => response.data),
  deleteSession: (id) => api.delete('/chatbot/sessions/' + id).then((response) => response.data.data),

  async streamChat({ sessionId, message, signal, onEvent }) {
    const response = await api.post('/chatbot/chat', { sessionId, message }, {
      adapter: 'fetch',
      responseType: 'stream',
      headers: { Accept: 'text/event-stream' },
      signal,
    });
    await readChatStream(response.data, onEvent);
  },
};

export function chatErrorMessage(error) {
  if (error?.response?.status === 429 || error?.code === 'RATE_LIMITED') {
    return 'Bạn đã gửi nhiều câu hỏi. Vui lòng đợi một chút rồi thử lại.';
  }
  if (error?.response?.status === 401) return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
  if (!error?.response && (error?.code === 'ERR_NETWORK' || error instanceof TypeError)) {
    return 'Không kết nối được với máy chủ. Vui lòng kiểm tra kết nối.';
  }
  return error?.response?.data?.message || error?.message || 'Không thể hoàn tất yêu cầu chat.';
}

export function isChatCancelled(error) {
  return error?.name === 'AbortError' || error?.code === 'ERR_CANCELED';
}
