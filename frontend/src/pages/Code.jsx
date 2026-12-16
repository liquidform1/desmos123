import { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { CompanionNav } from '../components/Header';
import { useCodeStudio } from '../hooks/useCodeStudio';
import { CodeChat } from '../components/code/CodeChat';
import { PreviewPane } from '../components/code/PreviewPane';
import { BottomBar } from '../components/code/BottomBar';
import { CodeGate } from '../components/code/CodeGate';
import { CODE_LOCKED_EVENT, checkSession, getSession } from '../lib/codeAuth';
import '../code.css';

const SPLIT = 'code-studio-split';

export default function Code() {
  const [unlocked, setUnlocked] = useState(() => (getSession() ? null : false));
  useEffect(() => {
    let alive = true;
    if (getSession()) checkSession().then(ok => { if (alive) setUnlocked(ok); });
    const locked = () => setUnlocked(false);
    window.addEventListener(CODE_LOCKED_EVENT, locked);
    return () => { alive = false; window.removeEventListener(CODE_LOCKED_EVENT, locked); };
  }, []);
  if (unlocked === null) return <main className="companion-page code-page"><CompanionNav /><div className="code-loading"><Loader2 className="spin" />Checking sign-in…</div></main>;
  if (!unlocked) return <main className="companion-page code-page"><CompanionNav /><CodeGate onUnlock={() => setUnlocked(true)} /></main>;
  return <CodeWorkspace />;
}

function CodeWorkspace() {
  const studio = useCodeStudio();
  const [tab, setTab] = useState('preview'), [openPath, setOpenPath] = useState('');
  const [split, setSplit] = useState(() => { try { return Number(localStorage.getItem(SPLIT)) || 36; } catch { return 36; } });
  const layout = useRef(null), dragging = useRef(false);
  useEffect(() => { try { localStorage.setItem(SPLIT, String(split)); } catch { /* Storage blocked. */ } }, [split]);
  const startDrag = event => {
    event.preventDefault(); dragging.current = true; document.body.classList.add('code-resizing');
    const move = e => {
      if (!dragging.current || !layout.current) return;
      const box = layout.current.getBoundingClientRect();
      setSplit(Math.min(65, Math.max(24, ((e.clientX - box.left) / box.width) * 100)));
    };
    const up = () => { dragging.current = false; document.body.classList.remove('code-resizing'); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  };
  const openFile = path => { setOpenPath(path); setTab('files'); };
  return <main className="companion-page code-page" data-testid="code-page"><CompanionNav />
    {studio.loading ? <div className="code-loading"><Loader2 className="spin" />Opening your projects…</div> : <>
      <div className="code-layout" ref={layout} style={{ '--split': `${split}%` }}>
        <CodeChat studio={studio} onOpenFile={openFile} />
        <div className="code-divider" onPointerDown={startDrag} role="separator" aria-orientation="vertical" aria-label="Resize panels" tabIndex={0}
          onKeyDown={e => { if (e.key === 'ArrowLeft') setSplit(s => Math.max(24, s - 2)); if (e.key === 'ArrowRight') setSplit(s => Math.min(65, s + 2)); }} />
        <PreviewPane studio={studio} tab={tab} setTab={setTab} openPath={openPath} setOpenPath={setOpenPath} />
      </div>
      <BottomBar studio={studio} />
    </>}
  </main>;
}
