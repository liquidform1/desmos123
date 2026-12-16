import { useCallback, useEffect, useRef, useState } from 'react';
import { codeApi } from '../lib/codeAuth';
import { applyChanges, cleanPath, clearHistory, createProject, deleteProject, getProject, isTextPath, listFiles, listHistory, listProjects,
  mimeFor, requestPersistence, saveProject, storageInfo, undoTo } from '../lib/codeStore';
import { checkKey, clearKey, defaultModel, getKey, listModels, saveModel, setKey as storeKey, streamChat } from '../lib/openrouter';
import { buildRequest, parseReply, proseForDisplay } from '../lib/codeProtocol';
import { MAX_IMAGES, imageFiles, imageToDataUrl } from '../lib/chatImages';
import { createZip, downloadBlob, readZip } from '../lib/zip';
import { DEPLOY_TARGETS } from '../lib/deployTargets';
import { copyText } from '../lib/chatFormat';
import { detectFramework } from '../lib/frameworkBuilder';
import { FRAMEWORKS, starterFiles } from '../lib/starters';
import { GITHUB_URLS, fetchRepository, getGitHubToken, parseGitHubUrl, repositorySummary, setGitHubToken } from '../lib/github';

const effectiveFramework = (files, project) => {
  const detected = detectFramework(files);
  return files.length && detected !== 'static' ? detected : (project?.framework || detected);
};

