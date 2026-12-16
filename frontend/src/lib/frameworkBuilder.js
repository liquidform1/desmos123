// Compiles React (Vite/CRA) and Next.js projects into browser modules for the live preview.
import { isTextPath, mimeFor } from './codeStore';
import { ORIGIN, findFile, resolvePath } from './projectPaths';
import { NEXT_SPECIFIERS, nextModules, nextRoutes } from './nextRuntime';

export const CDN = 'https://esm.sh/';
export const TAILWIND_BROWSER = 'https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4';
const TRANSPILERS = ['https://esm.sh/sucrase@3.35.0?bundle', 'https://cdn.jsdelivr.net/npm/sucrase@3.35.0/+esm'];
const CODE = /\.(tsx|ts|jsx|js|mjs|cjs)$/i;
const CONFIG = /^(next|vite|tailwind|postcss|eslint|prettier|babel|jest|vitest|playwright)\.config\.|^(\.eslintrc|middleware|instrumentation)\./;
const EXTENSIONS = ['', '.tsx', '.ts', '.jsx', '.js', '.mjs', '.json', '.css', '/index.tsx', '/index.ts', '/index.jsx', '/index.js'];
const NODE_BUILTINS = new Set(['fs', 'path', 'os', 'crypto', 'child_process', 'http', 'https', 'net', 'tls', 'zlib', 'stream', 'util', 'events', 'url', 'buffer', 'worker_threads', 'cluster', 'dns', 'readline', 'process', 'fs/promises', 'node:fs', 'node:path']);

let transpiler = null;
export function loadTranspiler() {
  if (!transpiler) {
    transpiler = (async () => {
      let failure;
      for (const url of TRANSPILERS) {
        try {
          const mod = await import(/* webpackIgnore: true */ url);
          const transform = mod.transform || mod.default?.transform;
          if (transform) return transform;
        } catch (error) { failure = error; }
      }
      transpiler = null;
      throw new Error(`The React compiler could not be downloaded from the CDN (esm.sh / jsDelivr). Check your connection or network filter. ${failure?.message || ''}`);
    })();
  }
  return transpiler;
}

