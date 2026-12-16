import { cleanPath, isTextPath, formatBytes } from './codeStore';
import { fontPrompt } from './fonts';

const BASE_PROMPT = `You are Code Studio, an expert front-end engineer and visual designer. You build complete, production-quality websites and web apps: static sites, React (Vite) apps and Next.js apps.

# How you change the project
The project is a folder of files stored in the user's browser. To create or change a file, output the COMPLETE new contents of that file in a fenced code block whose info string is the language followed by path=<relative path>:

\`\`\`html path=index.html
<!DOCTYPE html>
...
\`\`\`

\`\`\`css path=css/styles.css
...
\`\`\`

Rules:
- Always output the whole file, never a partial snippet, diff or "rest unchanged" comment. Only output files you are creating or changing.
- To delete a file, write a line on its own: DELETE: path/to/file
- For images, use files the user uploaded (listed in the project), inline SVG, CSS art, or https://picsum.photos/seed/<word>/<w>/<h> placeholders.
- Never put file blocks inside other code blocks. Code you are only showing as an example uses a normal fence without path=.

# GitHub repositories
- You can bring code, games, engines, assets (sprites, sounds, levels, fonts) and data sets from public GitHub repositories into the project. Write a line on its own (outside code blocks):
  IMPORT: owner/repo -> target/folder
  IMPORT: owner/repo@branch-or-tag/sub/folder -> target/folder
  The files are copied into the project at target/folder (binary assets included), so you can reference them with relative paths. Import only the folder you need, never node_modules or huge monorepos.
- When a REPOSITORY is attached, its file tree, README and key files are included. If it says IMPORTED, the files are already in the project at the stated folder.
- If you write only IMPORT lines and no file blocks, you are called again automatically with the imported files so you can finish the job. Do that when you need to read the code before integrating it.
- Single files can also be loaded straight from GitHub through jsDelivr without importing: https://cdn.jsdelivr.net/gh/owner/repo@tag/path/file.js
- Respect licenses: keep LICENSE files, credit authors in the page footer or an About/Credits section, and mention the license to the user. Never remove copyright notices.

{{FRAMEWORK}}

# Quality bar
- Distinctive, polished, modern design with a clear visual hierarchy, generous spacing, consistent design tokens (CSS custom properties) and tasteful motion. Avoid generic template looks.
- Fully responsive (mobile first, check 360px, 768px, 1280px+), semantic HTML, accessible (contrast, focus states, alt text, labels, keyboard support).
- Working interactivity: menus, forms with validation, tabs, modals, etc. No console errors. No placeholder "lorem ipsum" unless asked.
- When a STYLE GUIDE is attached, adopt its colors, typography, spacing, radii, shadows and overall feel, but never copy that site's text, logos, images or brand name.
- When WEB PAGE content is attached, use it as source information as the user asks.

# Replies
Start with one or two short sentences saying what you will build or change, then the file blocks, then at most a few short bullet points of notes or next-step ideas. Keep prose brief: the user sees the result in a live preview.`;

