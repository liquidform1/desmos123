import { useEffect, useMemo, useRef, useState } from 'react';
import { Copy, Check, Eye, FilePlus2, FileText, FileImage, File, Pencil, Save, Trash2 } from 'lucide-react';
import { formatBytes } from '../../lib/codeStore';
import { copyText } from '../../lib/chatFormat';

const iconFor = file => (file.blob ? (file.type.startsWith('image/') ? FileImage : File) : FileText);

const BlobPreview = ({ file }) => {
  const url = useMemo(() => URL.createObjectURL(file.blob), [file.blob]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  if (file.type.startsWith('image/')) return <img className="asset-preview" src={url} alt={file.path} />;
  if (file.type.startsWith('video/')) return <video className="asset-preview" src={url} controls />;
  if (file.type.startsWith('audio/')) return <audio src={url} controls />;
  return <p className="asset-info">Binary file · {file.type} · {formatBytes(file.size)}. Reference it from your pages with the path <code>{file.path}</code>.</p>;
};

export const FilesPanel = ({ studio, openPath, setOpenPath, onPreview }) => {
  const files = studio.files;
  const current = files.find(f => f.path === openPath) || files.find(f => f.path === 'index.html') || files[0];
  const [draft, setDraft] = useState(''), [dirty, setDirty] = useState(false), [copied, setCopied] = useState(false);
  const editor = useRef(null);
  useEffect(() => { setDraft(current && !current.blob ? current.text || '' : ''); setDirty(false); }, [current?.path, current?.updated_at]); // eslint-disable-line react-hooks/exhaustive-deps
  const total = files.reduce((n, f) => n + f.size, 0);
  const save = async () => { if (current && dirty) { await studio.saveFile(current.path, draft); setDirty(false); } };
  const keyDown = event => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') { event.preventDefault(); save(); }
    if (event.key === 'Tab' && !event.shiftKey) {
      event.preventDefault();
      const el = event.currentTarget, start = el.selectionStart, end = el.selectionEnd;
      const next = `${draft.slice(0, start)}  ${draft.slice(end)}`;
      setDraft(next); setDirty(true);
      requestAnimationFrame(() => { el.selectionStart = el.selectionEnd = start + 2; });
    }
  };
  const create = async () => {
    const path = window.prompt('New file path (for example about.html, css/theme.css, data/items.json):');
    if (!path) return;
    const created = await studio.createFile(path);
    if (created) setOpenPath(created);
  };
  if (!files.length) return <div className="files-empty"><p>No files yet. Ask the AI to build something, or upload files, a folder, a .zip or a GitHub repository.</p>
    <button type="button" className="tool-button" onClick={create}><FilePlus2 size={14} />New file</button></div>;
  return <div className="files-panel" data-testid="code-files">
    <aside className="file-list">
      <div className="file-list-head"><span>{files.length} files · {formatBytes(total)}</span><button type="button" className="ghost-icon" title="New file" onClick={create}><FilePlus2 size={15} /></button></div>
      <div className="file-items">{files.map(f => { const Icon = iconFor(f); return <button type="button" key={f.path} className={`file-item${current?.path === f.path ? ' on' : ''}`}
        onClick={() => { if (dirty && !window.confirm('Discard unsaved changes?')) return; setOpenPath(f.path); }} title={`${f.path} · ${formatBytes(f.size)}`}>
        <Icon size={13} /><span>{f.path}</span><small>{formatBytes(f.size)}</small></button>; })}</div>
    </aside>
    {current && <div className="file-editor">
      <div className="file-editor-head">
        <strong title={current.path}>{current.path}{dirty ? ' •' : ''}</strong>
        {!current.blob && <button type="button" className="tool-button" onClick={async () => { if (await copyText(draft)) { setCopied(true); setTimeout(() => setCopied(false), 1500); } }}>{copied ? <Check size={13} /> : <Copy size={13} />}{copied ? 'Copied' : 'Copy'}</button>}
        {/\.html?$/i.test(current.path) && <button type="button" className="tool-button" onClick={() => onPreview(current.path)}><Eye size={13} />Preview</button>}
        <button type="button" className="ghost-icon" title="Rename or move" onClick={() => { const to = window.prompt('Rename or move to:', current.path); if (to) studio.renameFile(current.path, to).then(() => setOpenPath(to)); }}><Pencil size={14} /></button>
        <button type="button" className="ghost-icon danger" title="Delete file" onClick={() => { if (window.confirm(`Delete ${current.path}?`)) studio.deleteFile(current.path); }}><Trash2 size={14} /></button>
        {!current.blob && <button type="button" className="save-button" disabled={!dirty} onClick={save} title="Save (Ctrl/Cmd+S)"><Save size={13} />Save</button>}
      </div>
      {current.blob ? <div className="asset-pane"><BlobPreview file={current} /></div>
        : <textarea ref={editor} className="code-editor" spellCheck={false} value={draft} onKeyDown={keyDown} aria-label={`Edit ${current.path}`}
          onChange={e => { setDraft(e.target.value); setDirty(true); }} data-testid="code-editor" />}
    </div>}
  </div>;
};
