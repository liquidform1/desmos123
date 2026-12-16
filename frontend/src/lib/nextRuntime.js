// Browser stand-ins for Next.js modules, used only by the live preview.
// The project itself stays a normal Next.js app, so deploys build with the real Next.js.

const STATE = `
import * as React from 'react';
const listeners = new Set();
const parse = href => {
  const url = new URL(String(href || '/'), 'https://project.local' + (state.path || '/'));
  return { path: url.pathname.replace(/\\/+$/, '') || '/', search: url.search, hash: url.hash };
};
export const state = { path: '/', search: '', params: {} };
export function setLocation(next, params) {
  state.path = next.path; state.search = next.search || ''; if (params) state.params = params;
  listeners.forEach(fn => fn());
}
export function navigate(href, options = {}) {
  if (typeof href === 'object' && href) {
    const query = href.query ? '?' + new URLSearchParams(href.query).toString() : '';
    href = (href.pathname || state.path) + query + (href.hash ? '#' + href.hash : '');
  }
  const value = String(href);
  if (/^(https?:)?\\/\\//i.test(value) || /^(mailto|tel):/i.test(value)) { window.open(value, '_blank', 'noopener'); return; }
  const next = parse(value);
  setLocation(next);
  try { parent.postMessage({ source: 'code-preview', type: 'route', path: next.path + next.search }, '*'); } catch (e) {}
  if (next.hash) setTimeout(() => { const el = document.getElementById(next.hash.slice(1)); if (el) el.scrollIntoView(); }, 30);
  else if (options.scroll !== false) window.scrollTo(0, 0);
}
export function useLocation() {
  return React.useSyncExternalStore(fn => { listeners.add(fn); return () => listeners.delete(fn); }, () => state.path + '?' + state.search + JSON.stringify(state.params));
}
export class Redirect extends Error { constructor(to) { super('NEXT_REDIRECT ' + to); this.to = to; } }
export class NotFound extends Error { constructor() { super('NEXT_NOT_FOUND'); } }
export const asset = src => {
  if (src && typeof src === 'object') src = src.src || src.default || '';
  src = String(src || '');
  return src.startsWith('/') && !src.startsWith('//') && window.__projectAsset ? (window.__projectAsset(src) || src) : src;
};
`;

const LINK = `
import * as React from 'react';
import { navigate } from 'https://project.local/__next/state.js';
const toHref = href => typeof href === 'object' && href ? (href.pathname || '') + (href.query ? '?' + new URLSearchParams(href.query) : '') + (href.hash ? '#' + href.hash : '') : String(href || '');
const Link = React.forwardRef(function Link({ href, as, replace, scroll, prefetch, shallow, passHref, legacyBehavior, locale, onClick, children, ...rest }, ref) {
  const target = toHref(as || href);
  const handle = event => {
    onClick && onClick(event);
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || rest.target === '_blank') return;
    if (/^(https?:)?\\/\\//i.test(target) || /^(mailto|tel):/i.test(target)) return;
    event.preventDefault();
    navigate(target, { replace, scroll });
  };
  if (legacyBehavior && React.isValidElement(children)) return React.cloneElement(children, { href: target, onClick: handle, ref });
  return React.createElement('a', { ...rest, href: target, onClick: handle, ref }, children);
});
export default Link;
export { Link };
`;

const NAVIGATION = `
import * as React from 'react';
import { state, navigate, useLocation, Redirect, NotFound } from 'https://project.local/__next/state.js';
const router = { push: (h, o) => navigate(h, o), replace: (h, o) => navigate(h, { ...o, replace: true }), back: () => history.back(), forward: () => history.forward(), refresh: () => navigate(state.path + state.search, { scroll: false }), prefetch: () => Promise.resolve() };
export function useRouter() { return router; }
export function usePathname() { useLocation(); return state.path; }
export function useSearchParams() { useLocation(); return new URLSearchParams(state.search); }
export function useParams() { useLocation(); return state.params; }
export function useSelectedLayoutSegment() { useLocation(); return state.path.split('/').filter(Boolean)[0] || null; }
export function useSelectedLayoutSegments() { useLocation(); return state.path.split('/').filter(Boolean); }
export function redirect(to) { throw new Redirect(to); }
export const permanentRedirect = redirect;
export function notFound() { throw new NotFound(); }
export const RedirectType = { push: 'push', replace: 'replace' };
`;

