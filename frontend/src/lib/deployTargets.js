// Hosting presets for static, React (Vite) and Next.js projects.
// The AI adapts the code; the host's config file is always written afterwards.
const slug = name => (name || 'my-site').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'my-site';
const json = value => `${JSON.stringify(value, null, 2)}\n`;
const KIND = { static: 'a static site (no build step, output directory is the project root)', react: 'a React + Vite app (build command "npm run build", output directory "dist")', next: 'a Next.js 15 app (built with "next build")' };

const common = (label, framework, extra) => `Prepare this project for deployment to **${label}** as ${KIND[framework]}.
${framework === 'static' ? `- Ensure index.html is at the root and every page, stylesheet, script and asset uses relative paths that work from the root.
- Add a styled 404.html at the root that links home.
- Remove anything that needs a server, a build tool or Node.js (no npm imports by bare name; use CDN URLs instead).`
    : framework === 'react' ? `- Make sure package.json lists every imported package with a version, has "dev", "build" and "preview" scripts, and that "npm install && npm run build" succeeds with Vite (valid imports, correct file extensions and casing, vite.config.js with the React plugin and any Tailwind plugin).
- Client-side routes must work on refresh (the host config adds an SPA fallback). Assets in public/ are referenced from "/".
- Add a "engines": { "node": ">=20" } field to package.json.`
    : `- Make sure package.json lists every imported package with a version (next, react, react-dom, plus Tailwind/PostCSS/TypeScript packages if used) and has "dev", "build" and "start" scripts.
- Make sure "next build" succeeds: 'use client' on every component that uses hooks or event handlers, no client hooks in server components, Next.js 15 async params, valid metadata exports, no unused imports that break the build, correct import casing.
- Keep route handlers in app/api. Add next.config.mjs if missing. Add an app/not-found.jsx page.
- Add a "engines": { "node": ">=20" } field to package.json.`}
${extra}
- Fix any errors you notice. Add a short README.md with local development and deploy steps.
Output only the files you change or create.`;

