import { useState } from 'react';
import { Button, Modal, Typography, message as toast } from 'antd';
import { CopyOutlined, FileTextOutlined } from '@ant-design/icons';
import MarkdownText from './MarkdownText.jsx';

function ChatMessage({ item }) {
  const [source, setSource] = useState(null);
  const assistant = item.role === 'assistant';
  const sources = Array.isArray(item.sources) ? item.sources : [];

  async function copyAnswer() {
    try {
      await navigator.clipboard.writeText(item.content || '');
      toast.success('Đã sao chép câu trả lời.');
    } catch {
      toast.error('Không sao chép được câu trả lời.');
    }
  }

  return (
    <div className={'chatbot-message ' + (assistant ? 'chatbot-message-assistant' : 'chatbot-message-user')}>
      <div className="chatbot-bubble">
        {assistant ? <MarkdownText text={item.content || ''} /> : <span className="chatbot-user-text">{item.content}</span>}
        {item.streaming && <span className="chatbot-typing">Đang trả lời…</span>}
        {item.stopped && <span className="chatbot-typing">Đã dừng</span>}
      </div>
      {assistant && sources.length > 0 && (
        <div className="chatbot-sources">
          {sources.map((entry, index) => (
            <Button
              key={String(entry.documentId) + '-' + String(entry.chunkIndex) + '-' + index}
              size="small"
              icon={<FileTextOutlined />}
              onClick={() => setSource(entry)}
            >
              [{entry.index ?? index + 1}] {entry.title || 'Tài liệu'}
            </Button>
          ))}
        </div>
      )}
      {assistant && item.content && !item.streaming && (
        <Button type="text" size="small" icon={<CopyOutlined />} onClick={copyAnswer}>Sao chép</Button>
      )}
      <Modal
        title={source?.title || 'Nguồn trích dẫn'}
        open={Boolean(source)}
        onCancel={() => setSource(null)}
        footer={null}
      >
        <Typography.Paragraph className="chatbot-excerpt">
          {source?.excerpt || 'Phiên này chưa có nội dung đoạn trích.'}
        </Typography.Paragraph>
      </Modal>
    </div>
  );
}

export default ChatMessage;
