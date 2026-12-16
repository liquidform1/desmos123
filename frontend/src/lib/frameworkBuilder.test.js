import { cssModule, detectFramework } from './frameworkBuilder';
import { nextRoutes } from './nextRuntime';
import { starterFiles } from './starters';

const f = (path, text = '') => ({ path, text, size: text.length });

test('detects the project type', () => {
  expect(detectFramework([f('index.html')])).toBe('static');
  expect(detectFramework([f('package.json', '{"dependencies":{"react":"^19.0.0"}}'), f('src/App.jsx')])).toBe('react');
  expect(detectFramework([f('package.json', '{"dependencies":{"next":"15.0.0"}}')])).toBe('next');
  expect(detectFramework(starterFiles('next').map(x => f(x.path, x.text)))).toBe('next');
  expect(detectFramework(starterFiles('react').map(x => f(x.path, x.text)))).toBe('react');
});

test('builds Next.js routes with groups, dynamic segments, layouts and API handlers', () => {
  const table = nextRoutes(['app/layout.jsx', 'app/page.jsx', 'app/(marketing)/pricing/page.jsx', 'app/blog/layout.jsx',
    'app/blog/[slug]/page.jsx', 'app/docs/[...path]/page.jsx', 'app/api/hello/route.js', 'app/_private/page.jsx', 'app/not-found.jsx']);
  const show = r => '/' + r.segments.map(s => (s.type === 'static' ? s.value : s.type === 'dynamic' ? `[${s.name}]` : `[...${s.name}]`)).join('/');
  expect(table.routes.map(show)).toEqual(['/', '/pricing', '/blog/[slug]', '/docs/[...path]']);
  expect(table.routes[2].layouts).toEqual(['https://project.local/app/layout.jsx', 'https://project.local/app/blog/layout.jsx']);
  expect(table.api.map(show)).toEqual(['/api/hello']);
  expect(table.notFound).toBe('https://project.local/app/not-found.jsx');
});

test('scopes CSS module class names', () => {
  const { css, names } = cssModule('.card { background: url(a.b.png) } .card:hover .title-x { color: red }', 'src/A.module.css');
  expect(Object.keys(names).sort()).toEqual(['card', 'title-x']);
  expect(css).toContain(`.${names.card}:hover .${names['title-x']}`);
  expect(css).toContain('url(a.b.png)');
});