const ROUTER = `
import * as React from 'react';
import { state, navigate, useLocation } from 'https://project.local/__next/state.js';
const events = { on() {}, off() {}, emit() {} };
function make() {
  const query = { ...Object.fromEntries(new URLSearchParams(state.search)), ...state.params };
  return { pathname: state.path, asPath: state.path + state.search, route: state.path, query, isReady: true, isFallback: false, basePath: '', locale: undefined, events,
    push: (h, a, o) => { navigate(h, o); return Promise.resolve(true); }, replace: (h, a, o) => { navigate(h, o); return Promise.resolve(true); },
    back: () => history.back(), reload: () => navigate(state.path + state.search), prefetch: () => Promise.resolve() };
}
export function useRouter() { useLocation(); return make(); }
export function withRouter(Component) { return props => React.createElement(Component, { ...props, router: make() }); }
const Router = new Proxy({}, { get: (t, k) => make()[k] });
export default Router;
`;

const IMAGE = `
import * as React from 'react';
import { asset } from 'https://project.local/__next/state.js';
const Image = React.forwardRef(function Image({ src, alt = '', width, height, fill, sizes, priority, placeholder, blurDataURL, quality, loader, unoptimized, style, onLoadingComplete, ...rest }, ref) {
  const source = src && typeof src === 'object' ? src : null;
  const finalStyle = fill ? { position: 'absolute', inset: 0, width: '100%', height: '100%', ...style } : style;
  return React.createElement('img', { ...rest, ref, alt, src: loader ? loader({ src: asset(src), width, quality }) : asset(src), sizes,
    width: fill ? undefined : width || (source && source.width) || undefined, height: fill ? undefined : height || (source && source.height) || undefined,
    loading: priority ? 'eager' : rest.loading || 'lazy', decoding: 'async', style: finalStyle,
    onLoad: e => { rest.onLoad && rest.onLoad(e); onLoadingComplete && onLoadingComplete(e.currentTarget); } });
});
export default Image;
export function getImageProps(props) { return { props: { ...props, src: asset(props.src) } }; }
`;

const HEAD = `
import * as React from 'react';
export default function Head({ children }) { return React.createElement(React.Fragment, null, children); }
`;

const SCRIPT = `
import * as React from 'react';
export default function Script({ src, strategy, onLoad, onReady, onError, children, dangerouslySetInnerHTML, id, ...rest }) {
  React.useEffect(() => {
    if (id && document.getElementById(id)) return;
    const el = document.createElement('script');
    if (id) el.id = id;
    Object.entries(rest).forEach(([k, v]) => { if (typeof v === 'string') el.setAttribute(k, v); });
    if (src) { el.src = src; el.onload = e => { onLoad && onLoad(e); onReady && onReady(); }; el.onerror = onError; }
    else el.textContent = (dangerouslySetInnerHTML && dangerouslySetInnerHTML.__html) || (typeof children === 'string' ? children : '');
    document.body.appendChild(el);
  }, [src]);
  return null;
}
`;

const DYNAMIC = `
import * as React from 'react';
export default function dynamic(loader, options = {}) {
  const Lazy = React.lazy(() => Promise.resolve(typeof loader === 'function' ? loader() : loader).then(m => ({ default: (m && m.default) || m })));
  const Loading = options.loading;
  return function Dynamic(props) { return React.createElement(React.Suspense, { fallback: Loading ? React.createElement(Loading, { isLoading: true }) : null }, React.createElement(Lazy, props)); };
}
`;

const SERVER = `
export class NextResponse extends Response {
  static json(data, init = {}) { const headers = new Headers(init.headers); headers.set('Content-Type', 'application/json'); return new NextResponse(JSON.stringify(data), { ...init, headers }); }
  static redirect(url, status = 307) { return new NextResponse(null, { status, headers: { Location: String(url) } }); }
  static next() { return new NextResponse(null, { status: 200 }); }
  static rewrite() { return new NextResponse(null, { status: 200 }); }
}
export class NextRequest extends Request { get nextUrl() { return new URL(this.url); } }
export function after(fn) { Promise.resolve().then(fn); }
`;

