// Code projects live only in this browser (IndexedDB). Nothing is uploaded to the server.
import { openDB } from 'idb';

export const STORAGE_CAP = 2.5 * 1024 ** 3; // 2.5 GB
const HISTORY_LIMIT = 150;
let connection;

function db() {
  if (!connection) connection = openDB('code-studio', 1, {
    upgrade(database) {
      database.createObjectStore('projects', { keyPath: 'id' });
      database.createObjectStore('files', { keyPath: ['projectId', 'path'] }).createIndex('project', 'projectId');
      database.createObjectStore('history', { keyPath: 'seq', autoIncrement: true }).createIndex('project', 'projectId');
    },
    blocking() { connection?.then(d => d.close()); connection = null; },
    terminated() { connection = null; },
  }).catch(error => { connection = null; throw error; });
  return connection;
}

export class StorageLimitError extends Error {
  constructor(message) { super(message); this.name = 'StorageLimitError'; }
}

export async function storageInfo() {
  let usage = 0, quota = 0, persisted = false;
  try { ({ usage = 0, quota = 0 } = await navigator.storage.estimate()); } catch { /* Older browsers. */ }
  try { persisted = await navigator.storage.persisted(); } catch { /* Not supported. */ }
  return { usage, quota, cap: quota ? Math.min(STORAGE_CAP, quota) : STORAGE_CAP, persisted };
}

export async function requestPersistence() {
  try { return await navigator.storage.persist(); } catch { return false; }
}

async function ensureRoom(bytes) {
  const { usage, cap, quota } = await storageInfo();
  if (usage + bytes > cap) {
    throw new StorageLimitError(quota && quota < STORAGE_CAP
      ? `This browser only allows ${formatBytes(quota)} for this site, and it is almost full. Delete old projects or files.`
      : 'The 2.5 GB project storage limit is reached. Delete old projects, files or history to free space.');
  }
}

export const formatBytes = bytes => {
  if (!Number.isFinite(bytes)) return '—';
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB'];
  let value = bytes / 1024, unit = 0;
  while (value >= 1024 && unit < units.length - 1) { value /= 1024; unit += 1; }
  return `${value.toFixed(value >= 100 ? 0 : value >= 10 ? 1 : 2)} ${units[unit]}`;
};

const recordSize = record => (record ? (record.blob ? record.blob.size : new Blob([record.text || '']).size) : 0);

// ---- projects
export async function listProjects() {
  const projects = await (await db()).getAll('projects');
  return projects.sort((a, b) => b.updated_at.localeCompare(a.updated_at));
}
export async function getProject(id) { return (await db()).get('projects', id); }
export async function saveProject(project) {
  const value = { ...project, updated_at: new Date().toISOString() };
  await ensureRoom(new Blob([JSON.stringify(value.messages || [])]).size / 4);
  await (await db()).put('projects', value);
  return value;
}
export async function createProject(name = 'Untitled site') {
  const now = new Date().toISOString();
  const project = { id: crypto.randomUUID(), name, messages: [], created_at: now, updated_at: now, entry: 'index.html' };
  await (await db()).put('projects', project);
  return project;
}
export async function deleteProject(id) {
  const database = await db();
  const tx = database.transaction(['projects', 'files', 'history'], 'readwrite');
  await tx.objectStore('projects').delete(id);
  for (const name of ['files', 'history']) {
    let cursor = await tx.objectStore(name).index('project').openCursor(IDBKeyRange.only(id));
    while (cursor) { await cursor.delete(); cursor = await cursor.continue(); }
  }
  await tx.done;
}

// ---- files: { projectId, path, type, text? | blob?, size, updated_at }
export async function listFiles(projectId) {
  const files = await (await db()).getAllFromIndex('files', 'project', projectId);
  return files.sort((a, b) => a.path.localeCompare(b.path));
}
export async function projectSize(projectId) {
  const database = await db();
  const files = await database.getAllFromIndex('files', 'project', projectId);
  const history = await database.getAllFromIndex('history', 'project', projectId);
  return files.reduce((n, f) => n + recordSize(f), 0)
    + history.reduce((n, h) => n + h.changes.reduce((m, c) => m + recordSize(c.before) + recordSize(c.after), 0), 0);
}

