export const APP_DOCUMENT_PATH = '/app';

const routes = new Set(['/', '/testing/kentucky/scientific', '/games', '/library', '/browser', '/web', '/ai', '/notes', '/code']);

export function appPath(value, origin = window.location.origin) {
  try {
    const url = new URL(value || '/', origin);
    if (url.origin !== origin) return '/';
    const path = url.pathname.replace(/\/$/, '') || '/';
    if (!routes.has(path) && !/^\/(library|games)\/[^/]+$/.test(path)) return '/';
    return `${path}${url.search}${url.hash}`;
  } catch { return '/'; }
}

export function initialAppPath() {
  if (window.location.pathname !== APP_DOCUMENT_PATH) {
    return appPath(`${window.location.pathname}${window.location.search}${window.location.hash}`);
  }
  try { return appPath(window.frameElement?.dataset.appPath); } catch { return '/'; }
}

export function rememberAppPath(value) {
  try { if (window.frameElement) window.frameElement.dataset.appPath = appPath(value); } catch { /* Embedded cross-origin previews cannot share parent state. */ }
}