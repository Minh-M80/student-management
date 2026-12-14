const { EventEmitter } = require('node:events');

const eventBus = new EventEmitter();

function emitChanged({ entity, action, ids = [], actorId } = {}) {
  if (!entity || !action) {
    throw new TypeError('emitChanged requires entity and action.');
  }

  const payload = { entity, action, ids: Array.isArray(ids) ? ids : [ids] };
  if (actorId !== undefined) payload.actorId = actorId;
  eventBus.emit('entity.changed', payload);
  return payload;
}

module.exports = { eventBus, emitChanged };