// changes: [{ path, text } | { path, blob, type } | { path, delete: true }]
// options.history === false skips the undo entry (used for very large imports so files are not stored twice).
export async function applyChanges(projectId, changes, label, options = {}) {
  if (!changes.length) return null;
  const keep = options.history !== false;
  await ensureRoom(changes.reduce((n, c) => n + (c.blob ? c.blob.size : new Blob([c.text || '']).size) * (keep ? 2 : 1), 0));
  const database = await db();
  const tx = database.transaction(['files', 'history'], 'readwrite');
  const files = tx.objectStore('files'), now = new Date().toISOString();
  const entry = { projectId, label: label || 'Change', created_at: now, changes: [] };
  for (const change of changes) {
    const before = (await files.get([projectId, change.path])) || null;
    if (change.delete) {
      if (!before) continue;
      await files.delete([projectId, change.path]);
      entry.changes.push({ path: change.path, before, after: null });
      continue;
    }
    const after = change.blob
      ? { projectId, path: change.path, type: change.type || change.blob.type || 'application/octet-stream', blob: change.blob, size: change.blob.size, updated_at: now }
      : { projectId, path: change.path, type: change.type || mimeFor(change.path), text: change.text ?? '', size: new Blob([change.text ?? '']).size, updated_at: now };
    if (before && !before.blob && !after.blob && before.text === after.text) continue;
    await files.put(after);
    entry.changes.push({ path: change.path, before, after });
  }
  let seq = null;
  if (entry.changes.length && keep) {
    seq = await tx.objectStore('history').add(entry);
    const keys = await tx.objectStore('history').index('project').getAllKeys(IDBKeyRange.only(projectId));
    for (const old of keys.slice(0, Math.max(0, keys.length - HISTORY_LIMIT))) await tx.objectStore('history').delete(old);
  }
  await tx.done;
  return seq;
}

export async function listHistory(projectId) {
  const items = await (await db()).getAllFromIndex('history', 'project', projectId);
  return items.map(({ seq, label, created_at, changes }) => ({ seq, label, created_at, paths: changes.map(c => c.path) })).sort((a, b) => b.seq - a.seq);
}

// Undo every change newer than `seq` (or only the latest one when seq is omitted).
export async function undoTo(projectId, seq) {
  const database = await db();
  const tx = database.transaction(['files', 'history'], 'readwrite');
  const history = tx.objectStore('history'), files = tx.objectStore('files');
  const entries = (await history.index('project').getAll(IDBKeyRange.only(projectId))).sort((a, b) => b.seq - a.seq);
  const targets = seq === undefined ? entries.slice(0, 1) : entries.filter(e => e.seq > seq);
  for (const entry of targets) {
    for (const change of [...entry.changes].reverse()) {
      if (change.before) await files.put(change.before); else await files.delete([projectId, change.path]);
    }
    await history.delete(entry.seq);
  }
  await tx.done;
  return targets.length;
}

export async function clearHistory(projectId) {
  const tx = (await db()).transaction('history', 'readwrite');
  let cursor = await tx.store.index('project').openCursor(IDBKeyRange.only(projectId));
  while (cursor) { await cursor.delete(); cursor = await cursor.continue(); }
  await tx.done;
}

// ---- file types
const TYPES = {
  html: 'text/html', htm: 'text/html', css: 'text/css', js: 'text/javascript', mjs: 'text/javascript', cjs: 'text/javascript',
  jsx: 'text/javascript', ts: 'text/plain', tsx: 'text/plain', json: 'application/json', md: 'text/markdown', txt: 'text/plain',
  csv: 'text/csv', xml: 'application/xml', svg: 'image/svg+xml', webmanifest: 'application/manifest+json', glsl: 'text/plain',
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', ico: 'image/x-icon',
  bmp: 'image/bmp', mp4: 'video/mp4', webm: 'video/webm', ogg: 'audio/ogg', mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4',
  woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf', otf: 'font/otf', pdf: 'application/pdf', wasm: 'application/wasm',
  glb: 'model/gltf-binary', gltf: 'model/gltf+json',
};
export const extension = path => { const name = path.split('/').pop(); return name.includes('.') ? name.split('.').pop().toLowerCase() : ''; };
export const mimeFor = path => TYPES[extension(path)] || 'application/octet-stream';
export const isTextPath = path => /^(text\/|application\/(json|xml|manifest\+json)|image\/svg|model\/gltf\+json)/.test(mimeFor(path)) || !extension(path);

export function cleanPath(value) {
  const parts = [];
  for (const part of String(value || '').replace(/\\/g, '/').split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') { parts.pop(); continue; }
    parts.push(part.replace(/[^\w.\-@ ()[\]+]/g, '_'));
  }
  return parts.join('/').slice(0, 300);
}