const LAST = 'code-studio-last-project';
const readLast = () => { try { return localStorage.getItem(LAST); } catch { return null; } };
const writeLast = id => { try { if (id) localStorage.setItem(LAST, id); else localStorage.removeItem(LAST); } catch { /* Storage blocked. */ } };
const slug = name => (name || 'site').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'site';
const URLS = /\bhttps?:\/\/[^\s<>()"'`\]]+[^\s<>()"'`\].,;:!?]/g;

function pageContext(page) {
  const lines = [`URL: ${page.url}`, page.description && `Description: ${page.description}`,
    page.headings?.length && `Headings:\n${page.headings.join('\n')}`, `Text:\n${page.text}`,
    page.links?.length && `Links:\n${page.links.slice(0, 25).map(l => `- ${l.text}: ${l.href}`).join('\n')}`,
    page.images?.length && `Images:\n${page.images.slice(0, 12).map(i => `- ${i.src}${i.alt ? ` (${i.alt})` : ''}`).join('\n')}`];
  return lines.filter(Boolean).join('\n\n').slice(0, 24000);
}

export const useCodeStudio = () => {
  const [key, setKeyState] = useState(getKey), [keyInfo, setKeyInfo] = useState(null);
  const [models, setModels] = useState([]), [model, setModelState] = useState(''), [modelsError, setModelsError] = useState('');
  const [projects, setProjects] = useState([]), [project, setProject] = useState(null);
  const [files, setFiles] = useState([]), [history, setHistory] = useState([]);
  const [busy, setBusy] = useState(false), [status, setStatus] = useState(''), [streamText, setStreamText] = useState('');
  const [error, setError] = useState(''), [notice, setNotice] = useState('');
  const [attachments, setAttachments] = useState([]), [context, setContext] = useState([]);
  const [webSearch, setWebSearch] = useState(false), [readLinks, setReadLinks] = useState(true);
  const [storage, setStorage] = useState(null), [loading, setLoading] = useState(true);
  const [deployInfo, setDeployInfo] = useState(null);
  const [githubToken, setGithubTokenState] = useState(getGitHubToken), [importProgress, setImportProgress] = useState(null);
  const projectRef = useRef(null), abortRef = useRef(null), busyRef = useRef(false), mounted = useRef(true);
  projectRef.current = project;

  const refreshStorage = useCallback(async () => { const info = await storageInfo(); if (mounted.current) setStorage(info); }, []);
  const refreshProject = useCallback(async id => {
    if (!id) { setFiles([]); setHistory([]); return; }
    const [nextFiles, nextHistory] = await Promise.all([listFiles(id), listHistory(id)]);
    if (mounted.current && projectRef.current?.id === id) { setFiles(nextFiles); setHistory(nextHistory); }
    refreshStorage();
  }, [refreshStorage]);
  const refreshProjects = useCallback(async () => { const list = await listProjects(); if (mounted.current) setProjects(list); return list; }, []);

  const openProject = useCallback(async id => {
    if (busyRef.current) return;
    const next = id ? await getProject(id) : null;
    projectRef.current = next; setProject(next); setError(''); setContext([]); setAttachments([]);
    writeLast(next?.id);
    await refreshProject(next?.id);
  }, [refreshProject]);

  const loadModels = useCallback(async () => {
    setModelsError('');
    try {
      const list = await listModels();
      if (!mounted.current) return;
      setModels(list);
      setModelState(previous => (previous && list.some(m => m.id === previous) ? previous : defaultModel(list)));
    } catch (failure) { if (mounted.current) setModelsError(failure.message); }
  }, []);

  useEffect(() => {
    mounted.current = true;
    (async () => {
      try {
        const list = await refreshProjects();
        const last = readLast();
        await openProject(list.some(p => p.id === last) ? last : list[0]?.id);
      } catch { setError('Browser storage is unavailable. Allow site data (and leave private browsing) to save projects.'); }
      finally { if (mounted.current) setLoading(false); }
    })();
    loadModels(); refreshStorage();
    return () => { mounted.current = false; abortRef.current?.abort(); };
  }, [refreshProjects, openProject, loadModels, refreshStorage]);

  const setModel = id => { setModelState(id); if (models.some(m => m.id === id)) saveModel(id); };
  const saveKey = async value => {
    const trimmed = value.trim();
    if (!trimmed) return false;
    setError('');
    try { const info = await checkKey(trimmed); storeKey(trimmed); setKeyState(trimmed); setKeyInfo(info); return true; }
    catch (failure) { setError(failure.message); return false; }
  };
  const removeKey = () => { clearKey(); setKeyState(''); setKeyInfo(null); };

  const ensureProject = async name => {
    if (projectRef.current) return projectRef.current;
    const created = await createProject(name || 'Untitled site');
    projectRef.current = created; setProject(created); writeLast(created.id);
    requestPersistence().then(refreshStorage);
    await refreshProjects();
    return created;
  };
  const newProject = async () => {
    if (busyRef.current) return;
    const created = await createProject('Untitled site');
    requestPersistence().then(refreshStorage);
    await refreshProjects(); await openProject(created.id);
  };
  const renameProject = async name => {
    const current = projectRef.current;
    if (!current || !name.trim()) return;
    const saved = await saveProject({ ...current, name: name.trim().slice(0, 80) });
    projectRef.current = saved; setProject(saved); refreshProjects();
  };
  const removeProject = async () => {
    const current = projectRef.current;
    if (!current || busyRef.current) return;
    await deleteProject(current.id);
    const list = await refreshProjects();
    await openProject(list[0]?.id);
  };

  const addImages = async list => {
    const chosen = imageFiles(list);
    if (!chosen.length) return;
    const room = MAX_IMAGES - attachments.length;
    if (room <= 0) { setError(`Attach up to ${MAX_IMAGES} images per message.`); return; }
    const added = [];
    for (const file of chosen.slice(0, room)) {
      try { added.push({ id: crypto.randomUUID(), url: await imageToDataUrl(file), name: file.name || 'image' }); }
      catch (failure) { setError(failure.message); }
    }
    setAttachments(previous => [...previous, ...added].slice(0, MAX_IMAGES));
  };
  const framework = effectiveFramework(files, project);
  // Switching an empty project writes a starter; a project with files returns 'convert' so the UI can ask the AI.
  const setFramework = async next => {
    if (busyRef.current || !FRAMEWORKS[next]) return null;
    setError('');
    try {
      const base = await ensureProject(`New ${FRAMEWORKS[next].short} site`);
      const saved = await saveProject({ ...base, framework: next });
      projectRef.current = saved; setProject(saved);
      const current = await listFiles(saved.id);
      if (!current.length && next !== 'static') {
        await applyChanges(saved.id, starterFiles(next, saved.name), `Start ${FRAMEWORKS[next].label} project`);
        setNotice(`Started a ${FRAMEWORKS[next].label} project. Describe what you want to build.`);
      }
      await refreshProject(saved.id); refreshProjects();
      return current.length && detectFramework(current) !== next ? 'convert' : 'ok';
    } catch (failure) { setError(failure.message); return null; }
  };
  const removeImage = id => setAttachments(previous => previous.filter(a => a.id !== id));
  const removeContext = id => setContext(previous => previous.filter(c => c.id !== id));
  const addContext = item => setContext(previous => [...previous.filter(c => !(c.kind === item.kind && c.title === item.title)), { id: crypto.randomUUID(), ...item }]);

  const persistMessages = async (base, messages) => {
    const saved = await saveProject({ ...base, messages });
    if (projectRef.current?.id === saved.id) { projectRef.current = saved; setProject(saved); }
    return saved;
  };

  const saveGithubToken = value => { setGitHubToken(value.trim()); setGithubTokenState(value.trim()); };

  // Copies a repository (or one folder) into the project, or reads it for the AI (mode 'reference').
  const importRepository = async (input, { mode = 'import', target, signal } = {}) => {
    const source = typeof input === 'string' ? parseGitHubUrl(input) : input;
    if (!source) throw new Error('Enter a GitHub repository such as owner/repo or a github.com link.');
    setImportProgress({ label: source.label, phase: 'download', bytes: 0 });
    try {
      const result = await fetchRepository(source, { token: githubToken, signal, onProgress: p => setImportProgress({ label: source.label, ...p }) });
      if (mode === 'reference') return { source, result, summary: repositorySummary(source, result) };
      const base = await ensureProject(source.repo);
      const current = await listFiles(base.id);
      const folder = target !== undefined && target !== null ? cleanPath(target) : (current.length ? `vendor/${cleanPath(source.repo)}` : '');
      const changes = result.files.map(f => ({ ...f, path: cleanPath(folder ? `${folder}/${f.path}` : f.path) })).filter(c => c.path);
      const big = changes.length > 300 || result.meta.bytes > 30 * 1024 * 1024;
      for (let i = 0; i < changes.length; i += 250) {
        setImportProgress({ label: source.label, phase: 'save', files: Math.min(i + 250, changes.length), total: changes.length, bytes: result.meta.bytes });
        await applyChanges(base.id, changes.slice(i, i + 250), `Imported ${source.label}${changes.length > 250 ? ` (${i / 250 + 1}/${Math.ceil(changes.length / 250)})` : ''}`, { history: !big });
      }
      await refreshProject(base.id); refreshProjects();
      return { source, result, folder, big, summary: repositorySummary(source, result, { importedTo: folder, includeCode: false, budget: 16000 }) };
    } finally { if (mounted.current) setImportProgress(null); }
  };
  const importForChat = async (input, options) => {
    setError('');
    try {
      const done = await importRepository(input, options);
      const { source, result, folder } = done;
      addContext({ kind: 'repo', title: `GitHub: ${source.owner}/${source.repo}${source.path ? `/${source.path}` : ''}${options?.mode === 'reference' ? '' : ' (imported)'}`, url: `https://github.com/${source.owner}/${source.repo}`, text: done.summary });
      if (options?.mode !== 'reference') setNotice(`Imported ${result.meta.count} files from ${source.owner}/${source.repo} into ${folder || 'the project root'}${result.meta.license ? ` · License: ${result.meta.license}` : ''}${done.big ? ' · Too large for undo history' : ''}.`);
      return done;
    } catch (failure) { if (failure.name !== 'AbortError') setError(failure.message); return null; }
  };

  // Sends a request to the model and applies the files it writes. Returns true when files changed.
  const send = async (text, options = {}) => {
    const request = (text || '').trim();
    if (busyRef.current || (!request && !attachments.length)) return null;
    if (!key) { setError('Add your OpenRouter API key to start building.'); return null; }
    const modelInfo = models.find(m => m.id === model) || { id: model, context: 64000, images: true };
    if (!model) { setError('Choose a model first.'); return null; }
    if (attachments.length && models.length && !modelInfo.images) { setError('This model cannot read images. Pick a model marked "vision", or remove the images.'); return null; }
    busyRef.current = true; setBusy(true); setError(''); setNotice(''); setStreamText('');
    let followUp = null, outcome = false;
    const images = options.images ?? attachments.map(a => a.url);
    let base = await ensureProject(request.slice(0, 48) || 'Image to site');
    if (!base.messages.length && base.name === 'Untitled site' && request) base = await saveProject({ ...base, name: request.replace(/\s+/g, ' ').slice(0, 48) });
    const extra = [...(options.skipPending ? [] : context), ...(options.context || [])];
    try {
      if (readLinks && !options.skipLinks) {
        for (const link of [...new Set(request.match(GITHUB_URLS) || [])].slice(0, 2)) {
          const source = parseGitHubUrl(link);
          if (!source) continue;
          setStatus(`Reading GitHub ${source.owner}/${source.repo}…`);
          try { const { summary } = await importRepository(source, { mode: 'reference' }); extra.push({ kind: 'repo', title: `GitHub: ${source.owner}/${source.repo}`, url: `https://github.com/${source.owner}/${source.repo}`, text: summary }); }
          catch (failure) { extra.push({ kind: 'note', title: `Could not read ${source.label}`, text: failure.message }); }
        }
        for (const url of [...new Set(request.match(URLS) || [])].filter(u => !/^https?:\/\/(www\.)?github\.com\//i.test(u)).slice(0, 3)) {
          setStatus(`Reading ${new URL(url).hostname}…`);
          try { const page = await codeApi('/code/fetch', { method: 'POST', body: JSON.stringify({ url }) }); extra.push({ kind: 'page', title: page.title, url: page.url, text: pageContext(page) }); }
          catch (failure) { extra.push({ kind: 'note', title: `Could not read ${url}`, text: failure.message }); }
        }
      }
      const userMessage = { role: 'user', content: options.display ?? request, images, created_at: new Date().toISOString(),
        context: extra.map(({ kind, title, url }) => ({ kind, title, url })) };
      base = await persistMessages(base, [...base.messages, userMessage]);
      if (!options.images) setAttachments([]);
      if (!options.skipPending) setContext([]);
      setStatus(webSearch ? 'Searching the web and thinking…' : 'Thinking…');
      const projectFiles = await listFiles(base.id);
      const messages = buildRequest({ files: projectFiles, messages: base.messages.slice(0, -1), text: request, images, context: extra, model: modelInfo, framework: effectiveFramework(projectFiles, base) });
      abortRef.current = new AbortController();
      // Leave room for the reply inside the model's context window.
      const promptTokens = Math.ceil(JSON.stringify(messages).length / 3.2);
      const room = Math.floor((modelInfo.context || 64000) - promptTokens - 1000);
      if (room < 2000) throw new Error('This project is too large for the selected model\'s context window. Pick a model with a bigger context, or remove large files.');
      const maxTokens = Math.min(room, modelInfo.maxOutput || 32000, 64000);
      let last = 0, timer = null;
      const result = await streamChat({ key, model, messages, web: webSearch, signal: abortRef.current.signal,
        maxTokens,
        onDelta: value => {
          setStatus('Writing…');
          const now = Date.now();
          clearTimeout(timer);
          if (now - last > 90) { last = now; setStreamText(value); } else timer = setTimeout(() => setStreamText(value), 100);
        } });
      clearTimeout(timer);
      const parsed = parseReply(result.text);
      const existing = new Set(projectFiles.map(f => f.path));
      const changes = [...parsed.files.map(f => ({ path: f.path, text: f.text })), ...parsed.deletes.map(path => ({ path, delete: true }))];
      if (parsed.partial?.text.trim()) changes.push({ path: parsed.partial.path, text: parsed.partial.text });
      const seq = await applyChanges(base.id, changes, options.label || request.slice(0, 80) || 'AI change');
      // Repositories the AI asked for.
      const imported = [], importNotes = [];
      for (const item of parsed.imports.slice(0, 3)) {
        const source = parseGitHubUrl(item.source);
        if (!source) { importNotes.push({ kind: 'note', title: `Could not import ${item.source}`, text: 'Not a GitHub repository reference.' }); continue; }
        setStatus(`Importing ${source.label}…`);
        try {
          const done = await importRepository(source, { target: item.target || `vendor/${source.repo}` });
          imported.push({ label: source.label, folder: done.folder, count: done.result.meta.count, license: done.result.meta.license });
          importNotes.push({ kind: 'repo', title: `GitHub: ${source.label} (imported)`, url: `https://github.com/${source.owner}/${source.repo}`, text: done.summary });
        } catch (failure) {
          importNotes.push({ kind: 'note', title: `Import of ${source.label} failed`, text: failure.message });
        }
      }
      const changed = changes.map(c => ({ path: c.path, status: c.delete ? 'deleted' : existing.has(c.path) ? 'edited' : 'new' }));
      const truncated = result.finish === 'length' || !!parsed.partial;
      const prose = proseForDisplay(parsed.prose);
      await persistMessages(base, [...base.messages, { role: 'assistant', content: prose || (changes.length ? 'Updated the project.' : result.text.trim() || 'The model returned an empty reply.'),
        files: changed, imports: imported, importErrors: importNotes.filter(n => n.kind === 'note').map(n => `${n.title}: ${n.text}`), seq, model, truncated, citations: result.citations.slice(0, 8), created_at: new Date().toISOString() }]);
      if (parsed.imports.length && !options.autoContinued && (!parsed.files.length || importNotes.some(n => n.kind === 'note'))) {
        followUp = { text: `The repositories you asked for were ${imported.length ? 'imported' : 'not imported'} (details attached). Continue with my request: ${options.display ?? request}`,
          options: { display: 'Continue with the imported repository', skipLinks: true, skipPending: true, images: [], context: importNotes, autoContinued: true } };
      }
      if (truncated) setNotice('The reply was cut off before it finished. Send "continue" to let the AI finish the remaining files.');
      await refreshProject(base.id); refreshProjects();
      outcome = changes.length > 0 || imported.length > 0;
    } catch (failure) {
      const stopped = failure.name === 'AbortError';
      const message = stopped ? 'Stopped.' : failure.name === 'StorageLimitError' ? failure.message : failure.message || 'Something went wrong.';
      const latest = projectRef.current || base;
      try { await persistMessages(latest, [...latest.messages, { role: 'assistant', content: message, error: !stopped, created_at: new Date().toISOString() }]); } catch { /* Storage may be full. */ }
      if (!stopped) setError(message);
      outcome = false;
    } finally {
      busyRef.current = false; abortRef.current = null;
      if (mounted.current) { setBusy(false); setStatus(''); setStreamText(''); }
    }
    if (followUp && mounted.current) return (await send(followUp.text, followUp.options)) || outcome;
    return outcome;
  };
  const stop = () => abortRef.current?.abort();

  const change = async (changes, label) => {
    setError('');
    try {
      const target = await ensureProject('Untitled site');
      await applyChanges(target.id, changes, label);
      await refreshProject(target.id);
      return true;
    } catch (failure) { setError(failure.message); return false; }
  };
  const saveFile = (path, text) => change([{ path, text }], `Edited ${path}`);
  const createFile = path => { const clean = cleanPath(path); return clean ? change([{ path: clean, text: '' }], `Created ${clean}`).then(() => clean) : null; };
  const deleteFile = path => change([{ path, delete: true }], `Deleted ${path}`);
  const renameFile = async (from, to) => {
    const record = files.find(f => f.path === from), clean = cleanPath(to);
    if (!record || !clean || clean === from) return;
    await change([record.blob ? { path: clean, blob: record.blob, type: record.type } : { path: clean, text: record.text }, { path: from, delete: true }], `Renamed ${from} → ${clean}`);
  };

  const uploadFiles = async (list, { folder = false } = {}) => {
    const chosen = Array.from(list || []);
    if (!chosen.length) return;
    setStatus('Importing files…');
    try {
      const changes = [];
      for (const file of chosen) {
        if (/\.zip$/i.test(file.name)) {
          for (const entry of await readZip(file)) {
            const path = cleanPath(entry.path);
            if (!path) continue;
            changes.push(isTextPath(path) ? { path, text: new TextDecoder().decode(entry.data) } : { path, blob: new Blob([entry.data], { type: mimeFor(path) }), type: mimeFor(path) });
          }
          continue;
        }
        const relative = folder && file.webkitRelativePath ? file.webkitRelativePath.split('/').slice(1).join('/') : '';
        const path = cleanPath(relative || (isTextPath(file.name) && !/^image\//.test(file.type) ? file.name : `assets/${file.name}`));
        if (!path) continue;
        changes.push(isTextPath(path) && file.size < 20_000_000 ? { path, text: await file.text() } : { path, blob: file, type: file.type || mimeFor(path) });
      }
      if (await change(changes, `Uploaded ${changes.length} file${changes.length === 1 ? '' : 's'}`)) setNotice(`Added ${changes.length} file${changes.length === 1 ? '' : 's'} to the project.`);
    } catch (failure) { setError(failure.message); }
    finally { setStatus(''); }
  };

  const undo = async seq => {
    const current = projectRef.current;
    if (!current || busyRef.current) return;
    const count = await undoTo(current.id, seq);
    await refreshProject(current.id);
    setNotice(count ? `Undid ${count} change${count === 1 ? '' : 's'}.` : 'Nothing to undo.');
  };
  const wipeHistory = async () => { const current = projectRef.current; if (current) { await clearHistory(current.id); await refreshProject(current.id); } };

  const zipProject = async extraFiles => {
    const current = projectRef.current;
    const records = current ? await listFiles(current.id) : [];
    if (!records.length) throw new Error('The project is empty.');
    const entries = records.map(f => ({ path: f.path, data: f.blob || f.text || '' }));
    for (const extra of extraFiles || []) if (!records.some(f => f.path === extra.path)) entries.push(extra);
    return createZip(entries);
  };
  const exportZip = async () => {
    try { downloadBlob(await zipProject(), `${slug(projectRef.current?.name)}.zip`); }
    catch (failure) { setError(failure.message); }
  };

  const copyStyles = async url => {
    setError('');
    const data = await codeApi('/code/styles', { method: 'POST', body: JSON.stringify({ url }) });
    const copied = await copyText(data.guide);
    addContext({ kind: 'style', title: `Styles from ${new URL(data.url).hostname}`, url: data.url, text: data.guide });
    return { ...data, copied };
  };

  const deploy = async id => {
    const target = DEPLOY_TARGETS[id];
    if (!target || busyRef.current) return;
    if (!projectRef.current || !files.length) { setError('Build something first, then export it.'); return; }
    const kind = effectiveFramework(files, projectRef.current);
    let adapted = false;
    if (key && model) adapted = !!await send(target.prompt(kind), { display: `Make this site ready to deploy on ${target.label}.`, skipLinks: true, skipPending: true, images: [], label: `Prepare for ${target.label}` });
    try {
      const current = projectRef.current;
      const configPath = target.configPath(kind);
      await applyChanges(current.id, [{ path: configPath, text: target.config(current.name, kind) }], `Add ${configPath}`);
      await refreshProject(current.id);
      downloadBlob(await zipProject(), `${slug(current.name)}-${id}.zip`);
      setDeployInfo({ id, adapted, aiSkipped: !key || !model, framework: kind });
    } catch (failure) { setError(failure.message); }
  };

  return { key, keyInfo, saveKey, removeKey, models, model, setModel, modelsError, loadModels,
    projects, project, files, history, loading, busy, status, streamText, error, setError, notice, setNotice,
    attachments, addImages, removeImage, context, addContext, removeContext, webSearch, setWebSearch, readLinks, setReadLinks,
    storage, refreshStorage, deployInfo, setDeployInfo,
    githubToken, saveGithubToken, importProgress, importForChat,
    framework, setFramework, newProject, openProject, renameProject, removeProject, send, stop,
    saveFile, createFile, deleteFile, renameFile, uploadFiles, undo, wipeHistory, exportZip, copyStyles, deploy };
};
