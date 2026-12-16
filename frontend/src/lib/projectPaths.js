export const ORIGIN = 'https://project.local/';
const EXTERNAL = /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i;

export const dirname = path => (path.includes('/') ? path.slice(0, path.lastIndexOf('/') + 1) : '');

// Resolves a reference inside the project ("../img/a.png", "/src/main.jsx"). Returns null for external URLs.
export function resolvePath(from, ref) {
  if (!ref || EXTERNAL.test(ref.trim())) return null;
  const clean = ref.trim().split(/[?#]/)[0];
  if (!clean) return null;
  const parts = [];
  for (const part of ((clean.startsWith('/') ? '' : dirname(from)) + clean).split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') parts.pop();
    else { try { parts.push(decodeURIComponent(part)); } catch { parts.push(part); } }
  }
  return parts.join('/');
}

// Files in public/ are served from the site root in React (Vite) and Next.js projects.
export function findFile(byPath, path) {
  if (!path) return null;
  if (byPath.has(path)) return path;
  if (byPath.has(`public/${path}`)) return `public/${path}`;
  return null;
}
