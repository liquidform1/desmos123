import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, GitBranch, Download, ExternalLink, Eye, FileCode2, FolderUp, History, Loader2, Monitor, RotateCw, Smartphone, Tablet, Upload, Wand2, X } from 'lucide-react';
import { buildPreview, emptyPage, standaloneDocument } from '../../lib/previewBuilder';
import { parseReply } from '../../lib/codeProtocol';
import { FilesPanel } from './FilesPanel';
import { GitHubImport } from './GitHubImport';

import { FRAMEWORKS } from '../../lib/starters';

const DEVICES = { desktop: { label: 'Desktop', icon: Monitor, width: null }, tablet: { label: 'Tablet', icon: Tablet, width: 820 }, mobile: { label: 'Phone', icon: Smartphone, width: 390 } };

export const PreviewPane = ({ studio, tab, setTab, openPath, setOpenPath }) => {
  const [page, setPage] = useState('index.html'), [device, setDevice] = useState('desktop');
  const [html, setHtml] = useState(emptyPage('')), [missing, setMissing] = useState([]), [building, setBuilding] = useState(false);
  const [errors, setErrors] = useState([]), [reloadKey, setReloadKey] = useState(0), [historyOpen, setHistoryOpen] = useState(false), [githubOpen, setGithubOpen] = useState(false);
  const frame = useRef(null), folderPicker = useRef(null), filePicker = useRef(null);
  const framework = studio.framework, codeProject = framework !== 'static';
  const [route, setRoute] = useState('/'), [routes, setRoutes] = useState([]), [routeDraft, setRouteDraft] = useState('/');
  const routeRef = useRef('/');
  useEffect(() => { routeRef.current = '/'; setRoute('/'); setRouteDraft('/'); }, [studio.project?.id]);
  const pages = useMemo(() => (codeProject ? [] : studio.files.filter(f => /\.html?$/i.test(f.path)).map(f => f.path)), [studio.files, codeProject]);

  // While the AI is writing, preview finished files as soon as each one is complete.
  const [liveFiles, setLiveFiles] = useState(null);
  useEffect(() => {
    if (!studio.busy || !studio.streamText) { setLiveFiles(null); return undefined; }
    const timer = setTimeout(() => {
      const { files } = parseReply(studio.streamText);
      if (!files.length) return;
      const merged = new Map(studio.files.map(f => [f.path, f]));
      for (const f of files) merged.set(f.path, { projectId: 'live', path: f.path, text: f.text, size: f.text.length, updated_at: `live-${f.text.length}` });
      setLiveFiles([...merged.values()]);
    }, 700);
    return () => clearTimeout(timer);
  }, [studio.busy, studio.streamText, studio.files]);
  const sourceFiles = liveFiles || studio.files;

  useEffect(() => { if (pages.length && !pages.includes(page)) setPage(pages.includes('index.html') ? 'index.html' : pages[0]); }, [pages, page]);
  useEffect(() => {
    let cancelled = false;
    setBuilding(true);
    const run = async () => {
      try {
        const result = sourceFiles.length ? await buildPreview(sourceFiles, page, { framework, route: routeRef.current }) : { html: emptyPage(''), missing: [] };
        if (!cancelled) { setHtml(result.html); setMissing(result.missing); setErrors([]); setRoutes(result.routes || []); }
      } catch (failure) { if (!cancelled) setHtml(emptyPage(`The preview could not be built: ${failure.message}`)); }
      finally { if (!cancelled) setBuilding(false); }
    };
    run();
    return () => { cancelled = true; };
  }, [sourceFiles, page, reloadKey, framework]);

  useEffect(() => {
    const listen = event => {
      if (!frame.current || event.source !== frame.current.contentWindow || event.data?.source !== 'code-preview') return;
      if (event.data.type === 'error') setErrors(previous => (previous.length >= 30 || previous.some(e => e.message === event.data.message) ? previous : [...previous, { message: String(event.data.message).slice(0, 800), where: event.data.where || '' }]));
      if (event.data.type === 'route') { const path = String(event.data.path || '/'); routeRef.current = path; setRoute(path); setRouteDraft(path); }
      if (event.data.type === 'navigate' && !codeProject) {
        const target = String(event.data.path || '');
        if (studio.files.some(f => f.path === target)) setPage(target);
        else studio.setNotice(`That link goes to "${target}", which is not in the project yet. Ask the AI to create it.`);
      }
      if (event.data.type === 'notice') studio.setNotice(String(event.data.message).slice(0, 200));
    };
    window.addEventListener('message', listen);
    return () => window.removeEventListener('message', listen);
  }, [studio, codeProject]);

  const openTab = useCallback(() => {
    const url = URL.createObjectURL(new Blob([standaloneDocument(html, studio.project?.name || 'Preview')], { type: 'text/html' }));
    window.open(url, '_blank', 'noopener');
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }, [html, studio.project]);

  const fixErrors = () => {
    const text = [...errors.map(e => `- ${e.message}${e.where ? ` (${e.where})` : ''}`), ...missing.map(m => `- Missing file referenced by ${page}: ${m}`)].join('\n');
    studio.send('Fix the errors and missing files reported by the preview.', { context: [{ kind: 'errors', title: `${errors.length + missing.length} problem${errors.length + missing.length === 1 ? '' : 's'} in ${page}`, text }], skipLinks: true, images: [] });
    setErrors([]);
  };
  const problems = errors.length + missing.length;
  const width = DEVICES[device].width;

  return <section className="code-preview" data-testid="code-preview">
    <div className="preview-toolbar">
      <div className="seg">
        <button type="button" className={tab === 'preview' ? 'on' : ''} onClick={() => setTab('preview')} data-testid="code-tab-preview"><Eye size={14} />Preview</button>
        <button type="button" className={tab === 'files' ? 'on' : ''} onClick={() => setTab('files')} data-testid="code-tab-files"><FileCode2 size={14} />Files<span className="count">{studio.files.length}</span></button>
      </div>
      {tab === 'preview' && <>
        {codeProject && <span className="framework-pill" title={FRAMEWORKS[framework].label}>{FRAMEWORKS[framework].short}</span>}
        {framework === 'next' && <form className="route-bar" onSubmit={e => { e.preventDefault(); const path = routeDraft.startsWith('/') ? routeDraft : `/${routeDraft}`; frame.current?.contentWindow?.postMessage({ source: 'code-host', type: 'go', path }, '*'); }}>
          <input value={routeDraft} onChange={e => setRouteDraft(e.target.value)} list="code-routes" aria-label="Route" title={`Current route: ${route}`} data-testid="code-route" />
          <datalist id="code-routes">{routes.map(r => <option key={r} value={r} />)}</datalist></form>}
        {pages.length > 1 && <select className="page-select" value={page} onChange={e => setPage(e.target.value)} aria-label="Page">{pages.map(p => <option key={p}>{p}</option>)}</select>}
        <div className="seg devices">{Object.entries(DEVICES).map(([id, d]) => <button type="button" key={id} className={device === id ? 'on' : ''} onClick={() => setDevice(id)} title={d.label} aria-label={d.label}><d.icon size={14} /></button>)}</div>
        <button type="button" className="ghost-icon" title="Reload preview" onClick={() => setReloadKey(k => k + 1)}><RotateCw size={15} /></button>
        <button type="button" className="ghost-icon" title="Open in a new tab" onClick={openTab} disabled={!studio.files.length}><ExternalLink size={15} /></button>
      </>}
      {tab === 'files' && <>
        <input ref={filePicker} type="file" multiple hidden onChange={e => { studio.uploadFiles(e.target.files); e.target.value = ''; }} />
        <input ref={folderPicker} type="file" multiple hidden webkitdirectory="" directory="" onChange={e => { studio.uploadFiles(e.target.files, { folder: true }); e.target.value = ''; }} />
        <button type="button" className="tool-button" onClick={() => filePicker.current?.click()} title="Upload files or a .zip"><Upload size={14} />Upload</button>
        <button type="button" className="tool-button" onClick={() => folderPicker.current?.click()} title="Import a whole folder"><FolderUp size={14} />Folder</button>
        <button type="button" className="tool-button" onClick={() => setGithubOpen(true)} disabled={studio.busy} title="Import a GitHub repository or folder" data-testid="files-github"><GitBranch size={14} />GitHub</button>
      </>}
      <span className="toolbar-spacer" />
      <div className="history-wrap">
        <button type="button" className="tool-button" onClick={() => setHistoryOpen(o => !o)} disabled={!studio.history.length} title="Version history" data-testid="code-history"><History size={14} />{studio.history.length}</button>
        {historyOpen && <div className="history-menu" onMouseLeave={() => setHistoryOpen(false)}>
          <div className="history-title">Restore an earlier version</div>
          {studio.history.map((h, i) => <button type="button" key={h.seq} disabled={studio.busy} onClick={() => { setHistoryOpen(false); studio.undo(i === 0 ? undefined : studio.history[i].seq); }}
            title={h.paths.join(', ')}>{i === 0 ? 'Undo: ' : 'Back to after: '}<b>{h.label}</b><small>{new Date(h.created_at).toLocaleString()} · {h.paths.length} file{h.paths.length === 1 ? '' : 's'}</small></button>)}
          <button type="button" className="history-clear" onClick={() => { if (window.confirm('Forget the undo history for this project? Files stay as they are.')) { studio.wipeHistory(); setHistoryOpen(false); } }}>Clear history to free space</button>
        </div>}
      </div>
      <button type="button" className="tool-button" onClick={studio.exportZip} disabled={!studio.files.length} title="Download the project as a .zip"><Download size={14} />Zip</button>
    </div>
    {tab === 'preview' ? <div className="preview-stage">
      <div className={`preview-frame-wrap${width ? ' device' : ''}`} style={width ? { width } : undefined}>
        <iframe ref={frame} key={reloadKey} title="Website preview" srcDoc={html} data-testid="code-preview-frame"
          sandbox="allow-scripts allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox allow-downloads allow-pointer-lock"
          allow="fullscreen; clipboard-write; autoplay; gamepad" />
      </div>
      {(building || liveFiles) && <div className="preview-badge"><Loader2 className="spin" size={12} />{liveFiles ? 'Live — AI is writing' : 'Building'}</div>}
      {problems > 0 && !studio.busy && <div className="preview-problems" data-testid="code-preview-errors">
        <AlertTriangle size={14} /><span title={[...errors.map(e => e.message), ...missing.map(m => `Missing: ${m}`)].join('\n')}>{problems} problem{problems === 1 ? '' : 's'}: {errors[0]?.message || `missing ${missing[0]}`}</span>
        {studio.key && <button type="button" onClick={fixErrors}><Wand2 size={13} />Fix with AI</button>}
        <button type="button" className="dismiss" onClick={() => { setErrors([]); setMissing([]); }} aria-label="Dismiss"><X size={13} /></button>
      </div>}
    </div> : <FilesPanel studio={studio} openPath={openPath} setOpenPath={setOpenPath} onPreview={path => { if (/\.html?$/i.test(path)) setPage(path); setTab('preview'); }} />}
    {githubOpen && <GitHubImport studio={studio} onClose={() => setGithubOpen(false)} />}
  </section>;
};
