const entities = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
};

function decodeSafeText(value) {
  return value.replace(/&(amp|lt|gt|quot|#39);/g, (entity) => entities[entity] || entity);
}

export default function HighlightedText({ value }) {
  if (value === null || value === undefined) return null;
  const text = String(value);
  const expression = /<mark>([\s\S]*?)<\/mark>/gi;
  const nodes = [];
  let cursor = 0;
  let match;
  let key = 0;

  while ((match = expression.exec(text))) {
    if (match.index > cursor) {
      nodes.push(<span key={`text-${key++}`}>{decodeSafeText(text.slice(cursor, match.index))}</span>);
    }
    nodes.push(<mark key={`highlight-${key++}`}>{decodeSafeText(match[1])}</mark>);
    cursor = expression.lastIndex;
  }

  if (cursor < text.length) nodes.push(<span key={`text-${key++}`}>{decodeSafeText(text.slice(cursor))}</span>);
  return nodes.length ? nodes : decodeSafeText(text);
}

