import React from 'react';

function inlineText(text) {
  return text.split(/(\*\*[^*\n]+\*\*|`[^`\n]+`|\*[^*\n]+\*)/g).map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={index}>{part.slice(2, -2)}</strong>;
    if (part.startsWith('`') && part.endsWith('`')) return <code key={index}>{part.slice(1, -1)}</code>;
    if (part.startsWith('*') && part.endsWith('*')) return <em key={index}>{part.slice(1, -1)}</em>;
    return <React.Fragment key={index}>{part}</React.Fragment>;
  });
}

function MarkdownText({ text = '' }) {
  const lines = String(text).split(/\r?\n/);
  const blocks = [];
  let list = [];
  let listType = 'ul';
  let code = null;
  const flushList = () => {
    if (!list.length) return;
    const items = list;
    const ListTag = listType;
    blocks.push(<ListTag key={'list-' + blocks.length}>{items.map((item, index) => <li key={index}>{inlineText(item)}</li>)}</ListTag>);
    list = [];
  };

  for (const line of lines) {
    if (/^\s*```/.test(line)) {
      flushList();
      if (code === null) code = [];
      else {
        blocks.push(<pre key={blocks.length}><code>{code.join('\n')}</code></pre>);
        code = null;
      }
      continue;
    }
    if (code !== null) {
      code.push(line);
      continue;
    }
    const bullet = line.match(/^\s*([-*]|\d+\.)\s+(.+)$/);
    if (bullet) {
      const type = /\d/.test(bullet[1]) ? 'ol' : 'ul';
      if (list.length && type !== listType) flushList();
      listType = type;
      list.push(bullet[2]);
      continue;
    }
    flushList();
    if (!line.trim()) continue;
    const heading = line.match(/^\s{0,3}#{1,4}\s+(.+)$/);
    blocks.push(heading
      ? <p className="chatbot-heading" key={blocks.length}>{inlineText(heading[1])}</p>
      : <p key={blocks.length}>{inlineText(line)}</p>);
  }
  flushList();
  if (code !== null) blocks.push(<pre key={blocks.length}><code>{code.join('\n')}</code></pre>);
  return <div className="chatbot-markdown">{blocks}</div>;
}

export default MarkdownText;
