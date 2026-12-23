import { usePermission } from '../../core/auth/usePermission.js';
import ChatWidget from './components/ChatWidget.jsx';

function ChatbotWidget() {
  const { can } = usePermission();

  return can('chatbot.use') ? <ChatWidget /> : null;
}

export default ChatbotWidget;
