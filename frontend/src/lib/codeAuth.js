// Admin session for the Code page. The server checks the credentials; this only keeps the signed session.
import { api } from './api';

const KEY = 'code-admin-session';
export const CODE_LOCKED_EVENT = 'code-session-locked';

export function getSession() {
  try {
    const value = JSON.parse(sessionStorage.getItem(KEY) || 'null');
    return value && value.expires_at * 1000 > Date.now() ? value : null;
  } catch { return null; }
}
export const codeHeaders = () => { const session = getSession(); return session ? { 'X-Code-Session': session.token } : {}; };

export async function signIn(username, password) {
  const session = await api('/code/login', { method: 'POST', body: JSON.stringify({ username, password }) });
  try { sessionStorage.setItem(KEY, JSON.stringify(session)); } catch { /* Storage blocked: the session lasts until reload. */ }
  return session;
}

export async function checkSession() {
  if (!getSession()) return false;
  try { await api('/code/session', { headers: codeHeaders() }); return true; }
  catch (error) { if (error.status === 401) lock(); return error.status !== 401; }
}

export function lock() {
  try { sessionStorage.removeItem(KEY); } catch { /* Ignore. */ }
  window.dispatchEvent(new Event(CODE_LOCKED_EVENT));
}

// Wraps api() for Code endpoints: sends the session and locks the page if the server rejects it.
export async function codeApi(path, options = {}) {
  try { return await api(path, { ...options, headers: { ...codeHeaders(), ...options.headers } }); }
  catch (error) { if (error.status === 401) lock(); throw error; }
}
