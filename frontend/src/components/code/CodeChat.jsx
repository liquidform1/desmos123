import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUp, Check, ChevronDown, FileCode2, FilePlus2, FileX2, Globe, ImagePlus, KeyRound, Link2, Loader2, Palette, Paperclip,
  Pencil, Plus, Lock, Settings2, Square, Trash2, Type, Undo2, X, ExternalLink, AlertTriangle, GitBranch, Package } from 'lucide-react';
import { Markdown, MessageImages, ImageViewer } from '../chat/ChatMessage';
import { parseReply, proseForDisplay } from '../../lib/codeProtocol';
import { MAX_IMAGES } from '../../lib/chatImages';
import { FRAMEWORKS } from '../../lib/starters';
import { FONT_COUNT } from '../../lib/fonts';
import { FontPicker } from './FontPicker';
import { GitHubImport } from './GitHubImport';
import { lock } from '../../lib/codeAuth';

const price = m => (m.prompt === 0 && m.completion === 0 ? 'free' : `$${m.prompt.toFixed(2)} / $${m.completion.toFixed(2)} per M`);
const IDEAS = {
  static: [
  'A bold landing page for an indie coffee roaster with a menu, story section and a map',
  'A personal portfolio with a project grid, case-study pages and a dark mode toggle',
  'A multi-page SaaS site (home, pricing, docs, contact) with a working pricing toggle',
  'A browser game: a polished Snake clone with levels, high scores and sound',
  ],
  react: [
    'A kanban board app with drag and drop, filters and local storage, using react-router for a settings page',
    'A personal finance dashboard with charts (recharts), transactions table, search and dark mode',
    'A recipe finder that searches TheMealDB API with favourites and a detail page',
    'An animated portfolio with framer-motion page transitions and a project gallery',
  ],
  next: [
    'A Next.js marketing site for a SaaS product: home, pricing, blog with [slug] posts and a contact API route',
    'A Next.js docs site with a sidebar layout, search and nested routes',
    'A Next.js online store: product grid, product/[id] pages, a cart with context and a checkout page',
    'A Next.js blog with posts from a JSON file, tags, and an API route for newsletter sign-ups',
  ],
};

export const KeySetup = ({ studio, compact }) => {
  const [value, setValue] = useState(''), [saving, setSaving] = useState(false);
  const save = async event => { event.preventDefault(); setSaving(true); await studio.saveKey(value); setSaving(false); };
  return <form className={`key-setup${compact ? ' compact' : ''}`} onSubmit={save} data-testid="code-key-setup">
    {!compact && <><div className="key-setup-icon"><KeyRound size={22} /></div><h2>Connect your OpenRouter key</h2>
      <p>Code uses your own OpenRouter account, so you choose the model and pay OpenRouter directly. The key is kept only in this browser and is sent straight to OpenRouter.</p></>}
    <div className="key-setup-row"><input type="password" autoComplete="off" spellCheck={false} placeholder="sk-or-v1-…" value={value} onChange={e => setValue(e.target.value)} aria-label="OpenRouter API key" data-testid="code-key-input" />
      <button type="submit" disabled={!value.trim() || saving} data-testid="code-key-save">{saving ? <Loader2 className="spin" size={15} /> : 'Save key'}</button></div>
    <a href="https://openrouter.ai/keys" target="_blank" rel="noopener noreferrer">Get a key at openrouter.ai/keys <ExternalLink size={11} /></a>
  </form>;
};

const Settings = ({ studio, onClose }) => {
  const selected = studio.models.find(m => m.id === studio.model);
  const [draft, setDraft] = useState(studio.model);
  useEffect(() => setDraft(studio.model), [studio.model]);
  const commit = value => { if (studio.models.some(m => m.id === value)) studio.setModel(value); };
  return <div className="code-settings" data-testid="code-settings">
    <div className="code-settings-head"><strong>Settings</strong><button type="button" className="ghost-icon" onClick={onClose} aria-label="Close settings"><X size={15} /></button></div>
    <label className="code-field"><span>Model</span>
      <input list="code-model-list" value={draft} onChange={e => { setDraft(e.target.value); commit(e.target.value); }} placeholder={studio.modelsError ? 'Models unavailable' : 'Search models…'} data-testid="code-model-input" />
      <datalist id="code-model-list">{studio.models.map(m => <option key={m.id} value={m.id}>{`${m.name} · ${price(m)}${m.images ? ' · vision' : ''}`}</option>)}</datalist>
    </label>
    {selected && <p className="code-settings-note">{selected.name} · {Math.round(selected.context / 1000)}k context · {price(selected)}{selected.images ? ' · reads images' : ''}</p>}
    {studio.modelsError && <p className="code-settings-note warn">{studio.modelsError} <button type="button" className="link-button" onClick={studio.loadModels}>Retry</button></p>}
    <div className="code-field"><span>OpenRouter key</span>
      {studio.key ? <div className="key-saved"><Check size={14} /> Saved in this browser (…{studio.key.slice(-4)})<button type="button" className="link-button danger" onClick={studio.removeKey}>Remove</button></div>
        : <KeySetup studio={studio} compact />}
    </div>
    <p className="code-settings-note">Tip: stronger coding models (Claude, GPT, Gemini Pro) build far better sites. Web search adds a small OpenRouter fee per request.</p>
  </div>;
};

