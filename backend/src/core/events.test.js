const { eventBus, emitChanged } = require('./events');

describe('emitChanged', () => {
  afterEach(() => {
    eventBus.removeAllListeners('entity.changed');
  });

  it('emits the entity.changed event with the supplied payload', () => {
    const listener = jest.fn();
    eventBus.once('entity.changed', listener);

    emitChanged({ entity: 'product', action: 'updated', ids: [4, 7], actorId: 12 });

    expect(listener).toHaveBeenCalledWith({
      entity: 'product',
      action: 'updated',
      ids: [4, 7],
      actorId: 12,
    });
  });
});
