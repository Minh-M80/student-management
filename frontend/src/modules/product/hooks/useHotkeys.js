import { useEffect } from 'react';

function isEditable(target) {
  return target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA' || target?.isContentEditable;
}

export function useHotkeys(handlers, { modalOpen = false, can = () => true } = {}) {
  useEffect(() => {
    const listener = (event) => {
      const editable = isEditable(event.target);
      const modifier = event.altKey || event.ctrlKey;
      if (editable && !modifier) return;
      const key = event.code;
      const action = Object.entries(handlers).find(([, value]) => value.code === key && Boolean(value.alt) === event.altKey && Boolean(value.ctrl) === event.ctrlKey && Boolean(value.shift) === event.shiftKey);
      if (!action) return;
      const [actionId, config] = action;
      if (modalOpen && !['save', 'close'].includes(actionId)) return;
      if (config.permission && !can(config.permission)) return;
      if (typeof handlers[actionId].run !== 'function') return;
      event.preventDefault();
      event.stopPropagation();
      handlers[actionId].run(event);
    };
    document.addEventListener('keydown', listener);
    return () => document.removeEventListener('keydown', listener);
  }, [handlers, modalOpen, can]);
}

