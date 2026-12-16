import { useEffect, useRef, useState } from 'react';
import { BookOpen, Check, Download, GitBranch, KeyRound, Loader2, X } from 'lucide-react';
import { SUGGESTED_REPOS, parseGitHubUrl } from '../../lib/github';
import { formatBytes } from '../../lib/codeStore';

export const GitHubImport = ({ studio, onClose }) => {
  const [url, setUrl] = useState(''), [mode, setMode] = useState('import'), [target, setTarget] = useState(null);
  const [tokenOpen, setTokenOpen] = useState(false), [token, setToken] = useState(''), [working, setWorking] = useState(false);
  const abort = useRef(null);
  const source = parseGitHubUrl(url);
  const defaultTarget = source ? (studio.files.length ? `vendor/${source.repo}` : '') : '';
  const folder = target ?? defaultTarget;
  const progress = studio.importProgress;
  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => { const key = e => { if (e.key === 'Escape' && !working) onClose(); }; window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key); }, [onClose, working]);

  const run = async event => {
    event?.preventDefault();
    if (!source || working) return;
    setWorking(true);
    abort.current = new AbortController();
    const done = await studio.importForChat(source, { mode, target: mode === 'import' ? folder : undefined, signal: abort.current.signal });
    setWorking(false);
    if (done) onClose();
  };
  const phase = progress && (progress.phase === 'download' ? `Downloading ${formatBytes(progress.bytes || 0)}${progress.total ? ` · ${progress.files}/${progress.total} files` : ''}…`
    : progress.phase === 'unzip' ? `Unpacking ${formatBytes(progress.bytes || 0)}…` : `Saving ${progress.files}/${progress.total} files to this browser…`);

  return <div className="code-modal" role="dialog" aria-label="Import from GitHub" onClick={() => !working && onClose()}>
    <form className="code-modal-card narrow github-import" onClick={e => e.stopPropagation()} onSubmit={run} data-testid="github-import">
      <div className="code-modal-head"><strong><GitBranch size={15} /> Import from GitHub</strong><button type="button" className="ghost-icon" onClick={onClose} disabled={working} aria-label="Close"><X size={16} /></button></div>
      <div className="github-body">
        <label className="code-field"><span>Repository or folder link</span>
          <input autoFocus value={url} onChange={e => { setUrl(e.target.value); setTarget(null); }} placeholder="owner/repo or https://github.com/owner/repo/tree/main/folder" disabled={working} data-testid="github-url" />
        </label>
        {url && !source && <p className="github-hint warn">Paste a GitHub link like github.com/owner/repo.</p>}
        {source && <p className="github-hint"><b>{source.owner}/{source.repo}</b>{source.ref ? ` · ${source.ref}` : ' · default branch'}{source.path ? ` · folder ${source.path}` : ''}</p>}
        {!url && <div className="github-suggestions"><span>Try a game:</span>{SUGGESTED_REPOS.map(s => <button type="button" key={s.repo} title={s.note} onClick={() => setUrl(s.repo)}>{s.repo}</button>)}</div>}
        <div className="github-modes">
          <button type="button" className={mode === 'import' ? 'on' : ''} onClick={() => setMode('import')} data-testid="github-mode-import"><Download size={15} /><b>Copy into project</b><small>Files, sprites and sounds are saved in this browser so the preview can run them and the AI can change them.</small></button>
          <button type="button" className={mode === 'reference' ? 'on' : ''} onClick={() => setMode('reference')} data-testid="github-mode-reference"><BookOpen size={15} /><b>Let the AI read it</b><small>Attaches the file list, README and key code to your next message. The AI can still import parts of it.</small></button>
        </div>
        {mode === 'import' && <label className="code-field"><span>Put the files in</span>
          <input value={folder} onChange={e => setTarget(e.target.value)} placeholder="(project root)" disabled={working} data-testid="github-target" />
        </label>}
        <button type="button" className="link-button github-token-toggle" onClick={() => setTokenOpen(o => !o)}><KeyRound size={12} />{studio.githubToken ? 'GitHub token saved' : 'Private repository or rate limited? Add a GitHub token'}</button>
        {tokenOpen && <div className="github-token">
          {studio.githubToken ? <div className="key-saved"><Check size={14} /> Token saved in this browser (…{studio.githubToken.slice(-4)})<button type="button" className="link-button danger" onClick={() => studio.saveGithubToken('')}>Remove</button></div>
            : <div className="key-setup-row"><input type="password" autoComplete="off" value={token} onChange={e => setToken(e.target.value)} placeholder="github_pat_… (read-only access is enough)" aria-label="GitHub token" />
              <button type="button" disabled={!token.trim()} onClick={() => { studio.saveGithubToken(token); setToken(''); }}>Save</button></div>}
          <p className="github-hint">Create a fine-grained token with read-only "Contents" access at github.com/settings/tokens. It stays in this browser and is only sent to GitHub.</p>
        </div>}
        <p className="github-hint">Up to 150 MB per repository. node_modules, .git and lock files are skipped. Check each project's license before publishing it.</p>
      </div>
      <div className="font-footer">
        <span>{working ? <><Loader2 className="spin" size={13} /> {phase || 'Starting…'}</> : mode === 'import' ? `Copies into ${folder || 'the project root'}` : 'Attaches to your next message'}</span>
        {working && <button type="button" className="link-button" onClick={() => abort.current?.abort()}>Cancel</button>}
        <button type="submit" className="save-button" disabled={!source || working} data-testid="github-run">{mode === 'import' ? 'Import' : 'Attach'}</button>
      </div>
    </form>
  </div>;
};
