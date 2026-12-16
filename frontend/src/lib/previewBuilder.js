// Turns a multi-file project into one self-contained document for a sandboxed iframe.
import { mimeFor, isTextPath } from './codeStore';
import { ORIGIN, resolvePath } from './projectPaths';
import { buildModules, isCodeProject, TAILWIND_BROWSER } from './frameworkBuilder';

const dataCache = new Map(); // key -> data URL
export { resolvePath };

const blobToDataUrl = blob => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result); reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});

export async function prepareAssets(files) {
  const urls = new Map();
  await Promise.all(files.map(async file => {
    const key = `${file.projectId}:${file.path}:${file.updated_at}:${file.size}`;
    if (!dataCache.has(key)) {
      dataCache.set(key, file.blob ? await blobToDataUrl(file.blob)
        : `data:${mimeFor(file.path)};charset=utf-8,${encodeURIComponent(file.text || '')}`);
    }
    urls.set(file.path, dataCache.get(key));
  }));
  if (dataCache.size > 600) for (const key of [...dataCache.keys()].slice(0, dataCache.size - 600)) dataCache.delete(key);
  return urls;
}

function rewriteCss(css, from, urls, missing) {
  return css
    .replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, (match, quote, ref) => {
      let path = resolvePath(from, ref);
      if (!path) return match;
      if (!urls.has(path) && urls.has(`public/${path}`)) path = `public/${path}`;
      if (urls.has(path)) return `url("${urls.get(path)}")`;
      missing.add(path); return match;
    })
    .replace(/@import\s+(?:url\()?\s*['"]([^'"]+)['"]\s*\)?\s*;/g, (match, ref) => {
      const path = resolvePath(from, ref);
      return path && urls.has(path) ? `@import url("${urls.get(path)}");` : match;
    });
}

