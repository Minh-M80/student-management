const { EventEmitter } = require('node:events');
const { invalidateNamespace } = require('./services/redisCache');

const eventBus = new EventEmitter();

function emitChanged({ entity, action, ids = [], actorId } = {}) {
  if (!entity || !action) {
    throw new TypeError('emitChanged requires entity and action.');
  }

  const payload = { entity, action, ids: Array.isArray(ids) ? ids : [ids] };
  if (actorId !== undefined) payload.actorId = actorId;
  const affectedCaches = {
    product: ['products', 'search-global'],
    student: ['search-global'],
    course: ['search-global', 'search-suggest'],
  }[entity] || [];
  for (const namespace of affectedCaches) void invalidateNamespace(namespace);
  eventBus.emit('entity.changed', payload);
  return payload;
}

module.exports = { eventBus, emitChanged };