const FRAMEWORK_RULES = {
  static: `# Project type: static HTML/CSS/JS (no build step)
- Use relative paths between files (href="css/styles.css", src="js/app.js", import "./utils.js"). Never use a leading slash.
- index.html is the home page. Extra pages are separate .html files linked with relative links.
- Split bigger sites into sensible files (html pages, css/, js/ with ES modules, data/*.json). JSON/text files can be loaded with fetch('data/x.json').
- Libraries and fonts may be loaded from CDNs (cdn.jsdelivr.net, unpkg.com, cdnjs.cloudflare.com, fonts.googleapis.com). For ES modules from a CDN use full URLs, e.g. https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js.`,
  react: `# Project type: React with Vite
- Keep a real Vite project: package.json (scripts dev/build/preview; react, react-dom; devDependencies vite and @vitejs/plugin-react, plus any plugins you use), vite.config.js, index.html at the root with <div id="root"></div> and <script type="module" src="/src/main.jsx"></script>, src/main.jsx, src/App.jsx.
- Organise code in src/components, src/pages, src/hooks, src/lib. .jsx or .tsx are both fine (with TypeScript, add typescript to devDependencies and a tsconfig.json).
- Import npm packages by their normal names (react-router-dom, framer-motion, lucide-react, zustand, recharts, clsx, date-fns …) and ADD EVERY ONE to package.json dependencies with a version. The preview loads them from a CDN automatically.
- Styling: plain CSS files, CSS modules (*.module.css) or Tailwind CSS v4 (add tailwindcss and @tailwindcss/vite to devDependencies, the plugin to vite.config.js, and @import "tailwindcss"; at the top of src/index.css).
- Static files go in public/ and are referenced as "/file.png". Images can also be imported (import logo from './assets/logo.png').
- For multiple pages use react-router-dom (BrowserRouter is fine).
- No Node.js APIs in browser code.`,
  next: `# Project type: Next.js 15 App Router
- Keep a real Next.js project: package.json (scripts dev/build/start; next, react, react-dom and every other package you import, with versions), next.config.mjs, jsconfig.json (or tsconfig.json) with "@/*" path alias, app/layout.jsx (renders <html> and <body>, exports metadata), app/page.jsx, app/globals.css.
- Routes are folders: app/about/page.jsx, dynamic app/blog/[slug]/page.jsx, layouts app/<segment>/layout.jsx, loading.jsx, not-found.jsx. Shared UI in components/, helpers in lib/, static files in public/ (referenced as "/file.png").
- Mark components that use state, effects or event handlers with 'use client' at the top. Use next/link for navigation, next/image for images, next/font/google for fonts, next/navigation hooks (useRouter, usePathname, useSearchParams).
- In Next.js 15, params and searchParams are Promises: const { slug } = await params in async pages.
- Back-end logic goes in route handlers (app/api/<name>/route.js exporting GET/POST that return NextResponse.json(...)). Data can be fetched from public APIs or these route handlers.
- The live preview runs in the browser: avoid Node-only APIs (fs, path, databases, process secrets), server actions and middleware. Async server components are supported for pages and layouts.
- Styling: CSS files, CSS modules or Tailwind CSS v4 (add tailwindcss and @tailwindcss/postcss to devDependencies, postcss.config.mjs with the plugin, and @import "tailwindcss"; in app/globals.css).
- Make sure "next build" would succeed: valid imports, no type errors, every dependency listed.`,
};

export const systemPrompt = framework => BASE_PROMPT.replace('{{FRAMEWORK}}', `${FRAMEWORK_RULES[framework] || FRAMEWORK_RULES.static}\n\n${fontPrompt(framework)}`);
export const SYSTEM_PROMPT = systemPrompt('static');

const LANG = { html: 'html', htm: 'html', css: 'css', js: 'javascript', mjs: 'javascript', jsx: 'jsx', ts: 'typescript', tsx: 'tsx', json: 'json', md: 'markdown', svg: 'svg', xml: 'xml', txt: 'text', toml: 'toml', yaml: 'yaml', yml: 'yaml' };
export const languageFor = path => LANG[path.split('.').pop().toLowerCase()] || 'text';

function fileOrder(path) {
  if (path === 'index.html') return 0;
  if (path.endsWith('.html')) return 1;
  if (path === 'package.json') return 0;
  if (/(^|\/)(page|layout|App|main)\.(jsx|tsx|js)$/.test(path)) return 1;
  if (path.endsWith('.css')) return 2;
  if (/\.(m?js|jsx|tsx?)$/.test(path)) return 3;
  return 4;
}

// Describes the project for the model, staying within a character budget.
export function projectContext(files, budget) {
  if (!files.length) return '## Current project\nThe project is empty. Create every file the project needs from scratch.';
  const tree = files.map(f => `- ${f.path} (${formatBytes(f.size)}${f.blob ? `, ${f.type}, binary asset` : ''})`).join('\n');
  let used = tree.length, omitted = [];
  const blocks = [];
  for (const file of [...files].filter(f => !f.blob && isTextPath(f.path)).sort((a, b) => fileOrder(a.path) - fileOrder(b.path) || a.size - b.size)) {
    const block = `\`\`\`${languageFor(file.path)} path=${file.path}\n${file.text}\n\`\`\``;
    if (used + block.length > budget) { omitted.push(file.path); continue; }
    used += block.length; blocks.push(block);
  }
  return [`## Current project files\n${tree}`, blocks.length ? `## File contents\n${blocks.join('\n\n')}` : '',
    omitted.length ? `## Not shown (too large for this request)\n${omitted.join(', ')}. Only rewrite these if you must, and keep their existing behaviour.` : '']
    .filter(Boolean).join('\n\n');
}

