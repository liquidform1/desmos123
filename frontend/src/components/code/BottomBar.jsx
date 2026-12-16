import { useState } from 'react';
import { Check, Database, ExternalLink, Loader2, Palette, Rocket, X } from 'lucide-react';
import { formatBytes } from '../../lib/codeStore';
import { DEPLOY_TARGETS } from '../../lib/deployTargets';
import { Markdown } from '../chat/ChatMessage';

export const BottomBar = ({ studio }) => {
  const [url, setUrl] = useState(''), [working, setWorking] = useState(false), [result, setResult] = useState(null), [message, setMessage] = useState('');
  const copy = async event => {
    event.preventDefault();
    if (!url.trim()) return;
    setWorking(true); setMessage('');
    try {
      const data = await studio.copyStyles(url.trim());
      setResult(data);
      setMessage(data.copied ? 'Style guide copied and attached to your next message.' : 'Style guide attached to your next message.');
    } catch (failure) { setMessage(failure.message); setResult(null); }
    finally { setWorking(false); }
  };
  const storage = studio.storage;
  const percent = storage ? Math.min(100, (storage.usage / storage.cap) * 100) : 0;
  const deploying = studio.busy;
  const info = studio.deployInfo && DEPLOY_TARGETS[studio.deployInfo.id];
  return <>
    <footer className="code-bottom" data-testid="code-bottom-bar">
      <form className="styles-form" onSubmit={copy}>
        <Palette size={15} className="styles-icon" />
        <input type="text" inputMode="url" value={url} onChange={e => setUrl(e.target.value)} placeholder="Paste any website URL to copy its style…" aria-label="Website to copy styles from" data-testid="code-styles-url" />
        <button type="submit" disabled={!url.trim() || working} data-testid="code-copy-styles">{working ? <Loader2 className="spin" size={14} /> : <Palette size={14} />}Copy website styles</button>
        {message && <span className="styles-message" title={message}>{result && <Check size={13} />}{message}{result && <button type="button" className="link-button" onClick={() => setResult(r => ({ ...r, open: true }))}>View</button>}</span>}
      </form>
      <div className="deploy-buttons">
        <span className="deploy-label"><Rocket size={14} />Export to</span>
        {Object.entries(DEPLOY_TARGETS).map(([id, target]) => <button type="button" key={id} className={`deploy-button ${id}`} disabled={deploying || !studio.files.length}
          onClick={() => studio.deploy(id)} title={`AI adapts the ${studio.framework === 'static' ? 'site' : studio.framework === 'next' ? 'Next.js app' : 'React app'} for ${target.label}, adds ${target.configPath(studio.framework)} and downloads a ready-to-deploy zip`} data-testid={`code-deploy-${id}`}>{target.label}</button>)}
      </div>
      <div className="storage-meter" title={storage ? `${formatBytes(storage.usage)} used of the ${formatBytes(storage.cap)} limit${storage.quota ? ` (browser allows ${formatBytes(storage.quota)})` : ''}. ${storage.persisted ? 'Protected from automatic clean-up.' : 'The browser may clear it if space runs low.'}` : ''}>
        <Database size={13} /><span>{storage ? `${formatBytes(storage.usage)} / ${formatBytes(storage.cap)}` : '…'}</span>
        <div className="meter"><i style={{ width: `${percent}%` }} /></div><small>Saved in this browser</small>
      </div>
    </footer>
    {result?.open && <div className="code-modal" role="dialog" aria-label="Style guide" onClick={() => setResult(r => ({ ...r, open: false }))}>
      <div className="code-modal-card" onClick={e => e.stopPropagation()}>
        <div className="code-modal-head"><strong>Style guide · {new URL(result.url).hostname}</strong><button type="button" className="ghost-icon" onClick={() => setResult(r => ({ ...r, open: false }))} aria-label="Close"><X size={16} /></button></div>
        {!!result.styles?.colors?.most_used?.length && <div className="swatches">{result.styles.colors.most_used.slice(0, 16).map(c => <span key={c} style={{ background: c }} title={c} />)}</div>}
        <div className="markdown-content code-modal-body"><Markdown text={result.guide} index="styles" /></div>
      </div>
    </div>}
    {info && <div className="code-modal" role="dialog" aria-label={`Deploy to ${info.label}`} onClick={() => studio.setDeployInfo(null)}>
      <div className="code-modal-card narrow" onClick={e => e.stopPropagation()}>
        <div className="code-modal-head"><strong>Ready for {info.label}</strong><button type="button" className="ghost-icon" onClick={() => studio.setDeployInfo(null)} aria-label="Close"><X size={16} /></button></div>
        <p className="deploy-summary">{studio.deployInfo.adapted ? `The AI adapted the site for ${info.label}` : studio.deployInfo.aiSkipped ? 'Add an OpenRouter key to let the AI adapt the code. The config was still added' : 'No code changes were needed'}, <code>{info.configPath(studio.deployInfo.framework)}</code> was added, and a zip was downloaded.</p>
        <ol className="deploy-steps">{info.steps(studio.deployInfo.framework).map(step => <li key={step}>{step}</li>)}</ol>
        <a className="deploy-open" href={info.url(studio.deployInfo.framework)} target="_blank" rel="noopener noreferrer">Open {info.label}<ExternalLink size={13} /></a>
      </div>
    </div>}
  </>;
};
