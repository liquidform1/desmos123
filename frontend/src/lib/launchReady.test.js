import { watchWorkspaceReady } from './launchReady';

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

function fixture() {
  const listeners = {};
  const popup = { addEventListener: (name, handler) => { listeners[name] = handler; }, removeEventListener: (name, handler) => { if (listeners[name] === handler) delete listeners[name]; } };
  const frame = { contentWindow: {} }, onReady = jest.fn(), onFailure = jest.fn();
  const stop = watchWorkspaceReady(popup, frame, window.location.origin, { onReady, onFailure });
  const event = { origin: window.location.origin, source: frame.contentWindow, data: { channel: 'calculator-launch', type: 'ready' } };
  return { listeners, frame, onReady, onFailure, stop, event };
}

test('only the loaded trusted app can complete launch, once', () => {
  const f = fixture(), handler = f.listeners.message;
  handler({ ...f.event, source: {} });
  handler({ ...f.event, origin: 'https://foreign.example' });
  handler({ ...f.event, data: { channel: 'other', type: 'ready' } });
  expect(f.onReady).not.toHaveBeenCalled();
  handler(f.event); handler(f.event);
  jest.runAllTimers();
  expect(f.onReady).toHaveBeenCalledTimes(1);
  expect(f.onFailure).not.toHaveBeenCalled();
});

test('a timed-out or closed workspace never signals success', () => {
  const pending = fixture();
  jest.advanceTimersByTime(30000);
  expect(pending.onFailure).toHaveBeenCalledTimes(1);
  expect(pending.onReady).not.toHaveBeenCalled();
  const closed = fixture();
  closed.listeners.pagehide();
  expect(closed.onFailure).toHaveBeenCalledTimes(1);
  expect(closed.onReady).not.toHaveBeenCalled();
});

test('leaving the original page cancels any late redirect callback', () => {
  const f = fixture(), handler = f.listeners.message;
  window.dispatchEvent(new Event('pagehide'));
  handler(f.event); jest.runAllTimers();
  expect(f.onReady).not.toHaveBeenCalled();
  expect(f.onFailure).not.toHaveBeenCalled();
});