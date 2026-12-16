// Brings GitHub repositories into a Code project. Files go straight into this browser's storage.
import { readZip } from './zip';
import { API } from './api';
import { codeHeaders, lock } from './codeAuth';
import { cleanPath, formatBytes, isTextPath, mimeFor } from './codeStore';

const TOKEN = 'code-studio-github-token';
export const getGitHubToken = () => { try { return localStorage.getItem(TOKEN) || ''; } catch { return ''; } };
export const setGitHubToken = value => { try { if (value) localStorage.setItem(TOKEN, value); else localStorage.removeItem(TOKEN); } catch { /* Storage blocked. */ } };

export const MAX_IMPORT_BYTES = 250 * 1024 * 1024;
export const MAX_IMPORT_FILES = 6000;
const MAX_FILE_BYTES = 60 * 1024 * 1024;
const IGNORED = /(^|\/)(\.git|node_modules|\.github|\.vscode|\.idea|__MACOSX|\.next|\.cache|\.parcel-cache|coverage|\.turbo|\.vercel|\.netlify)(\/|$)|(^|\/)(\.DS_Store|Thumbs\.db|package-lock\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb)$/;

// Accepts "owner/repo", "owner/repo@ref/path", github.com URLs (/tree/ref/path, /blob/ref/path) and .git URLs.
export function parseGitHubUrl(input) {
  let value = String(input || '').trim().replace(/^git\+/, '').replace(/^git@github\.com:/, 'https://github.com/');
  if (!value) return null;
  let ref = '', path = '';
  const url = value.match(/^(?:https?:\/\/)?(?:www\.)?github\.com\/([^/\s]+)\/([^/\s#?]+)(?:\/(tree|blob)\/([^/\s?#]+)(?:\/([^\s?#]*))?)?/i);
  let owner, repo;
  if (url) {
    [, owner, repo] = url; ref = url[4] || ''; path = url[5] || '';
    if (url[3] === 'blob' && path.includes('/')) path = path.slice(0, path.lastIndexOf('/'));
    else if (url[3] === 'blob') path = '';
  } else {
    const short = value.match(/^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:@([^/\s]+))?(?:\/(.*))?$/);
    if (!short || /\./.test(short[1]) && !/^[A-Za-z0-9_-]/.test(short[1])) return null;
    [, owner, repo] = short; ref = short[3] || ''; path = short[4] || '';
  }
  repo = repo.replace(/\.git$/i, '');
  if (!/^[A-Za-z0-9_.-]{1,100}$/.test(owner) || !/^[A-Za-z0-9_.-]{1,100}$/.test(repo)) return null;
  try { path = decodeURIComponent(path); } catch { /* keep as is */ }
  return { owner, repo, ref, path: cleanPath(path), label: `${owner}/${repo}${ref ? `@${ref}` : ''}${path ? `/${cleanPath(path)}` : ''}` };
}

export const GITHUB_URLS = /\b(?:https?:\/\/)?(?:www\.)?github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+(?:\/(?:tree|blob)\/[^\s)<>"'`\]]+)?/gi;

const within = (path, prefix) => !prefix || path === prefix || path.startsWith(`${prefix}/`);
const relative = (path, prefix) => (prefix ? path.slice(prefix.length).replace(/^\//, '') : path);

async function viaServer({ owner, repo, ref }, signal, onProgress) {
  const response = await fetch(`${API}/code/github/archive?owner=${encodeURIComponent(owner)}&repo=${encodeURIComponent(repo)}&ref=${encodeURIComponent(ref || 'HEAD')}`, { signal, headers: codeHeaders() });
  if (response.status === 401) { lock(); throw Object.assign(new Error('Your admin session ended. Sign in again.'), { status: 401 }); }
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    const error = new Error(body.detail || `Download failed (HTTP ${response.status}).`);
    error.status = response.status;
    throw error;
  }
  const reader = response.body.getReader(), chunks = [];
  let received = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    chunks.push(value); received += value.length;
    onProgress?.({ phase: 'download', bytes: received });
  }
  onProgress?.({ phase: 'unzip', bytes: received });
  try { return await readZip(new Blob(chunks)); }
  catch { throw new Error(received >= 150 * 1024 * 1024 ? 'This repository is larger than 150 MB. Import a single folder instead (paste a link to the folder).' : 'GitHub sent an archive that could not be opened.'); }
}

async function gh(url, token, signal, accept = 'application/vnd.github+json') {
  const response = await fetch(url, { signal, headers: { Accept: accept, ...(token ? { Authorization: `Bearer ${token}` } : {}) } });
  if (response.status === 403 || response.status === 429) throw new Error('GitHub rate limit reached. Add a GitHub token in the import window, or try again later.');
  if (response.status === 404) throw new Error('Repository, branch or folder not found (private repositories need a token with access).');
  if (!response.ok) throw new Error(`GitHub answered with HTTP ${response.status}.`);
  return response;
}

// Uses GitHub's API from the browser: needed for private repositories.
async function viaApi({ owner, repo, ref, path }, token, signal, onProgress) {
  const info = await (await gh(`https://api.github.com/repos/${owner}/${repo}`, token, signal)).json();
  const branch = ref || info.default_branch;
  const tree = await (await gh(`https://api.github.com/repos/${owner}/${repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`, token, signal)).json();
  const blobs = (tree.tree || []).filter(item => item.type === 'blob' && within(item.path, path) && !IGNORED.test(item.path) && item.size <= MAX_FILE_BYTES).slice(0, MAX_IMPORT_FILES);
  const result = [];
  let index = 0, bytes = 0;
  const worker = async () => {
    while (index < blobs.length) {
      const item = blobs[index++];
      const url = token
        ? `https://api.github.com/repos/${owner}/${repo}/contents/${item.path.split('/').map(encodeURIComponent).join('/')}?ref=${encodeURIComponent(branch)}`
        : `https://raw.githubusercontent.com/${owner}/${repo}/${encodeURIComponent(branch)}/${item.path.split('/').map(encodeURIComponent).join('/')}`;
      const data = new Uint8Array(await (await gh(url, token, signal, 'application/vnd.github.raw')).arrayBuffer());
      bytes += data.length;
      result.push({ path: item.path, data });
      onProgress?.({ phase: 'download', bytes, files: result.length, total: blobs.length });
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  return { entries: result, branch, license: info.license?.spdx_id || info.license?.name || '', description: info.description || '', truncated: !!tree.truncated };
}

// Returns { files: [{ path, text } | { path, blob, type }], meta } relative to the requested folder.
export async function fetchRepository(target, { token = getGitHubToken(), signal, onProgress } = {}) {
  let entries, meta = { branch: target.ref || 'default branch', license: '', description: '', truncated: false };
  if (token) {
    const result = await viaApi(target, token, signal, onProgress);
    entries = result.entries.map(e => ({ ...e })); meta = { ...meta, ...result };
  } else {
    try { entries = await viaServer(target, signal, onProgress); }
    catch (failure) {
      // Only fall back when the server could not reach GitHub; a 404 or size error is GitHub's real answer.
      if (failure.name === 'AbortError' || (failure.status && failure.status < 500)) throw failure;
      const result = await viaApi(target, '', signal, onProgress); // Fallback when the server cannot reach GitHub.
      entries = result.entries; meta = { ...meta, ...result };
    }
  }
  const files = [];
  let bytes = 0, skipped = 0;
  const decoder = new TextDecoder();
  for (const entry of entries) {
    if (!within(entry.path, target.path) || IGNORED.test(entry.path)) continue;
    const path = cleanPath(relative(entry.path, target.path));
    if (!path) continue;
    if (entry.data.length > MAX_FILE_BYTES || files.length >= MAX_IMPORT_FILES || bytes + entry.data.length > MAX_IMPORT_BYTES) { skipped++; continue; }
    bytes += entry.data.length;
    files.push(isTextPath(path) ? { path, text: decoder.decode(entry.data) } : { path, blob: new Blob([entry.data], { type: mimeFor(path) }), type: mimeFor(path) });
  }
  if (!files.length) throw new Error(target.path ? `The folder "${target.path}" is empty or was not found in ${target.owner}/${target.repo}.` : 'The repository has no files that can be imported.');
  if (!meta.license) {
    const licence = files.find(f => /^(LICEN[CS]E|COPYING)(\.\w+)?$/i.test(f.path) && f.text);
    if (licence) meta.license = (licence.text.match(/\b(MIT|Apache License|GNU (?:Affero |Lesser )?General Public License|BSD|Mozilla Public License|ISC|Unlicense|Creative Commons[^\n]*)/i) || [])[0] || 'see LICENSE file';
  }
  return { files, meta: { ...meta, bytes, skipped, count: files.length } };
}

// A compact description of a repository for the AI: tree, README and key files.
export function repositorySummary(target, { files, meta }, { budget = 40000, includeCode = true, importedTo = null } = {}) {
  const header = [`Repository: ${target.owner}/${target.repo}${target.path ? ` (folder ${target.path})` : ''}, ${meta.branch}`,
    meta.description && `Description: ${meta.description}`, `License: ${meta.license || 'none found (ask before reusing)'}`,
    `${meta.count} files, ${formatBytes(meta.bytes)}${meta.skipped ? `, ${meta.skipped} skipped (too large)` : ''}`,
    importedTo !== null ? `IMPORTED into the project at: ${importedTo || '(project root)'} — reference these files with that prefix.` : 'Not imported yet. To copy it into the project write: IMPORT: ' + target.label + ' -> folder/'].filter(Boolean).join('\n');
  const sorted = [...files].sort((a, b) => a.path.localeCompare(b.path));
  const tree = sorted.slice(0, 700).map(f => `${f.path} (${formatBytes(f.text !== undefined ? f.text.length : f.blob.size)})`).join('\n') + (sorted.length > 700 ? `\n… and ${sorted.length - 700} more files` : '');
  let text = `${header}\n\nFiles:\n${tree}`;
  const readme = files.find(f => /^readme(\.\w+)?$/i.test(f.path) && f.text);
  if (readme) text += `\n\nREADME:\n${readme.text.slice(0, 8000)}`;
  if (includeCode) {
    const rank = p => (p === 'package.json' ? 0 : /^index\.html?$/.test(p) ? 1 : /(^|\/)(main|index|game|app)\.(m?js|jsx|ts|tsx)$/i.test(p) ? 2 : /\.(m?js|ts|jsx|tsx|html|css|json)$/i.test(p) ? 3 : 9);
    for (const file of files.filter(f => f.text !== undefined && rank(f.path) < 9 && f.text.length < 60000).sort((a, b) => rank(a.path) - rank(b.path) || a.text.length - b.text.length)) {
      const block = `\n\n--- ${file.path} ---\n${file.text}`;
      if (text.length + block.length > budget) continue;
      text += block;
    }
  }
  return text.slice(0, budget + 2000);
}

export const SUGGESTED_REPOS = [
  { repo: 'gabrielecirulli/2048', note: '2048 puzzle game · plain HTML/JS' },
  { repo: 'hextris/hextris', note: 'Hexagon arcade game · plain HTML/JS' },
  { repo: 'ellisonleao/clumsy-bird', note: 'Flappy-style game · melonJS' },
  { repo: 'doublespeakgames/adarkroom', note: 'Text adventure · plain HTML/JS' },
];