const readJson = text => {
  try { return JSON.parse(text); } catch { /* jsconfig/tsconfig may contain comments. */ }
  try { return JSON.parse(text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:"'])\/\/.*$/gm, '$1').replace(/,\s*([}\]])/g, '$1')); } catch { return null; }
};

export function packageInfo(files) {
  const pkg = files.find(f => f.path === 'package.json');
  const json = pkg && !pkg.blob ? readJson(pkg.text || '') : null;
  return { ...(json?.devDependencies || {}), ...(json?.peerDependencies || {}), ...(json?.dependencies || {}) };
}

export function detectFramework(files) {
  const deps = packageInfo(files);
  if (deps.next) return 'next';
  if (files.some(f => /^(src\/)?app\/(.*\/)?(page|layout)\.(tsx|jsx|js|ts)$/.test(f.path)) && files.some(f => /^(src\/)?app\/layout\./.test(f.path))) return 'next';
  if (deps.react || deps['react-dom'] || files.some(f => /\.(jsx|tsx)$/.test(f.path))) return 'react';
  return 'static';
}

export const usesTailwind = (files, deps) => !!(deps.tailwindcss || deps['@tailwindcss/vite'] || deps['@tailwindcss/postcss']
  || files.some(f => !f.blob && /\.css$/.test(f.path) && /@tailwind\b|@import\s+["']tailwindcss/.test(f.text || '')));

const cleanVersion = value => {
  const match = String(value || '').match(/\d+(\.\d+){0,2}(-[\w.]+)?/);
  return match && !/^(file|link|workspace|git|http)/.test(String(value)) ? match[0] : '';
};

function aliasRoot(files) {
  for (const name of ['tsconfig.json', 'jsconfig.json']) {
    const file = files.find(f => f.path === name);
    const target = file && readJson(file.text || '')?.compilerOptions?.paths?.['@/*']?.[0];
    if (target) return target.replace(/^\.\//, '').replace(/\*$/, '');
  }
  return files.some(f => f.path.startsWith('src/')) ? 'src/' : '';
}

const hash = text => { let h = 5381; for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) >>> 0; return h.toString(36); };
const js = value => JSON.stringify(value).replace(/</g, '\\u003c');
const dataModule = code => `data:text/javascript;charset=utf-8,${encodeURIComponent(code)}`;
const errorModule = message => `throw new Error(${js(message)});`;

const SPECIFIER = /(\bimport\s*(?:[\w*${}\s,]+?\s*from\s*)?|\bexport\s*[\w*${}\s,]*?\s*from\s*|\bimport\s*\(\s*)(['"])([^'"\n]+)\2/g;
const compiled = new Map();

export function cssModule(css, path) {
  const suffix = `_${hash(path).slice(0, 5)}`, names = {};
  const scoped = css.replace(/url\([^)]*\)|"[^"]*"|'[^']*'|\.(-?[_a-zA-Z][\w-]*)/g, (match, name) => {
    if (!name) return match;
    names[name] = `${name}${suffix}`;
    return `.${name}${suffix}`;
  });
  return { css: scoped, names };
}

// Builds every module reachable from the entries. Returns import-map entries and metadata.
export async function buildModules(files, framework, { urls, rewriteCss, initialRoute = '/' }) {
  const transform = await loadTranspiler();
  const byPath = new Map(files.map(f => [f.path, f]));
  const deps = packageInfo(files);
  const reactVersion = cleanVersion(deps.react) || '19.1.0';
  const domVersion = cleanVersion(deps['react-dom']) || reactVersion;
  const alias = aliasRoot(files);
  const tailwind = usesTailwind(files, deps);
  const missing = new Set(), imports = {}, queue = [], seen = new Set();
  const fontNames = new Set();

  const enqueue = path => { if (!seen.has(path)) { seen.add(path); queue.push(path); } };
  const resolveModule = (from, spec) => {
    let base;
    if (spec.startsWith('@/') || spec.startsWith('~/')) base = alias + spec.slice(2);
    else if (spec.startsWith('/')) base = spec.slice(1);
    else base = resolvePath(from, spec);
    if (base === null || base === undefined) return null;
    base = base.split(/[?#]/)[0];
    for (const ext of EXTENSIONS) if (byPath.has(base + ext)) return base + ext;
    return findFile(byPath, base);
  };
  const bare = spec => {
    if (NEXT_SPECIFIERS[spec]) return `${ORIGIN}__next/${NEXT_SPECIFIERS[spec]}.js`;
    if (spec === 'server-only' || spec === 'client-only') return `${ORIGIN}__next/empty.js`;
    if (NODE_BUILTINS.has(spec) || spec.startsWith('node:')) return `data:text/javascript,${encodeURIComponent(errorModule(`"${spec}" is a Node.js module and cannot run in the browser preview. Move this code to an API route or remove it.`))}`;
    if (spec === 'react-router-dom' || spec === 'react-router') return `${ORIGIN}__shim/${spec}.js`;
    const match = spec.match(/^(@[^/]+\/[^/]+|[^/]+)(\/.*)?$/);
    if (!match) return spec;
    const [, name, sub = ''] = match;
    if (name === 'react' || name === 'react-dom') return spec; // Shared through the import map.
    const version = cleanVersion(deps[name]);
    return `${CDN}${name}${version ? `@${version}` : ''}${sub}?external=react,react-dom`;
  };

  const rewrite = (code, from) => code.replace(SPECIFIER, (all, head, quote, spec) => {
    if (/^https?:\/\//.test(spec) || spec.startsWith('data:')) return all;
    const local = /^(\.{1,2}\/|\/|@\/|~\/)/.test(spec);
    if (local) {
      const target = resolveModule(from, spec);
      if (!target) { missing.add(`${spec} (imported by ${from})`); return all; }
      const raw = /\?raw$/.test(spec);
      enqueue(raw ? `${target}?raw` : target);
      return `${head}${quote}${ORIGIN}${target}${raw ? '?raw' : ''}${quote}`;
    }
    if (spec === 'next/font/google') {
      const names = all.match(/\{([^}]*)\}/);
      if (names) names[1].split(',').map(n => n.trim().split(/\s+as\s+/)[0]).filter(Boolean).forEach(n => fontNames.add(n));
    }
    return `${head}${quote}${bare(spec)}${quote}`;
  });

  const compile = (path, file) => {
    const key = `${path}:${file.updated_at}:${file.size}`;
    if (compiled.has(key)) return compiled.get(key);
    let code = (file.text || '').replace(/import\.meta\.env\b/g, '({ MODE: "development", DEV: true, PROD: false, SSR: false, BASE_URL: "/" })');
    const transforms = /\.tsx$/i.test(path) ? ['typescript', 'jsx'] : /\.ts$/i.test(path) ? ['typescript'] : ['jsx'];
    try {
      code = transform(code, { transforms, jsxRuntime: 'automatic', jsxImportSource: `${ORIGIN}__jsx`, production: true, filePath: path, keepUnusedImports: false }).code;
    } catch (error) {
      code = errorModule(`${path}: ${error.message}`);
    }
    if (compiled.size > 2000) compiled.clear();
    compiled.set(key, code);
    return code;
  };

  const moduleFor = path => {
    if (path.endsWith('?raw')) { const file = byPath.get(path.slice(0, -4)); return `export default ${js(file?.text || '')};`; }
    const file = byPath.get(path);
    if (!file) return errorModule(`Missing file: ${path}`);
    if (/\.css$/i.test(path)) {
      let css = rewriteCss(file.text || '', path);
      let names = null;
      if (/\.module\.css$/i.test(path)) ({ css, names } = cssModule(css, path));
      const tw = tailwind && /@tailwind\b|@import\s+["']tailwindcss|@apply\b|@theme\b/.test(css);
      if (tw) css = css.replace(/@import\s+["']tailwindcss[^;]*;|@tailwind\s+\w+;/g, '');
      return `const s = document.createElement('style'); s.setAttribute('data-file', ${js(path)});${tw ? ` s.type = 'text/tailwindcss';` : ''} s.textContent = ${js(css)}; document.head.appendChild(s);
export default ${names ? js(names) : '{}'};`;
    }
    if (/\.json$/i.test(path)) { try { return `export default ${js(JSON.parse(file.text || 'null'))};`; } catch (e) { return errorModule(`${path} is not valid JSON: ${e.message}`); } }
    if (CODE.test(path) && !file.blob) return rewrite(compile(path, file), path);
    const url = urls.get(path) || `data:${mimeFor(path)},`;
    return framework === 'next' ? `export default ${js({ src: url, width: 0, height: 0 })};` : `export default ${js(url)};`;
  };

  // Entries
  let hostHtml = null, table = null;
  if (framework === 'next') {
    table = nextRoutes(files.map(f => f.path).filter(p => !p.startsWith('node_modules/')));
    table.modules.forEach(url => enqueue(url.slice(ORIGIN.length)));
    hostHtml = '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Next.js preview</title></head><body><div id="__next"></div><script type="module">import "https://project.local/__next/entry.js";</script></body></html>';
  } else {
    const html = byPath.get('index.html') || byPath.get('public/index.html');
    const scripts = html && !html.blob ? [...(html.text || '').matchAll(/<script\b[^>]*type=["']module["'][^>]*src=["']([^"']+)["']/gi)].map(m => resolveModule(html.path, m[1])).filter(Boolean) : [];
    const entry = scripts[0] || ['src/main', 'src/index', 'main', 'index', 'src/App', 'App'].flatMap(b => ['.tsx', '.jsx', '.ts', '.js'].map(e => b + e)).find(p => byPath.has(p));
    scripts.forEach(enqueue);
    if (!scripts.length && entry) {
      enqueue(entry);
      const isApp = /(^|\/)App\.\w+$/.test(entry);
      const boot = isApp
        ? `import { createElement } from 'react'; import { createRoot } from 'react-dom/client'; import App from '${ORIGIN}${entry}'; createRoot(document.getElementById('root')).render(createElement(App));`
        : `import '${ORIGIN}${entry}';`;
      imports[`${ORIGIN}__entry.js`] = dataModule(boot);
      const shell = html && html.path === 'public/index.html' && !html.blob ? html.text.replace(/%PUBLIC_URL%/g, '') : '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>React preview</title></head><body><div id="root"></div></body></html>';
      hostHtml = shell.replace(/<\/body>/i, `<script type="module">import "${ORIGIN}__entry.js";</script></body>`);
      if (!/id=["']root["']/.test(hostHtml)) hostHtml = hostHtml.replace(/<body([^>]*)>/i, '<body$1><div id="root"></div>');
    }
    if (!scripts.length && !entry) missing.add('src/main.jsx (no React entry file found)');
  }

  while (queue.length) {
    const path = queue.shift();
    imports[ORIGIN + path] = dataModule(moduleFor(path));
  }

  // Shared React, the JSX runtime wrapper and shims.
  const react = `${CDN}react@${reactVersion}`, dom = `${CDN}react-dom@${domVersion}`;
  Object.assign(imports, {
    react, 'react/': `${react}/`, 'react/jsx-runtime': `${react}/jsx-runtime`, 'react/jsx-dev-runtime': `${react}/jsx-dev-runtime`,
    'react-dom': `${dom}?external=react`, 'react-dom/client': `${dom}/client?external=react`, 'react-dom/server': `${dom}/server?external=react`, 'react-dom/': `${dom}/`,
    [`${ORIGIN}__jsx/jsx-runtime`]: dataModule(JSX_RUNTIME), [`${ORIGIN}__jsx/jsx-dev-runtime`]: dataModule(JSX_RUNTIME),
  });
  for (const name of ['react-router-dom', 'react-router']) {
    const url = `${CDN}${name}${cleanVersion(deps[name]) ? `@${cleanVersion(deps[name])}` : ''}?external=react,react-dom`;
    imports[`${ORIGIN}__shim/${name}.js`] = dataModule(`export * from '${url}';\nexport { MemoryRouter as BrowserRouter, createMemoryRouter as createBrowserRouter } from '${url}';`);
  }
  if (framework === 'next') {
    for (const [url, code] of Object.entries(nextModules({ table, fontNames: [...fontNames], initialRoute }))) imports[url] = dataModule(code);
  }
  return { imports, hostHtml, tailwind, missing: [...missing], routes: table?.routes.map(r => '/' + r.segments.map(s => (s.type === 'static' ? s.value : `[${s.name}]`)).join('/')) || [] };
}

// Lets layouts render <html>, <head> and <body> inside the preview's root element.
const JSX_RUNTIME = `
import * as R from 'react/jsx-runtime';
import { useLayoutEffect, Fragment } from 'react';
function Html({ children, lang, className, dir }) {
  useLayoutEffect(() => { const el = document.documentElement; if (lang) el.lang = lang; if (dir) el.dir = dir; if (className) el.className = className; }, [lang, className, dir]);
  return R.jsx(Fragment, { children });
}
function Body({ children, className, style }) {
  const css = style ? JSON.stringify(style) : '';
  useLayoutEffect(() => { document.body.className = className || ''; if (style) Object.assign(document.body.style, style); }, [className, css]);
  return R.jsx(Fragment, { children });
}
function Head({ children }) { return R.jsx(Fragment, { children }); }
const swap = { html: Html, body: Body, head: Head };
const t = type => (typeof type === 'string' && swap[type]) || type;
export { Fragment };
export const jsx = (type, props, key) => R.jsx(t(type), props, key);
export const jsxs = (type, props, key) => R.jsxs(t(type), props, key);
export const jsxDEV = (type, props, key) => R.jsx(t(type), props, key);
`;

export const isCodeProject = framework => framework === 'react' || framework === 'next';
export { isTextPath };