// Older assistant turns keep only their prose; file contents are already in the project context.
export const summariseAssistant = message => message.content
  + (message.files?.length ? `\n\n[Changed files: ${message.files.map(f => f.path).join(', ')}]` : '');

export function buildRequest({ files, messages, text, images = [], context = [], model, framework = 'static' }) {
  const budget = Math.max(40000, Math.min(700000, Math.round((model?.context || 64000) * 2.6) - 60000));
  const history = messages.slice(-14).map(m => ({ role: m.role, content: m.role === 'assistant' ? summariseAssistant(m) : (m.content || '(image)') }))
    .filter(m => m.content.trim());
  while (history.length && history[0].role !== 'user') history.shift();
  const extra = context.map(item => `## ${item.kind === 'style' ? 'STYLE GUIDE' : item.kind === 'page' ? 'WEB PAGE' : item.kind === 'errors' ? 'ERRORS FROM THE PREVIEW' : item.kind === 'fonts' ? 'FONTS TO USE' : item.kind === 'repo' ? 'REPOSITORY' : 'NOTE'}: ${item.title}\n${item.text}`);
  const body = [projectContext(files, Math.round(budget * 0.8)), ...extra, `## Request\n${text || 'Build what the attached image shows.'}`].join('\n\n');
  const content = images.length ? [{ type: 'text', text: body }, ...images.map(url => ({ type: 'image_url', image_url: { url } }))] : body;
  return [{ role: 'system', content: systemPrompt(framework) }, ...history, { role: 'user', content }];
}

function pathFromInfo(info) {
  const explicit = info.match(/(?:path|file|filename)\s*[=:]\s*["']?([^"'\s]+)/i);
  if (explicit) return cleanPath(explicit[1]);
  const token = info.split(/\s+/).find(part => /^[\w./-]+\.[a-z0-9]{1,10}$/i.test(part) && !/^\d/.test(part));
  return token ? cleanPath(token) : '';
}

// Parses a (possibly still streaming) reply into prose, complete files, a partial file and deletions.
export function parseReply(text) {
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
  const files = [], deletes = [], prose = [], imports = [];
  let open = null, plainFence = false;
  for (const line of lines) {
    if (open) {
      if (/^```\s*$/.test(line)) { files.push({ path: open.path, text: open.lines.join('\n'), complete: true }); open = null; }
      else open.lines.push(line);
      continue;
    }
    const fence = line.match(/^```(.*)$/);
    if (fence && !plainFence) {
      const path = pathFromInfo(fence[1].trim());
      if (path) { open = { path, lines: [] }; prose.push(`[[file:${path}]]`); continue; }
      plainFence = true; prose.push(line); continue;
    }
    if (fence && plainFence && /^```\s*$/.test(line)) { plainFence = false; prose.push(line); continue; }
    const importLine = !plainFence && line.match(/^\s*IMPORT(?:_GITHUB)?:\s*`?([^\s`]+)`?(?:\s*(?:->|→|=>|\binto\b|\bto\b)\s*`?([^\s`]*)`?)?\s*$/i);
    if (importLine) { imports.push({ source: importLine[1], target: cleanPath(importLine[2] || '') }); prose.push(`[[import:${importLine[1]}]]`); continue; }
    const removal = !plainFence && line.match(/^\s*DELETE:?\s+`?([^\s`]+)`?\s*$/);
    if (removal) { deletes.push(cleanPath(removal[1])); continue; }
    prose.push(line);
  }
  const partial = open ? { path: open.path, text: open.lines.join('\n'), complete: false } : null;
  // Later blocks for the same path win.
  const latest = new Map(files.map(f => [f.path, f]));
  return { prose: prose.join('\n').replace(/\n{3,}/g, '\n\n').trim(), files: [...latest.values()], partial, deletes: deletes.filter(Boolean), imports };
}

export const proseForDisplay = prose => prose.replace(/\[\[(file|import):[^\]]+\]\]\n?/g, '').replace(/\n{3,}/g, '\n\n').trim();
