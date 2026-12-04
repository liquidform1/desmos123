import { appPath } from './appRoutes';

export const LAUNCH_PAGE = '/launch.html';

// True when this app document is the frame inside the launch.html tab.
export function insideBlankWindow() {
  try {
    return window.self !== window.top && window.top.location.origin === window.location.origin
      && window.top.document.documentElement.dataset.calculatorWindow === 'true';
  } catch { return false; }
}

// Opens the app in a normal new tab (launch.html), which carries the same title and favicon.
export function openBlankWindow(path, callbacks) {
  const target = new URL(path, window.location.origin);
  if (target.origin !== window.location.origin) throw new Error('Only app pages can open in this window.');
  const page = new URL(LAUNCH_PAGE, window.location.origin);
  page.searchParams.set('path', appPath(target.href));
  let popup;
  try { popup = window.open(page.href, '_blank'); } catch { return false; }
  if (!popup || popup.closed) return false;
  try { popup.opener = null; } catch { /* Some browsers lock opener; the tab still works. */ }
  try { popup.focus(); } catch { /* Focus restrictions must not close an opened workspace. */ }
  if (callbacks) watchLaunchPage(popup, callbacks);
  return true;
}

function watchLaunchPage(popup, { onReady, onFailure }) {
  const started = Date.now();
  let timer;
  const finish = callback => {
    clearInterval(timer);
    window.removeEventListener('pagehide', abandon);
    callback?.();
  };
  const abandon = () => finish();
  timer = setInterval(() => {
    if (popup.closed) { finish(() => onFailure?.('The calculator window was closed before it finished opening. Please try again.')); return; }
    try {
      if (popup.location.pathname === LAUNCH_PAGE && popup.document.documentElement.dataset.workspaceReady === 'true') { finish(onReady); return; }
    } catch { /* The new tab is still loading. */ }
    if (Date.now() - started > 30000) finish(() => onFailure?.('The calculator did not finish opening. This page has not been redirected; please try again.'));
  }, 100);
  window.addEventListener('pagehide', abandon);
}