const HEADERS = `
const jar = { get: () => undefined, getAll: () => [], has: () => false, set() {}, delete() {}, toString: () => '' };
export function cookies() { const value = Object.assign(Promise.resolve(jar), jar); return value; }
export function headers() { const h = new Headers({ 'user-agent': navigator.userAgent }); return Object.assign(Promise.resolve(h), { get: k => h.get(k), has: k => h.has(k), entries: () => h.entries() }); }
export function draftMode() { return { isEnabled: false, enable() {}, disable() {} }; }
`;

const CACHE = `
export function revalidatePath() {} export function revalidateTag() {}
export function unstable_cache(fn) { return fn; } export function unstable_noStore() {} export const cache = fn => fn;
`;

function fontModule(names) {
  const body = names.map(name => `export const ${name} = make(${JSON.stringify(name.replace(/_/g, ' '))});`).join('\n');
  return `
let n = 0;
function make(family) {
  return (options = {}) => {
    const id = '__font_' + (++n);
    const weights = [].concat(options.weight || []).filter(w => w !== 'variable');
    const url = 'https://fonts.googleapis.com/css2?family=' + encodeURIComponent(family).replace(/%20/g, '+') + (weights.length ? ':wght@' + weights.sort().join(';') : ':wght@100..900') + '&display=swap';
    if (!document.querySelector('link[data-font="' + family + '"]')) {
      const link = document.createElement('link'); link.rel = 'stylesheet'; link.href = url; link.dataset.font = family; document.head.appendChild(link);
    }
    const stack = "'" + family + "', " + ((options.fallback || ['system-ui', 'sans-serif']).join(', '));
    const style = document.createElement('style');
    style.textContent = '.' + id + '{font-family:' + stack + '}' + (options.variable ? '.' + id + '_v{' + options.variable + ':' + stack + '}' : '');
    document.head.appendChild(style);
    return { className: id, variable: options.variable ? id + '_v' : '', style: { fontFamily: stack } };
  };
}
${body}
export default make;`;
}

const LOCAL_FONT = `
import { asset } from 'https://project.local/__next/state.js';
let n = 0;
export default function localFont(options = {}) {
  const id = '__local_font_' + (++n), family = 'LocalFont' + n;
  const sources = [].concat(options.src || []).map(s => typeof s === 'string' ? { path: s } : s);
  const style = document.createElement('style');
  style.textContent = sources.map(s => '@font-face{font-family:' + family + ';src:url(' + asset(s.path) + ');font-weight:' + (s.weight || options.weight || 'normal') + ';font-style:' + (s.style || options.style || 'normal') + ';font-display:swap}').join('')
    + '.' + id + '{font-family:' + family + ',system-ui,sans-serif}' + (options.variable ? '.' + id + '_v{' + options.variable + ':' + family + '}' : '');
  document.head.appendChild(style);
  return { className: id, variable: options.variable ? id + '_v' : '', style: { fontFamily: family } };
}
`;