const FileChips = ({ files, onOpen }) => files?.length ? <div className="file-chips">{files.map(f =>
  <button type="button" key={f.path} className={`file-chip ${f.status}`} onClick={() => f.status !== 'deleted' && onOpen(f.path)} title={f.status === 'deleted' ? 'Deleted' : 'Open file'}>
    {f.status === 'new' ? <FilePlus2 size={12} /> : f.status === 'deleted' ? <FileX2 size={12} /> : <FileCode2 size={12} />}{f.path}</button>)}</div> : null;

const Streaming = ({ text, status }) => {
  const parsed = useMemo(() => parseReply(text), [text]);
  const prose = proseForDisplay(parsed.prose);
  return <div className="code-msg assistant streaming" data-testid="code-streaming">
    {prose && <div className="markdown-content"><Markdown text={prose} index="stream" /></div>}
    <FileChips files={parsed.files.map(f => ({ path: f.path, status: 'edited' }))} onOpen={() => {}} />
    {!!parsed.imports.length && <div className="file-chips">{parsed.imports.map(i => <span key={i.source} className="file-chip import"><Package size={12} />{i.source}{i.target ? ` → ${i.target}` : ''}</span>)}</div>}
    <div className="stream-status"><Loader2 className="spin" size={14} />{parsed.partial ? `Writing ${parsed.partial.path} · ${parsed.partial.text.split('\n').length} lines` : status || 'Working…'}</div>
  </div>;
};

