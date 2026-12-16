// Minimal, working starting points so the preview shows something immediately.
const gitignore = 'node_modules\n.next\ndist\nout\n.env*.local\n.DS_Store\n.vercel\n.netlify\n';

export const FRAMEWORKS = {
  static: { label: 'HTML / CSS / JS', short: 'Static' },
  react: { label: 'React (Vite)', short: 'React' },
  next: { label: 'Next.js (App Router)', short: 'Next.js' },
};

export function starterFiles(framework, name = 'my-site') {
  const pkgName = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'my-site';
  if (framework === 'react') return [
    { path: 'package.json', text: JSON.stringify({ name: pkgName, private: true, version: '0.1.0', type: 'module',
      scripts: { dev: 'vite', build: 'vite build', preview: 'vite preview' },
      dependencies: { react: '^19.1.0', 'react-dom': '^19.1.0' },
      devDependencies: { vite: '^6.3.5', '@vitejs/plugin-react': '^4.5.2' } }, null, 2) },
    { path: 'vite.config.js', text: "import { defineConfig } from 'vite';\nimport react from '@vitejs/plugin-react';\n\nexport default defineConfig({\n  plugins: [react()],\n});\n" },
    { path: 'index.html', text: '<!doctype html>\n<html lang="en">\n  <head>\n    <meta charset="UTF-8" />\n    <meta name="viewport" content="width=device-width, initial-scale=1.0" />\n    <title>My React App</title>\n  </head>\n  <body>\n    <div id="root"></div>\n    <script type="module" src="/src/main.jsx"></script>\n  </body>\n</html>\n' },
    { path: 'src/main.jsx', text: "import { StrictMode } from 'react';\nimport { createRoot } from 'react-dom/client';\nimport App from './App.jsx';\nimport './index.css';\n\ncreateRoot(document.getElementById('root')).render(\n  <StrictMode>\n    <App />\n  </StrictMode>,\n);\n" },
    { path: 'src/App.jsx', text: "import { useState } from 'react';\nimport './App.css';\n\nexport default function App() {\n  const [count, setCount] = useState(0);\n  return (\n    <main className=\"hero\">\n      <span className=\"badge\">React + Vite</span>\n      <h1>Start building</h1>\n      <p>Describe what you want in the chat and the AI will build it here.</p>\n      <button onClick={() => setCount(c => c + 1)}>Clicked {count} times</button>\n    </main>\n  );\n}\n" },
    { path: 'src/index.css', text: ":root {\n  --bg: #0f1115;\n  --fg: #f3f4f6;\n  --accent: #7c5cff;\n  font-family: Inter, system-ui, -apple-system, sans-serif;\n  color: var(--fg);\n  background: var(--bg);\n}\n* { box-sizing: border-box; }\nbody { margin: 0; min-height: 100vh; }\n" },
    { path: 'src/App.css', text: ".hero {\n  min-height: 100vh;\n  display: grid;\n  place-content: center;\n  gap: 16px;\n  text-align: center;\n  padding: 24px;\n}\n.hero h1 { font-size: clamp(2.5rem, 6vw, 4.5rem); margin: 0; letter-spacing: -0.03em; }\n.hero p { color: #a1a7b3; margin: 0; }\n.badge { justify-self: center; font-size: 12px; padding: 4px 10px; border-radius: 999px; background: rgba(124, 92, 255, 0.15); color: #b9a8ff; }\nbutton { justify-self: center; padding: 12px 20px; border: 0; border-radius: 10px; background: var(--accent); color: white; font-weight: 600; cursor: pointer; }\nbutton:hover { filter: brightness(1.1); }\n" },
    { path: '.gitignore', text: gitignore },
  ];
  if (framework === 'next') return [
    { path: 'package.json', text: JSON.stringify({ name: pkgName, private: true, version: '0.1.0',
      scripts: { dev: 'next dev', build: 'next build', start: 'next start' },
      dependencies: { next: '^15.3.0', react: '^19.1.0', 'react-dom': '^19.1.0' } }, null, 2) },
    { path: 'next.config.mjs', text: "/** @type {import('next').NextConfig} */\nconst nextConfig = {};\n\nexport default nextConfig;\n" },
    { path: 'jsconfig.json', text: JSON.stringify({ compilerOptions: { paths: { '@/*': ['./*'] } } }, null, 2) },
    { path: 'app/layout.jsx', text: "import { Inter } from 'next/font/google';\nimport './globals.css';\n\nconst inter = Inter({ subsets: ['latin'] });\n\nexport const metadata = {\n  title: { default: 'My Next.js Site', template: '%s | My Next.js Site' },\n  description: 'Built with Code Studio',\n};\n\nexport default function RootLayout({ children }) {\n  return (\n    <html lang=\"en\">\n      <body className={inter.className}>{children}</body>\n    </html>\n  );\n}\n" },
    { path: 'app/page.jsx', text: "import Link from 'next/link';\n\nexport default function Home() {\n  return (\n    <main className=\"hero\">\n      <span className=\"badge\">Next.js App Router</span>\n      <h1>Start building</h1>\n      <p>Describe what you want in the chat and the AI will build it here.</p>\n      <Link className=\"button\" href=\"/about\">About page →</Link>\n    </main>\n  );\n}\n" },
    { path: 'app/about/page.jsx', text: "import Link from 'next/link';\n\nexport const metadata = { title: 'About' };\n\nexport default function About() {\n  return (\n    <main className=\"hero\">\n      <h1>About</h1>\n      <p>Routes are folders inside app/. This page is app/about/page.jsx.</p>\n      <Link className=\"button\" href=\"/\">← Home</Link>\n    </main>\n  );\n}\n" },
    { path: 'app/globals.css', text: ":root {\n  --bg: #0b0d12;\n  --fg: #f3f4f6;\n  --accent: #10b981;\n}\n* { box-sizing: border-box; }\nbody { margin: 0; min-height: 100vh; background: var(--bg); color: var(--fg); }\na { color: inherit; }\n.hero { min-height: 100vh; display: grid; place-content: center; gap: 16px; text-align: center; padding: 24px; }\n.hero h1 { font-size: clamp(2.5rem, 6vw, 4.5rem); margin: 0; letter-spacing: -0.03em; }\n.hero p { color: #9aa3b2; margin: 0; }\n.badge { justify-self: center; font-size: 12px; padding: 4px 10px; border-radius: 999px; background: rgba(16, 185, 129, 0.15); color: #6ee7b7; }\n.button { justify-self: center; padding: 12px 20px; border-radius: 10px; background: var(--accent); color: #04130d; font-weight: 600; text-decoration: none; }\n" },
    { path: '.gitignore', text: gitignore },
  ];
  return [];
}