const SPECIFIER = /(\bimport\s*(?:[\w*${}\s,]+?\s*from\s*)?|\bexport\s*[\w*${}\s,]*?\s*from\s*|\bimport\s*\(\s*)(['"])([^'"\n]+)\2/g;
export function rewriteImports(code, from) {
  return code.replace(SPECIFIER, (match, head, quote, spec) => {
    if (!/^(\.{1,2}\/|\/)/.test(spec)) return match;
    const path = resolvePath(from, spec);
    return path ? `${head}${quote}${ORIGIN}${path}${quote}` : match;
  });
}

// JSON that is safe to place inside an inline <script>.
const scriptJson = value => JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
const inlineSafe = code => code.replace(/<\/(script)/gi, '<\\/$1');

const RUNTIME = (page, textFiles, assetUrls) => `(() => {
  const page = ${scriptJson(page)}, texts = ${scriptJson(textFiles)}, assets = ${scriptJson(assetUrls)};
  window.process = window.process || { env: { NODE_ENV: 'development' } };
  const pick = (map, p) => p in map ? p : ('public/' + p) in map ? 'public/' + p : null;
  window.__projectAsset = src => { const p = pick(assets, String(src).split(/[?#]/)[0].replace(/^[/]/, '')); return p ? assets[p] : null; };
  const fixNode = el => {
    if (!el.getAttribute) return;
    for (const name of ['src', 'poster', 'href']) {
      if (name === 'href' && el.tagName !== 'LINK') continue;
      const v = el.getAttribute(name);
      if (v && v.startsWith('/') && !v.startsWith('//')) { const u = window.__projectAsset(v); if (u) el.setAttribute(name, u); }
    }
  };
  new MutationObserver(list => { for (const m of list) { if (m.type === 'attributes') fixNode(m.target); else m.addedNodes.forEach(n => { if (n.nodeType === 1) { fixNode(n); n.querySelectorAll('[src],[poster],link[href]').forEach(fixNode); } }); } })
    .observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['src', 'poster', 'href'] });
  const post = (type, data) => { try { parent.postMessage({ source: 'code-preview', type, ...data }, '*'); } catch (e) {} };
  const resolve = ref => { try { const u = new URL(ref, '${ORIGIN}' + page); return u.origin + '/' === '${ORIGIN}' ? decodeURIComponent(u.pathname.slice(1)) : null; } catch (e) { return null; } };
  addEventListener('error', e => post('error', { message: e.message || 'Script error', where: (e.filename || '').startsWith('data:') ? '' : (e.filename || '') + (e.lineno ? ':' + e.lineno : '') }));
  addEventListener('error', e => {
    const el = e.target;
    if (el && el.tagName === 'LINK' && /stylesheet/i.test(el.rel || '')) post('error', { message: 'Stylesheet failed to load (check the font family name and weights): ' + el.href });
  }, true);
  addEventListener('unhandledrejection', e => post('error', { message: 'Unhandled promise rejection: ' + (e.reason && e.reason.message || e.reason) }));
  const consoleError = console.error.bind(console);
  console.error = (...args) => { post('error', { message: args.map(a => a && a.stack ? a.message : typeof a === 'object' ? (() => { try { return JSON.stringify(a); } catch (x) { return String(a); } })() : String(a)).join(' ').slice(0, 800) }); consoleError(...args); };
  const nativeFetch = window.fetch.bind(window);
  window.fetch = (input, init) => {
    const ref = typeof input === 'string' ? input : input && input.url;
    const path = ref && !/^[a-z]+:/i.test(ref) ? resolve(ref) : (ref && ref.startsWith('${ORIGIN}') ? resolve(ref) : null);
    if (path !== null && path !== undefined) {
      const text = pick(texts, path), asset = pick(assets, path);
      if (text) return Promise.resolve(new Response(texts[text].body, { status: 200, headers: { 'Content-Type': texts[text].type } }));
      if (asset) return nativeFetch(assets[asset], init);
      return Promise.resolve(new Response('Not found in project: ' + path, { status: 404 }));
    }
    return nativeFetch(input, init);
  };
  window.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('a[href]');
    if (!a || e.defaultPrevented) return;
    const href = a.getAttribute('href') || '';
    if (href.startsWith('#') || href.startsWith('javascript:')) return;
    e.preventDefault();
    if (/^[a-z]+:/i.test(href) || href.startsWith('//')) { if (href.startsWith('//') || /^https?:/i.test(href)) window.open(href, '_blank', 'noopener'); return; }
    let path = resolve(href) || '';
    if (!path || path.endsWith('/')) path += 'index.html';
    else if (!/\\.[a-z0-9]+$/i.test(path)) path += '.html';
    post('navigate', { path, hash: href.includes('#') ? href.slice(href.indexOf('#')) : '' });
  });
  window.addEventListener('submit', e => { if (!e.defaultPrevented) { e.preventDefault(); post('notice', { message: 'Form submitted. The preview does not send forms anywhere.' }); } });
  if (location.hash) setTimeout(() => { const t = document.getElementById(location.hash.slice(1)); if (t) t.scrollIntoView(); }, 50);
})();`;

// files: project file records; page: the html path to render.
// options.framework: 'static' | 'react' | 'next'; options.route: first route for Next.js previews.
export async function buildPreview(files, page, options = {}) {
  const framework = options.framework || 'static';
  const byPath = new Map(files.map(f => [f.path, f]));
  const missing = new Set();
  const urls = await prepareAssets(files);
  const code = isCodeProject(framework);
  let source = null, tailwind = false, routes = [];
  const imports = {};
  if (code) {
    const result = await buildModules(files, framework, { urls, rewriteCss: (css, from) => rewriteCss(css, from, urls, missing), initialRoute: options.route || '/' });
    Object.assign(imports, result.imports);
    result.missing.forEach(m => missing.add(m));
    tailwind = result.tailwind; routes = result.routes;
    source = result.hostHtml ?? (byPath.get('index.html')?.text || null);
    page = result.hostHtml ? '__host.html' : 'index.html';
    if (source === null) return { html: emptyPage('Add an index.html or src/main.jsx entry file.'), missing: [...missing], routes };
  } else {
    const entry = byPath.get(page);
    if (!entry || entry.blob) return { html: emptyPage(files.length ? `"${page}" was not found in this project.` : ''), missing: [], routes };
    source = entry.text || '';
  }

  // Text files for fetch(), assets for public paths, plain ES modules for the import map.
  const textFiles = {}, assetUrls = {};
  let textBudget = 8_000_000;
  for (const file of files) {
    const isCode = /\.(m?js|jsx|tsx?|css)$/i.test(file.path);
    if (!file.blob && isTextPath(file.path) && file.size < textBudget && !(code && isCode)) { textFiles[file.path] = { body: file.text, type: mimeFor(file.path) }; textBudget -= file.size; }
    else if ((file.blob || !isTextPath(file.path) || /\.svg$/i.test(file.path)) && file.size < 25_000_000) assetUrls[file.path] = urls.get(file.path);
    if (!code && /\.(m?js)$/i.test(file.path) && !file.blob) {
      imports[ORIGIN + file.path] = `data:text/javascript;charset=utf-8,${encodeURIComponent(rewriteImports(file.text || '', file.path))}`;
    }
  }

  const doc = new DOMParser().parseFromString(source, 'text/html');
  const local = ref => {
    let path = resolvePath(page, ref);
    if (path && !byPath.has(path) && byPath.has(`public/${path}`)) path = `public/${path}`;
    if (path && !byPath.has(path) && !imports[ORIGIN + path]) missing.add(path);
    return path && byPath.has(path) ? path : null;
  };

  doc.querySelectorAll('link[href]').forEach(link => {
    const path = local(link.getAttribute('href'));
    if (!path) return;
    const rel = (link.getAttribute('rel') || '').toLowerCase();
    if (rel.includes('stylesheet')) {
      const style = doc.createElement('style');
      style.setAttribute('data-file', path);
      if (link.media) style.media = link.media;
      style.textContent = rewriteCss(byPath.get(path).text || '', path, urls, missing);
      link.replaceWith(style);
    } else if (rel.includes('modulepreload') || rel.includes('preload') || rel.includes('manifest')) link.remove();
    else link.setAttribute('href', urls.get(path));
  });
  doc.querySelectorAll('style').forEach(style => { if (!style.hasAttribute('data-file')) style.textContent = rewriteCss(style.textContent, page, urls, missing); });
  doc.querySelectorAll('[style]').forEach(el => el.setAttribute('style', rewriteCss(el.getAttribute('style'), page, urls, missing)));

  doc.querySelectorAll('script').forEach(script => {
    const module = (script.getAttribute('type') || '').toLowerCase() === 'module';
    const src = script.getAttribute('src');
    if (src) {
      const path = local(src);
      if (!path) return;
      if (module) { script.setAttribute('src', imports[ORIGIN + path] || urls.get(path)); return; }
      script.removeAttribute('src');
      script.setAttribute('data-file', path);
      script.textContent = inlineSafe(byPath.get(path).text || '') + `\n//# sourceURL=${path}`;
    } else if (module) script.textContent = rewriteImports(script.textContent, page);
  });

  const ATTRS = ['src', 'poster', 'data-src', 'data-background'];
  doc.querySelectorAll('img,source,video,audio,track,iframe,embed,object,input,image,use').forEach(el => {
    for (const name of ATTRS) {
      const value = el.getAttribute(name);
      const path = value && local(value);
      if (path) el.setAttribute(name, el.tagName === 'IFRAME' ? 'about:blank' : urls.get(path));
    }
    for (const name of ['href', 'xlink:href']) {
      const value = el.tagName.toLowerCase() !== 'a' && el.getAttribute(name);
      const path = value && local(value.split('#')[0]);
      if (path) el.setAttribute(name, urls.get(path) + (value.includes('#') ? value.slice(value.indexOf('#')) : ''));
    }
    const srcset = el.getAttribute('srcset');
    if (srcset) el.setAttribute('srcset', srcset.split(',').map(part => {
      const [ref, size] = part.trim().split(/\s+/);
      const path = local(ref);
      return path ? `${urls.get(path)}${size ? ` ${size}` : ''}` : part.trim();
    }).join(', '));
  });
  doc.querySelectorAll('a[href]').forEach(a => { const path = resolvePath(page, a.getAttribute('href')); if (path) { if (/\.html?$/i.test(path) && !byPath.has(path)) missing.add(path); } });

  const head = doc.head || doc.documentElement.insertBefore(doc.createElement('head'), doc.body);
  const runtime = doc.createElement('script');
  runtime.textContent = RUNTIME(page, textFiles, assetUrls);
  const map = doc.createElement('script');
  map.setAttribute('type', 'importmap');
  // Merge with any import map the page already declares.
  const existing = doc.querySelector('script[type="importmap"]');
  let merged = { imports };
  if (existing) { try { const own = JSON.parse(existing.textContent); merged = { ...own, imports: { ...(own.imports || {}), ...imports } }; } catch { /* Invalid map. */ } existing.remove(); }
  map.textContent = scriptJson(merged);
  head.prepend(map);
  if (tailwind && !doc.querySelector('script[src*="tailwind"]')) {
    const tw = doc.createElement('script'); tw.src = TAILWIND_BROWSER;
    map.after(tw);
  }
  head.prepend(runtime);
  if (!doc.querySelector('meta[name="viewport"]')) {
    const viewport = doc.createElement('meta'); viewport.name = 'viewport'; viewport.content = 'width=device-width, initial-scale=1';
    head.prepend(viewport);
  }
  return { html: `<!DOCTYPE html>\n${doc.documentElement.outerHTML}`, missing: [...missing], routes };
}

export function emptyPage(message) {
  return `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>
body{margin:0;height:100vh;display:grid;place-items:center;font:14px/1.6 system-ui,sans-serif;color:#7a817a;background:#fafbfa;text-align:center}
.b{max-width:340px;padding:24px}.i{width:54px;height:54px;margin:0 auto 14px;border-radius:14px;background:#e9efe9;display:grid;place-items:center;font-size:24px}
h1{font-size:17px;color:#3c463c;margin:0 0 6px;font-weight:600}</style></head><body><div class="b"><div class="i">◱</div>
<h1>${message ? 'Nothing to show' : 'Your site will appear here'}</h1><div>${message || 'Describe the website you want in the chat, paste a link, or attach a screenshot.'}</div></div></body></html>`;
}

// A standalone tab that keeps the site sandboxed away from this app's storage.
export function standaloneDocument(html, title = 'Preview') {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title.replace(/</g, '&lt;')}</title>
<style>html,body,iframe{margin:0;width:100%;height:100%;border:0;display:block}</style></head><body>
<iframe sandbox="allow-scripts allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox allow-downloads" srcdoc="${html.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"></iframe></body></html>`;
}
