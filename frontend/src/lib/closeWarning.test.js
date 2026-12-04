import { protectWindowClose } from './closeWarning';

test('native warning is attached only to the explicit owner window', () => {
  const owner = { addEventListener: jest.fn(), removeEventListener: jest.fn() };
  const inner = jest.spyOn(window, 'addEventListener');
  const cleanup = protectWindowClose(owner);
  const [eventName, handler, options] = owner.addEventListener.mock.calls[0];
  expect(eventName).toBe('beforeunload');
  expect(inner).not.toHaveBeenCalled();
  const event = { preventDefault: jest.fn(), returnValue: undefined };
  handler(event);
  expect(event.preventDefault).toHaveBeenCalled();
  expect(event.returnValue).toBe(true);
  cleanup();
  expect(owner.removeEventListener).toHaveBeenCalledWith(eventName, handler, options);
  inner.mockRestore();
});

test('a new app owner replaces the bootstrap guard without duplicate listeners', () => {
  const owner = { addEventListener: jest.fn(), removeEventListener: jest.fn() };
  const oldCleanup = protectWindowClose(owner);
  const oldHandler = owner.addEventListener.mock.calls[0][1];
  const currentCleanup = protectWindowClose(owner);
  const currentHandler = owner.addEventListener.mock.calls[1][1];
  expect(owner.removeEventListener).toHaveBeenCalledWith('beforeunload', oldHandler, { capture: true });
  oldCleanup();
  expect(owner.__calculatorCloseGuard).toBe(currentHandler);
  currentCleanup();
  expect(owner.__calculatorCloseGuard).toBeUndefined();
});