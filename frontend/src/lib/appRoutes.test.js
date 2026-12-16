import { APP_DOCUMENT_PATH, appPath, initialAppPath, rememberAppPath } from './appRoutes';

afterEach(() => { jest.restoreAllMocks(); window.history.replaceState({}, '', '/'); });

test('supported app routes and game deep links stay internal', () => {
  for (const path of ['/', '/notes', '/library', '/web', '/ai', '/browser', '/testing/kentucky/scientific', '/library/2048.html', '/games/slope.html']) {
    expect(appPath(path)).toBe(path);
  }
  expect(appPath('/notes?tab=one#last')).toBe('/notes?tab=one#last');
});

test('unknown paths and foreign origins start at the calculator', () => {
  for (const path of ['/app', '/api/config', 'https://foreign.example/notes', 'javascript:alert(1)', '/unknown']) expect(appPath(path)).toBe('/');
});

test('embedded route restoration uses the fixed document and parent-owned state', () => {
  const frame = { dataset: { appPath: '/web' } };
  jest.spyOn(window, 'frameElement', 'get').mockReturnValue(frame);
  window.history.replaceState({}, '', APP_DOCUMENT_PATH);
  expect(initialAppPath()).toBe('/web');
  rememberAppPath('/notes');
  expect(frame.dataset.appPath).toBe('/notes');
  expect(window.location.pathname).toBe(APP_DOCUMENT_PATH);
});

test('a real child-document deep link is respected instead of stale state', () => {
  jest.spyOn(window, 'frameElement', 'get').mockReturnValue({ dataset: { appPath: '/notes' } });
  window.history.replaceState({}, '', '/library/2048.html');
  expect(initialAppPath()).toBe('/library/2048.html');
});