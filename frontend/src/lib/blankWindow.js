import { APP_DOCUMENT_PATH, appPath } from './appRoutes';
import { protectWindowClose } from './closeWarning';
import { watchWorkspaceReady } from './launchReady';

export function insideBlankWindow() {
  try {
    return window.self !== window.top && window.top.location.href === 'about:blank'
      && window.top.document.documentElement.dataset.calculatorWindow === 'true';
  } catch { return false; }
}

export function openBlankWindow(path, callbacks) {
  const target = new URL(path, window.location.origin);
  if (target.origin !== window.location.origin) throw new Error('Only app pages can open in this window.');
  let popup;
  try { popup = window.open('about:blank', '_blank'); } catch { return false; }
  if (!popup || popup.closed) return false;
  let stopWaiting;
  try {
    popup.opener = null;
    const doc = popup.document;
    doc.title = document.title;
    doc.documentElement.dataset.calculatorWindow = 'true';
    doc.documentElement.style.cssText = 'height:100%;margin:0;';
    doc.body.style.cssText = 'height:100%;margin:0;overflow:hidden;';
    const favicon = doc.createElement('link');
    favicon.rel = 'icon'; favicon.href = new URL('/favicon.ico', window.location.origin).href;
    doc.head.appendChild(favicon);
    const frame = doc.createElement('iframe');
    frame.title = 'Scientific Calculator';
    frame.dataset.testid = 'about-blank-app-frame';
    frame.dataset.appPath = appPath(target.href);
    frame.style.cssText = 'display:block;width:100%;height:100%;border:0;';
    frame.allow = 'autoplay; fullscreen; picture-in-picture; clipboard-write';
    frame.allowFullscreen = true;
    frame.referrerPolicy = 'no-referrer';
    frame.src = new URL(APP_DOCUMENT_PATH, window.location.origin).href;
    if (callbacks) stopWaiting = watchWorkspaceReady(popup, frame, target.origin, callbacks);
    doc.body.replaceChildren(frame);
    // Only the outer window owns the close/reload warning. Inner pages never do.
    protectWindowClose(popup);
    try { popup.focus(); } catch { /* Focus restrictions must not close an opened workspace. */ }
    return true;
  } catch {
    stopWaiting?.();
    // Never close a partially loaded app: that could itself trigger a leave dialog.
    try { if (!popup.document.querySelector('[data-testid="about-blank-app-frame"]')) popup.close(); } catch { /* The browser may have changed access to this window. */ }
    return false;
  }
}