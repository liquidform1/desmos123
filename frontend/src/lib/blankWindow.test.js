import { insideBlankWindow, openBlankWindow } from './blankWindow';

afterEach(() => jest.restoreAllMocks());

test('opens the complete same-origin app without an opener', () => {
  const doc = document.implementation.createHTMLDocument('');
  const popup = { document: doc, closed: false, opener: window, focus: jest.fn(), close: jest.fn(), addEventListener: jest.fn(), removeEventListener: jest.fn() };
  const opened = jest.spyOn(window, 'open').mockReturnValue(popup);
  expect(openBlankWindow('/notes')).toBe(true);
  expect(opened).toHaveBeenCalledWith('about:blank', '_blank');
  expect(popup.opener).toBe(null);
  const frame = doc.querySelector('[data-testid="about-blank-app-frame"]');
  expect(frame.src).toBe(new URL('/app', window.location.origin).href);
  expect(frame.dataset.appPath).toBe('/notes');
  expect(doc.documentElement.dataset.calculatorWindow).toBe('true');
  expect(popup.focus).toHaveBeenCalled();
  expect(popup.addEventListener).toHaveBeenCalledWith('beforeunload', expect.any(Function), { capture: true });
});

test('blocked windows return a safe result', () => {
  jest.spyOn(window, 'open').mockReturnValue(null);
  expect(openBlankWindow('/web')).toBe(false);
});

test('sandbox window-open exceptions are handled', () => {
  jest.spyOn(window, 'open').mockImplementation(() => { throw new Error('Blocked by browser'); });
  expect(openBlankWindow('/library')).toBe(false);
});

test('launcher cannot be used for a foreign origin', () => {
  const opened = jest.spyOn(window, 'open');
  expect(() => openBlankWindow('https://foreign.example/')).toThrow('Only app pages');
  expect(opened).not.toHaveBeenCalled();
  expect(insideBlankWindow()).toBe(false);
});

test('focus restrictions never close a populated app window', () => {
  const popup = { document: document.implementation.createHTMLDocument(''), closed: false,
    focus: jest.fn(() => { throw new Error('Focus denied'); }), close: jest.fn(), addEventListener: jest.fn() };
  jest.spyOn(window, 'open').mockReturnValue(popup);
  expect(openBlankWindow('/library')).toBe(true);
  expect(popup.close).not.toHaveBeenCalled();
  expect(popup.document.querySelector('iframe').dataset.appPath).toBe('/library');
});