export const CodeChat = ({ studio, onOpenFile }) => {
  const [input, setInput] = useState(''), [settings, setSettings] = useState(false), [viewing, setViewing] = useState(null);
  const [renaming, setRenaming] = useState(false), [name, setName] = useState(''), [fontsOpen, setFontsOpen] = useState(false), [githubOpen, setGithubOpen] = useState(false);
  const scroller = useRef(null), textbox = useRef(null), imagePicker = useRef(null), filePicker = useRef(null);
  const messages = studio.project?.messages || [];
  useEffect(() => { const el = scroller.current; if (el) el.scrollTop = el.scrollHeight; }, [messages.length, studio.streamText, studio.busy]);
  const submit = async event => {
    event?.preventDefault();
    const text = input;
    if (!text.trim() && !studio.attachments.length) return;
    setInput('');
    const result = await studio.send(text);
    if (result === null) setInput(previous => previous || text); // Nothing was sent, keep the draft.
    textbox.current?.focus();
  };
  const paste = event => {
    const images = Array.from(event.clipboardData?.files || []).filter(f => f.type.startsWith('image/'));
    if (images.length) { event.preventDefault(); studio.addImages(images); }
  };
  const lastSeq = studio.history[0]?.seq;
  return <section className="code-chat" data-testid="code-chat">
    <div className="code-chat-head">
      {renaming ? <form className="project-rename" onSubmit={e => { e.preventDefault(); studio.renameProject(name); setRenaming(false); }}>
        <input autoFocus value={name} onChange={e => setName(e.target.value)} onBlur={() => setRenaming(false)} aria-label="Project name" /></form>
        : <label className="project-select"><select value={studio.project?.id || ''} onChange={e => studio.openProject(e.target.value)} disabled={studio.busy} aria-label="Project" data-testid="code-project-select">
          {!studio.project && <option value="">New project</option>}
          {studio.projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select><ChevronDown size={14} /></label>}
      <div className="code-chat-actions">
        {studio.project && <button type="button" className="ghost-icon" title="Rename project" onClick={() => { setName(studio.project.name); setRenaming(true); }}><Pencil size={15} /></button>}
        {studio.project && <button type="button" className="ghost-icon" title="Delete project" disabled={studio.busy} onClick={() => { if (window.confirm(`Delete "${studio.project.name}" and all its files from this browser?`)) studio.removeProject(); }}><Trash2 size={15} /></button>}
        <button type="button" className="ghost-icon" title="New project" disabled={studio.busy} onClick={studio.newProject} data-testid="code-new-project"><Plus size={16} /></button>
        <select className="framework-select" value={studio.framework} disabled={studio.busy} title="Project type" aria-label="Project type" data-testid="code-framework"
          onChange={async e => {
            const next = e.target.value;
            const result = await studio.setFramework(next);
            if (result === 'convert' && window.confirm(`Ask the AI to convert this project to ${FRAMEWORKS[next].label}?`)) {
              studio.send(`Convert this project to ${FRAMEWORKS[next].label}. Keep the same design, content and features, create the complete ${FRAMEWORKS[next].label} project structure (package.json and config files included), and delete files that are no longer needed.`, { skipLinks: true });
            }
          }}>{Object.entries(FRAMEWORKS).map(([id, f]) => <option key={id} value={id}>{f.short}</option>)}</select>
        <button type="button" className="ghost-icon" title="Lock the website builder" onClick={lock} disabled={studio.busy} data-testid="code-lock"><Lock size={15} /></button>
        <button type="button" className={`ghost-icon${settings ? ' on' : ''}`} title="Model and API key" onClick={() => setSettings(s => !s)} data-testid="code-settings-toggle"><Settings2 size={16} /></button>
      </div>
    </div>
    {settings && <Settings studio={studio} onClose={() => setSettings(false)} />}
    <div className="code-messages" ref={scroller} data-testid="code-messages">
      {!studio.key ? <KeySetup studio={studio} /> : !messages.length && !studio.busy ? <div className="code-empty">
        <h2>What should we build?</h2>
        <p>Describe a site, paste a link to read, attach a screenshot to recreate, or copy styles from any website below.</p>
        <div className="framework-cards">{Object.entries(FRAMEWORKS).map(([id, f]) => <button type="button" key={id} className={studio.framework === id ? 'on' : ''} onClick={() => studio.setFramework(id)} data-testid={`code-start-${id}`}>
          <strong>{f.short}</strong><span>{id === 'static' ? 'Plain HTML, CSS and JS' : id === 'react' ? 'React app with Vite' : 'App Router, routes & API'}</span></button>)}</div>
        <div className="code-ideas">{(IDEAS[studio.framework] || IDEAS.static).map(idea => <button type="button" key={idea} onClick={() => { setInput(idea); textbox.current?.focus(); }}>{idea}</button>)}</div>
      </div> : messages.map((m, i) => <div key={i} className={`code-msg ${m.role}${m.error ? ' error' : ''}`}>
        {m.role === 'user' ? <>
          {!!m.context?.length && <div className="context-chips">{m.context.map((c, j) => <span key={j} className={`context-chip ${c.kind}`}>{c.kind === 'style' ? <Palette size={11} /> : c.kind === 'errors' ? <AlertTriangle size={11} /> : c.kind === 'fonts' ? <Type size={11} /> : c.kind === 'repo' ? <GitBranch size={11} /> : <Link2 size={11} />}{c.title}</span>)}</div>}
          <MessageImages images={m.images} onOpen={setViewing} />
          {m.content && <div className="user-text">{m.content}</div>}
        </> : <>
          {m.error && <AlertTriangle size={14} className="msg-warn" />}
          <div className="markdown-content"><Markdown text={m.content} index={`c${i}`} /></div>
          {!!m.imports?.length && <div className="file-chips">{m.imports.map(i => <span key={i.label} className="file-chip import" title={i.license ? `License: ${i.license}` : 'No license found'}>
            <Package size={12} />{i.label} → {i.folder || '/'} · {i.count} files{i.license ? ` · ${i.license}` : ''}</span>)}</div>}
          {!!m.importErrors?.length && m.importErrors.map(e => <p key={e} className="msg-note">{e}</p>)}
          <FileChips files={m.files} onOpen={onOpenFile} />
          {m.truncated && <p className="msg-note">This reply was cut off. Send "continue" to finish it.</p>}
          {!!m.citations?.length && <div className="msg-sources">{m.citations.map((c, j) => <a key={j} href={c.url} target="_blank" rel="noopener noreferrer">{c.title || new URL(c.url).hostname}</a>)}</div>}
          {m.seq && m.seq === lastSeq && !studio.busy && <button type="button" className="link-button undo-link" onClick={() => studio.undo()}><Undo2 size={12} /> Undo this change</button>}
        </>}
      </div>)}
      {studio.busy && <Streaming text={studio.streamText} status={studio.status} />}
    </div>
    <form className="code-composer" onSubmit={submit} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); studio.addImages(e.dataTransfer.files); }}>
      {studio.error && <div className="code-error" role="alert">{studio.error}<button type="button" onClick={() => studio.setError('')} aria-label="Dismiss"><X size={13} /></button></div>}
      {studio.notice && !studio.error && <div className="code-notice">{studio.notice}<button type="button" onClick={() => studio.setNotice('')} aria-label="Dismiss"><X size={13} /></button></div>}
      {(!!studio.context.length || !!studio.attachments.length) && <div className="composer-context">
        {studio.context.map(c => <span key={c.id} className={`context-chip ${c.kind}`} title={c.text.slice(0, 600)}>{c.kind === 'style' ? <Palette size={11} /> : c.kind === 'fonts' ? <Type size={11} /> : c.kind === 'repo' ? <GitBranch size={11} /> : <Link2 size={11} />}{c.title}
          <button type="button" onClick={() => studio.removeContext(c.id)} aria-label={`Remove ${c.title}`}><X size={11} /></button></span>)}
        {studio.attachments.map(a => <span key={a.id} className="composer-thumb"><img src={a.url} alt={a.name} onClick={() => setViewing(a.url)} />
          <button type="button" onClick={() => studio.removeImage(a.id)} aria-label={`Remove ${a.name}`}><X size={11} /></button></span>)}
      </div>}
      <textarea ref={textbox} value={input} onChange={e => setInput(e.target.value)} onPaste={paste} rows={3} disabled={!studio.key}
        onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (!studio.busy) submit(); } }}
        placeholder={studio.project?.messages?.length ? 'Ask for changes… (paste links or screenshots)' : 'Describe the website you want…'} aria-label="Message" data-testid="code-input" />
      <div className="code-composer-bar">
        <input ref={imagePicker} type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden onChange={e => { studio.addImages(e.target.files); e.target.value = ''; }} />
        <input ref={filePicker} type="file" multiple hidden onChange={e => { studio.uploadFiles(e.target.files); e.target.value = ''; }} />
        <button type="button" className="ghost-icon" title={`Attach a screenshot or image for the AI to see (up to ${MAX_IMAGES})`} onClick={() => imagePicker.current?.click()} disabled={studio.busy}><ImagePlus size={17} /></button>
        <button type="button" className="ghost-icon" title="Add files to the project (images, fonts, data, .zip)" onClick={() => filePicker.current?.click()} disabled={studio.busy}><Paperclip size={16} /></button>
        <button type="button" className="ghost-icon" title="Import from GitHub (games, engines, assets, data)" onClick={() => setGithubOpen(true)} disabled={studio.busy} data-testid="code-github"><GitBranch size={16} /></button>
        <button type="button" className="ghost-icon" title={`Font library (${FONT_COUNT} free fonts)`} onClick={() => setFontsOpen(true)} disabled={studio.busy} data-testid="code-fonts"><Type size={16} /></button>
        <button type="button" className={`toggle-pill${studio.webSearch ? ' on' : ''}`} title="Let the AI search the web (small OpenRouter fee)" onClick={() => studio.setWebSearch(v => !v)} data-testid="code-web-toggle"><Globe size={13} />Web</button>
        <button type="button" className={`toggle-pill${studio.readLinks ? ' on' : ''}`} title="Read the pages of links you paste" onClick={() => studio.setReadLinks(v => !v)}><Link2 size={13} />Read links</button>
        <span className="composer-model" title={studio.model}>{studio.models.find(m => m.id === studio.model)?.name || studio.model || ''}</span>
        {studio.busy ? <button type="button" className="send-button stop" onClick={studio.stop} title="Stop" data-testid="code-stop"><Square size={13} /></button>
          : <button type="submit" className="send-button" title="Send" disabled={!studio.key || (!input.trim() && !studio.attachments.length)} data-testid="code-send"><ArrowUp size={18} /></button>}
      </div>
    </form>
    <ImageViewer src={viewing} onClose={() => setViewing(null)} />
    {fontsOpen && <FontPicker onClose={() => setFontsOpen(false)} onUse={studio.addContext} />}
    {githubOpen && <GitHubImport studio={studio} onClose={() => setGithubOpen(false)} />}
  </section>;
};
