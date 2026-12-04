import { insideBlankWindow, openBlankWindow } from './blankWindow';

afterEach(() => jest.restoreAllMocks());

test('opens the app in a normal new tab without an opener', () => {
  const popup = { closed: false, opener: window, focus: jest.fn(), close: jest.fn() };
  const opened = jest.spyOn(window, 'open').mockReturnValue(popup);
  expect(openBlankWindow('/notes')).toBe(true);
  const url = new URL(opened.mock.calls[0][0]);
  expect(url.origin).toBe(window.location.origin);
  expect(url.pathname).toBe('/launch.html');
  expect(url.searchParams.get('path')).toBe('/notes');
  expect(opened.mock.calls[0][1]).toBe('_blank');
  expect(popup.opener).toBe(null);
  expect(popup.focus).toHaveBeenCalled();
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

test('focus restrictions never close an opened tab', () => {
  const popup = { closed: false, focus: jest.fn(() => { throw new Error('Focus denied'); }), close: jest.fn() };
  jest.spyOn(window, 'open').mockReturnValue(popup);
  expect(openBlankWindow('/library')).toBe(true);
  expect(popup.close).not.toHaveBeenCalled();
});