// Entry: renders App Router or Pages Router routes with layouts, loading states and API routes.
function entryModule({ routes, api, notFound, app, globalError }) {
  return `
import * as React from 'react';
import { createRoot } from 'react-dom/client';
import { state, setLocation, navigate, useLocation, Redirect, NotFound } from 'https://project.local/__next/state.js';
const h = React.createElement;
const ROUTES = ${JSON.stringify(routes)}, API = ${JSON.stringify(api)}, NOT_FOUND = ${JSON.stringify(notFound)}, APP = ${JSON.stringify(app)};
const cache = new Map();
const load = url => { if (!cache.has(url)) cache.set(url, import(url)); return cache.get(url); };
const loadAll = urls => { const key = urls.join('|'); if (!cache.has(key)) cache.set(key, Promise.all(urls.map(load))); return cache.get(key); };
function match(list, path) {
  const parts = path.split('/').filter(Boolean).map(decodeURIComponent);
  for (const route of list) {
    const params = {}; let i = 0, ok = true;
    for (const seg of route.segments) {
      if (seg.type === 'static') { if (parts[i] !== seg.value) { ok = false; break; } i++; }
      else if (seg.type === 'dynamic') { if (parts[i] === undefined) { ok = false; break; } params[seg.name] = parts[i++]; }
      else { const rest = parts.slice(i); if (!rest.length && !seg.optional) { ok = false; break; } if (rest.length) params[seg.name] = rest; i = parts.length; }
    }
    if (ok && i === parts.length) return { route, params };
  }
  return null;
}
const isAsync = fn => typeof fn === 'function' && fn.constructor && fn.constructor.name === 'AsyncFunction';
const resolved = new Map();
function Resolve({ component, props, cacheKey }) {
  if (!isAsync(component)) return h(component, props);
  if (!resolved.has(cacheKey)) resolved.set(cacheKey, component(props));
  return React.use(resolved.get(cacheKey));
}
class Boundary extends React.Component {
  constructor(p) { super(p); this.state = { error: null }; }
  static getDerivedStateFromError(error) { return { error }; }
  componentDidUpdate(prev) { if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null }); }
  componentDidCatch(error) {
    if (error instanceof Redirect) { setTimeout(() => navigate(error.to), 0); return; }
    if (!(error instanceof NotFound)) try { parent.postMessage({ source: 'code-preview', type: 'error', message: String(error && error.message || error) }, '*'); } catch (e) {}
  }
  render() {
    const e = this.state.error;
    if (!e) return this.props.children;
    if (e instanceof NotFound) return h(NotFoundPage);
    if (e instanceof Redirect) return null;
    return h('div', { style: { fontFamily: 'system-ui', padding: 24, color: '#9b2c2c', background: '#fff5f5', margin: 16, borderRadius: 8, whiteSpace: 'pre-wrap' } }, 'Error: ' + (e && e.message || e));
  }
}
function NotFoundPage() {
  const mod = NOT_FOUND ? React.use(load(NOT_FOUND)) : null;
  if (mod && mod.default) return h(mod.default);
  return h('div', { style: { fontFamily: 'system-ui', display: 'grid', placeItems: 'center', minHeight: '60vh', color: '#555' } }, h('div', null, h('h1', { style: { fontSize: 24 } }, '404 · This page could not be found'), h('a', { href: '/' }, 'Go home')));
}
function setTitle(mods) {
  let title = null, template = null;
  for (const m of mods) {
    const meta = m && m.metadata;
    if (!meta || !meta.title) continue;
    if (typeof meta.title === 'string') title = template ? template.replace('%s', meta.title) : meta.title;
    else { if (meta.title.absolute) title = meta.title.absolute; else if (meta.title.default) title = meta.title.default; if (meta.title.template) template = meta.title.template; }
  }
  if (title) document.title = title;
}
function AppRoute({ route, params, search }) {
  const urls = [...route.layouts, route.page];
  const mods = React.use(loadAll(urls));
  const layouts = mods.slice(0, -1), page = mods[mods.length - 1];
  React.useEffect(() => setTitle(mods), [mods]);
  const searchParams = Object.fromEntries(new URLSearchParams(search));
  const asyncParams = Object.assign(Promise.resolve(params), params);
  const asyncSearch = Object.assign(Promise.resolve(searchParams), searchParams);
  const key = route.page + JSON.stringify(params) + search;
  let element = h(Resolve, { component: page.default, props: { params: asyncParams, searchParams: asyncSearch }, cacheKey: key });
  if (route.loading) element = h(React.Suspense, { fallback: h(LoadingFrom, { url: route.loading }) }, element);
  for (let i = layouts.length - 1; i >= 0; i--) {
    const Layout = layouts[i] && layouts[i].default;
    if (Layout) element = h(Resolve, { component: Layout, props: { children: element, params: asyncParams }, cacheKey: key + ':layout' + i });
  }
  return element;
}
function LoadingFrom({ url }) { const m = React.use(load(url)); return m.default ? h(m.default) : null; }
function PagesRoute({ route, params, search }) {
  const urls = [route.page].concat(APP ? [APP] : []);
  const [page, app] = React.use(loadAll(urls));
  const key = route.page + JSON.stringify(params) + search;
  if (!resolved.has(key)) {
    const context = { params, query: { ...Object.fromEntries(new URLSearchParams(search)), ...params }, req: {}, res: {}, resolvedUrl: state.path };
    const getProps = page.getStaticProps || page.getServerSideProps;
    resolved.set(key, Promise.resolve(getProps ? getProps(context) : { props: {} }).then(r => (r && r.props) || {}).catch(e => { console.error(e); return {}; }));
  }
  const pageProps = React.use(resolved.get(key));
  const Page = page.default;
  return app && app.default ? h(app.default, { Component: Page, pageProps }) : h(Page, pageProps);
}
function Root() {
  useLocation();
  const found = match(ROUTES, state.path);
  if (found && JSON.stringify(found.params) !== JSON.stringify(state.params)) state.params = found.params;
  const body = !found ? h(NotFoundPage) : h(found.route.kind === 'pages' ? PagesRoute : AppRoute, { route: found.route, params: found.params, search: state.search, key: found.route.page });
  return h(Boundary, { resetKey: state.path + state.search }, h(React.Suspense, { fallback: null }, body));
}
// API routes run in the browser: fetch('/api/...') calls the route handler directly.
const nativeFetch = window.fetch;
window.fetch = async (input, init = {}) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  let path = null;
  try { const u = new URL(url, 'https://project.local/'); if (u.origin === 'https://project.local' || !/^[a-z]+:/i.test(url)) path = u.pathname; } catch (e) {}
  const found = path && match(API, path.replace(/\\/+$/, '') || '/');
  if (!found) return nativeFetch(input, init);
  const mod = await load(found.route.page);
  const method = (init.method || (input && input.method) || 'GET').toUpperCase();
  const handler = mod[method];
  if (!handler) return new Response('Method ' + method + ' not allowed', { status: 405 });
  const request = new Request(new URL(url, 'https://project.local/'), { ...init, method });
  try { return await handler(request, { params: Object.assign(Promise.resolve(found.params), found.params) }); }
  catch (error) { console.error(error); return new Response(JSON.stringify({ error: String(error && error.message || error) }), { status: 500 }); }
};
document.addEventListener('click', event => {
  const a = event.target.closest && event.target.closest('a[href]');
  if (!a || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || a.target === '_blank') return;
  const href = a.getAttribute('href');
  if (!href || href.startsWith('#') || /^[a-z]+:/i.test(href) || href.startsWith('//')) return;
  event.preventDefault();
  navigate(href);
});
window.addEventListener('message', event => { if (event.data && event.data.source === 'code-host' && event.data.type === 'go') navigate(event.data.path || '/'); });
const start = new URL(${JSON.stringify('INITIAL_ROUTE')}, 'https://project.local');
setLocation({ path: start.pathname.replace(/\\/+$/, '') || '/', search: start.search });
const mount = document.getElementById('__next');
createRoot(mount).render(h(Root));
try { parent.postMessage({ source: 'code-preview', type: 'route', path: state.path + state.search }, '*'); } catch (e) {}
`;
}

