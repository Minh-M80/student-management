import { useState } from 'react';
import { Drawer, FloatButton } from 'antd';
import { MessageOutlined } from '@ant-design/icons';
import ChatDrawer from './ChatDrawer.jsx';
import '../chatbot.css';

function ChatWidget() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <FloatButton
        icon={<MessageOutlined />}
        tooltip="Chatbot"
        onClick={() => setOpen(true)}
      />
      <Drawer
        title="Trợ lý học vụ"
        placement="right"
        width="min(820px, 100vw)"
        open={open}
        onClose={() => setOpen(false)}
        styles={{ body: { padding: 0 } }}
      >
        <ChatDrawer open={open} />
      </Drawer>
    </>
  );
}

export default ChatWidget;
