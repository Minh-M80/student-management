import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Button, Empty, Input, Popconfirm, Spin, Typography } from 'antd';
import { DeleteOutlined, PlusOutlined, SendOutlined, StopOutlined } from '@ant-design/icons';
import { chatbotApi, chatErrorMessage, isChatCancelled } from '../api.js';
import ChatMessage from './ChatMessage.jsx';

const SUGGESTIONS = [
  'Điểm tổng kết được tính như thế nào?',
  'Quy chế thi cử có những điểm gì cần lưu ý?',
  'Học phí và thông tin môn học được tra cứu ở đâu?',
];

async function fetchAllMessages(id) {
  const rows = [];
  let page = 1;
  let totalPages = 1;
  do {
    const result = await chatbotApi.listMessages(id, { page, pageSize: 100 });
    rows.push(...(result.data || []));
    totalPages = result.meta?.totalPages || 1;
    page += 1;
  } while (page <= totalPages);
  return rows;
}

function ChatDrawer({ open }) {
  const [sessions, setSessions] = useState([]);
  const [sessionMeta, setSessionMeta] = useState({ page: 1, totalPages: 1 });
  const [selectedId, setSelectedId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [error, setError] = useState('');
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [creating, setCreating] = useState(false);
  const [sending, setSending] = useState(false);
  const selectedRef = useRef(null);
  const requestRef = useRef(null);
  const loadVersion = useRef(0);
  const localId = useRef(0);
  const scrollRef = useRef(null);

  const cancelActive = useCallback(() => {
    requestRef.current?.abort();
    requestRef.current = null;
  }, []);

  const loadSessions = useCallback(async (page = 1) => {
    const result = await chatbotApi.listSessions({ page, pageSize: 15 });
    setSessions((current) => page === 1 ? result.data : [...current, ...result.data]);
    setSessionMeta(result.meta || { page, totalPages: page });
    return result.data;
  }, []);

  const selectSession = useCallback(async (id) => {
    cancelActive();
    const version = ++loadVersion.current;
    selectedRef.current = id;
    setSelectedId(id);
    setMessages([]);
    setSending(false);
    setLoadingMessages(true);
    setError('');
    try {
      const rows = await fetchAllMessages(id);
      if (version === loadVersion.current) setMessages(rows);
    } catch (requestError) {
      if (version === loadVersion.current) setError(chatErrorMessage(requestError));
    } finally {
      if (version === loadVersion.current) setLoadingMessages(false);
    }
  }, [cancelActive]);

  useEffect(() => {
    if (!open) {
      setSending(false);
      setLoadingMessages(false);
      return undefined;
    }
    let active = true;
    setLoadingSessions(true);
    setError('');
    chatbotApi.listSessions({ page: 1, pageSize: 15 }).then(async (result) => {
      if (!active) return;
      const rows = result.data || [];
      setSessions(rows);
      setSessionMeta(result.meta || { page: 1, totalPages: 1 });
      const id = selectedRef.current ?? rows[0]?.id;
      if (id != null) await selectSession(id);
    }).catch((requestError) => {
      if (active) setError(chatErrorMessage(requestError));
    }).finally(() => {
      if (active) setLoadingSessions(false);
    });
    return () => {
      active = false;
      loadVersion.current += 1;
      cancelActive();
    };
  }, [open, selectSession, cancelActive]);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages, loadingMessages]);

  async function createSession() {
    if (creating || sending) return;
    setCreating(true);
    setError('');
    try {
      const session = await chatbotApi.createSession();
      setInput('');
      await selectSession(session.id);
      await loadSessions();
    } catch (requestError) {
      setError(chatErrorMessage(requestError));
    } finally {
      setCreating(false);
    }
  }

  async function deleteSession(id) {
    setError('');
    try {
      await chatbotApi.deleteSession(id);
      if (String(selectedRef.current) === String(id)) {
        cancelActive();
        loadVersion.current += 1;
        selectedRef.current = null;
        setSelectedId(null);
        setMessages([]);
        setSending(false);
        setLoadingMessages(false);
      }
      const rows = await loadSessions();
      if (selectedRef.current == null && rows[0]) await selectSession(rows[0].id);
    } catch (requestError) {
      setError(chatErrorMessage(requestError));
    }
  }

  function updateAnswer(id, update) {
    setMessages((current) => current.map((item) => item.localId === id ? { ...item, ...update(item) } : item));
  }

  async function sendMessage() {
    const text = input.trim();
    if (!text || sending || creating || loadingMessages) return;
    const controller = new AbortController();
    requestRef.current = controller;
    const userId = ++localId.current;
    const answerId = ++localId.current;
    let completed = false;
    setSending(true);
    setError('');

    try {
      let id = selectedRef.current;
      if (id == null) {
        const session = await chatbotApi.createSession(controller.signal);
        if (controller.signal.aborted) return;
        id = session.id;
        selectedRef.current = id;
        setSelectedId(id);
        setMessages([]);
      }
      setInput('');
      setMessages((current) => [
        ...current,
        { localId: userId, role: 'user', content: text },
        { localId: answerId, role: 'assistant', content: '', sources: [], streaming: true },
      ]);
      await chatbotApi.streamChat({
        sessionId: id,
        message: text,
        signal: controller.signal,
        onEvent(event, data) {
          if (controller.signal.aborted) return;
          if (event === 'token') updateAnswer(answerId, (item) => ({ content: item.content + (data.text || '') }));
          if (event === 'sources') updateAnswer(answerId, () => ({ sources: Array.isArray(data) ? data : [] }));
          if (event === 'done') completed = true;
          if (event === 'error') throw new Error(data.message || 'Không thể hoàn tất câu trả lời.');
        },
      });
      if (!completed && !controller.signal.aborted) throw new Error('Luồng chat kết thúc trước khi hoàn tất.');
      if (completed) await loadSessions().catch(() => {});
    } catch (requestError) {
      if (!controller.signal.aborted && !isChatCancelled(requestError)) {
        setError(chatErrorMessage(requestError));
        setMessages((current) => current.filter((item) => item.localId !== userId && item.localId !== answerId));
        setInput(text);
      }
    } finally {
      if (requestRef.current === controller) {
        updateAnswer(answerId, (item) => ({
          streaming: false,
          stopped: controller.signal.aborted || (!completed && Boolean(item.content)),
        }));
        setSending(false);
        requestRef.current = null;
      }
    }
  }

  return (
    <div className="chatbot-layout">
      <aside className="chatbot-sidebar">
        <Button type="primary" block icon={<PlusOutlined />} onClick={createSession} loading={creating} disabled={sending}>
          Cuộc trò chuyện mới
        </Button>
        <Typography.Text strong>Lịch sử</Typography.Text>
        {loadingSessions && <Spin size="small" />}
        <div className="chatbot-session-list">
          {sessions.map((session) => (
            <div className="chatbot-session-row" key={session.id}>
              <Button
                className="chatbot-session-button"
                type={String(selectedId) === String(session.id) ? 'primary' : 'text'}
                onClick={() => selectSession(session.id)}
              >
                {session.title || 'Cuộc trò chuyện mới'}
              </Button>
              <Popconfirm title="Xóa cuộc trò chuyện này?" okText="Xóa" cancelText="Hủy" onConfirm={() => deleteSession(session.id)}>
                <Button type="text" size="small" icon={<DeleteOutlined />} aria-label="Xóa cuộc trò chuyện" />
              </Popconfirm>
            </div>
          ))}
        </div>
        {sessionMeta.page < sessionMeta.totalPages && (
          <Button size="small" onClick={() => loadSessions(sessionMeta.page + 1).catch((requestError) => setError(chatErrorMessage(requestError)))}>
            Xem thêm
          </Button>
        )}
      </aside>
      <section className="chatbot-conversation">
        {error && <Alert type="error" showIcon message={error} closable onClose={() => setError('')} />}
        <div className="chatbot-messages" ref={scrollRef}>
          {loadingMessages ? <Spin /> : messages.length === 0 ? (
            <div className="chatbot-empty">
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Bạn muốn hỏi điều gì?" />
              {SUGGESTIONS.map((suggestion) => (
                <Button key={suggestion} onClick={() => setInput(suggestion)}>{suggestion}</Button>
              ))}
            </div>
          ) : messages.map((item, index) => <ChatMessage key={item.id ?? item.localId ?? index} item={item} />)}
        </div>
        <div className="chatbot-compose">
          <Input.TextArea
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onPressEnter={(event) => {
              if (!event.shiftKey) {
                event.preventDefault();
                sendMessage();
              }
            }}
            placeholder="Nhập câu hỏi của bạn…"
            maxLength={1000}
            autoSize={{ minRows: 2, maxRows: 5 }}
            disabled={loadingMessages}
          />
          {sending ? (
            <Button icon={<StopOutlined />} onClick={() => requestRef.current?.abort()}>Dừng</Button>
          ) : (
            <Button type="primary" icon={<SendOutlined />} onClick={sendMessage} disabled={!input.trim() || creating || loadingMessages}>
              Gửi
            </Button>
          )}
        </div>
      </section>
    </div>
  );
}

export default ChatDrawer;