const CODE = /\.(tsx|ts|jsx|js|mjs)$/;
function segmentsFor(dir) {
  const segments = [];
  for (const part of dir.split('/').filter(Boolean)) {
    if (/^\(.*\)$/.test(part) || part.startsWith('@')) continue;
    let m;
    if ((m = part.match(/^\[\[\.\.\.(.+)\]\]$/))) segments.push({ type: 'catchall', name: m[1], optional: true });
    else if ((m = part.match(/^\[\.\.\.(.+)\]$/))) segments.push({ type: 'catchall', name: m[1], optional: false });
    else if ((m = part.match(/^\[(.+)\]$/))) segments.push({ type: 'dynamic', name: m[1] });
    else segments.push({ type: 'static', value: part });
  }
  return segments;
}
const rank = route => route.segments.map(s => (s.type === 'static' ? '0' : s.type === 'dynamic' ? '1' : '2')).join('') + (route.segments.some(s => s.type === 'catchall') ? 'z' : '');

// Builds the route table from the project's app/ or pages/ folder.
export function nextRoutes(paths) {
  const url = path => `https://project.local/${path}`;
  const has = new Set(paths);
  const appRoot = paths.some(p => /^src\/app\//.test(p)) ? 'src/app/' : 'app/';
  const pagesRoot = paths.some(p => /^src\/pages\//.test(p)) ? 'src/pages/' : 'pages/';
  const pick = (dir, name) => ['tsx', 'jsx', 'ts', 'js'].map(ext => `${dir}${name}.${ext}`).find(p => has.has(p)) || null;
  const routes = [], api = [];
  for (const path of paths) {
    if (!path.startsWith(appRoot) || !CODE.test(path)) continue;
    const rel = path.slice(appRoot.length);
    if (rel.split('/').some(part => part.startsWith('_'))) continue;
    const file = rel.split('/').pop().replace(CODE, ''), dir = rel.slice(0, rel.length - rel.split('/').pop().length);
    if (file !== 'page' && file !== 'route') continue;
    const layouts = [], parts = dir.split('/').filter(Boolean);
    let loading = null;
    for (let i = 0; i <= parts.length; i++) {
      const d = appRoot + parts.slice(0, i).join('/') + (i ? '/' : '');
      const layout = pick(d, 'layout');
      if (layout) layouts.push(url(layout));
      loading = pick(d, 'loading') ? url(pick(d, 'loading')) : loading;
    }
    const route = { kind: 'app', segments: segmentsFor(dir), page: url(path), layouts, loading };
    (file === 'route' ? api : routes).push(route);
  }
  for (const path of paths) {
    if (!path.startsWith(pagesRoot) || !CODE.test(path)) continue;
    const rel = path.slice(pagesRoot.length).replace(CODE, '');
    if (/^(_app|_document|_error|404|500)$/.test(rel) || rel.startsWith('api/')) continue;
    const dir = rel.replace(/(^|\/)index$/, '');
    routes.push({ kind: 'pages', segments: segmentsFor(dir), page: url(path), layouts: [], loading: null });
  }
  routes.sort((a, b) => (rank(a) < rank(b) ? -1 : 1));
  api.sort((a, b) => (rank(a) < rank(b) ? -1 : 1));
  const notFound = pick(appRoot, 'not-found') || pick(pagesRoot, '404');
  const app = pick(pagesRoot, '_app');
  return { routes, api, notFound: notFound ? url(notFound) : null, app: app ? url(app) : null,
    modules: [...routes, ...api].flatMap(r => [r.page, ...r.layouts, r.loading]).concat([notFound && url(notFound), app && url(app)]).filter(Boolean) };
}

export function nextModules({ table, fontNames, initialRoute }) {
  return {
    'https://project.local/__next/state.js': STATE,
    'https://project.local/__next/link.js': LINK,
    'https://project.local/__next/navigation.js': NAVIGATION,
    'https://project.local/__next/router.js': ROUTER,
    'https://project.local/__next/image.js': IMAGE,
    'https://project.local/__next/legacy-image.js': IMAGE,
    'https://project.local/__next/head.js': HEAD,
    'https://project.local/__next/script.js': SCRIPT,
    'https://project.local/__next/dynamic.js': DYNAMIC,
    'https://project.local/__next/server.js': SERVER,
    'https://project.local/__next/headers.js': HEADERS,
    'https://project.local/__next/cache.js': CACHE,
    'https://project.local/__next/font-google.js': fontModule(fontNames),
    'https://project.local/__next/font-local.js': LOCAL_FONT,
    'https://project.local/__next/empty.js': 'export default {};',
    'https://project.local/__next/entry.js': entryModule(table).replace('"INITIAL_ROUTE"', JSON.stringify(initialRoute || '/')),
  };
}

export const NEXT_SPECIFIERS = {
  'next/link': 'link', 'next/navigation': 'navigation', 'next/router': 'router', 'next/image': 'image', 'next/legacy/image': 'legacy-image',
  'next/head': 'head', 'next/script': 'script', 'next/dynamic': 'dynamic', 'next/server': 'server', 'next/headers': 'headers', 'next/cache': 'cache',
  'next/font/google': 'font-google', 'next/font/local': 'font-local', next: 'empty', 'next/types': 'empty', 'next/app': 'empty', 'next/document': 'empty',
};