export const DEPLOY_TARGETS = {
  vercel: {
    label: 'Vercel',
    configPath: () => 'vercel.json',
    config: (name, framework) => framework === 'next' ? json({ $schema: 'https://openapi.vercel.sh/vercel.json', framework: 'nextjs' })
      : framework === 'react' ? json({ $schema: 'https://openapi.vercel.sh/vercel.json', framework: 'vite', buildCommand: 'npm run build', outputDirectory: 'dist', rewrites: [{ source: '/(.*)', destination: '/index.html' }] })
        : json({ $schema: 'https://openapi.vercel.sh/vercel.json', cleanUrls: true, trailingSlash: false,
          headers: [{ source: '/(.*)\\.(css|js|png|jpg|jpeg|gif|webp|svg|woff2?)', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] }] }),
    url: () => 'https://vercel.com/new',
    steps: framework => [
      'Unzip the download.',
      `Easiest: install Node.js, open a terminal in the unzipped folder and run "npx vercel deploy --prod". Vercel ${framework === 'static' ? 'uploads the files' : 'installs the packages and builds the site in the cloud'}.`,
      `Or push the folder to a GitHub repository and import it at vercel.com/new (framework: ${framework === 'next' ? 'Next.js' : framework === 'react' ? 'Vite' : 'Other'}).`,
    ],
    prompt: framework => common('Vercel', framework, `- Do not write vercel.json; it is added automatically.${framework === 'static' ? '\n- Vercel serves clean URLs ("/about" serves about.html); keep links as relative "about.html" links.' : ''}`),
  },
  netlify: {
    label: 'Netlify',
    configPath: () => 'netlify.toml',
    config: (name, framework) => framework === 'next'
      ? '[build]\n  command = "npm run build"\n  publish = ".next"\n\n[build.environment]\n  NODE_VERSION = "20"\n'
      : framework === 'react'
        ? '[build]\n  command = "npm run build"\n  publish = "dist"\n\n[build.environment]\n  NODE_VERSION = "20"\n\n[[redirects]]\n  from = "/*"\n  to = "/index.html"\n  status = 200\n'
        : '[build]\n  publish = "."\n  command = ""\n\n[[headers]]\n  for = "/*"\n  [headers.values]\n    X-Content-Type-Options = "nosniff"\n    Referrer-Policy = "strict-origin-when-cross-origin"\n',
    url: framework => (framework === 'static' ? 'https://app.netlify.com/drop' : 'https://app.netlify.com/start'),
    steps: framework => framework === 'static' ? [
      'Open Netlify Drop (button below) and sign in.',
      'Drag the downloaded zip file (or the unzipped folder) onto the page. Your site is live in seconds.',
      'Forms marked with data-netlify="true" are collected automatically under Forms in your Netlify dashboard.',
    ] : [
      'Unzip the download.',
      'Easiest: in a terminal inside the folder run "npx netlify-cli deploy --build --prod" and follow the prompts.',
      `Or push the folder to GitHub and choose "Import an existing project" at app.netlify.com/start. netlify.toml already sets the build command${framework === 'next' ? ' (Netlify adds its Next.js runtime automatically)' : ' and the SPA fallback'}.`,
    ],
    prompt: framework => common('Netlify', framework, `${framework === 'static' ? '- Convert every form to a Netlify Form: add name="..." and data-netlify="true" plus a hidden <input type="hidden" name="form-name" value="..."> and a honeypot (netlify-honeypot="bot-field"). Add a thanks.html page and set action="thanks.html".\n' : framework === 'react' ? '- For forms, add a hidden static copy of each form to index.html with data-netlify="true" so Netlify Forms can detect them, and submit with fetch to "/" using application/x-www-form-urlencoded.\n' : ''}- Do not write netlify.toml; it is added automatically.`),
  },
  render: {
    label: 'Render',
    configPath: () => 'render.yaml',
    config: (name, framework) => framework === 'next'
      ? `services:\n  - type: web\n    name: ${slug(name)}\n    runtime: node\n    plan: free\n    buildCommand: npm install && npm run build\n    startCommand: npm start\n    envVars:\n      - key: NODE_VERSION\n        value: "20"\n`
      : framework === 'react'
        ? `services:\n  - type: web\n    name: ${slug(name)}\n    runtime: static\n    buildCommand: npm install && npm run build\n    staticPublishPath: ./dist\n    routes:\n      - type: rewrite\n        source: /*\n        destination: /index.html\n`
        : `services:\n  - type: web\n    name: ${slug(name)}\n    runtime: static\n    buildCommand: ""\n    staticPublishPath: ./\n    headers:\n      - path: /*\n        name: X-Content-Type-Options\n        value: nosniff\n`,
    url: framework => (framework === 'next' ? 'https://dashboard.render.com/web/new' : 'https://dashboard.render.com/select-repo?type=static'),
    steps: framework => [
      'Unzip the download and push the folder to a new GitHub or GitLab repository (render.yaml is included).',
      framework === 'next' ? 'In Render choose New → Web Service (button below), or New → Blueprint to use render.yaml, and pick the repository.'
        : 'In Render choose New → Static Site (button below), or New → Blueprint to use render.yaml, and pick the repository.',
      framework === 'next' ? 'Build command "npm install && npm run build", start command "npm start". Render deploys on every push.'
        : framework === 'react' ? 'Build command "npm install && npm run build", publish directory "dist". Render deploys on every push.'
          : 'Leave the build command empty and set the publish directory to "./". Render deploys on every push.',
    ],
    prompt: framework => common('Render', framework, `- Add a .gitignore (node_modules, .next, dist).${framework === 'next' ? '\n- The app runs as a Node web service with "npm start"; make sure "next start" uses the PORT environment variable (it does by default).' : ''}\n- Do not write render.yaml; it is added automatically.`),
  },
};
