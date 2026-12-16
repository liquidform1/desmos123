import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Search, Type, X } from 'lucide-react';
import { FONT_CATEGORIES, FONT_COUNT, FONT_PAIRINGS, allFonts, fontCssUrl, isFontshare } from '../../lib/fonts';

const loaded = new Set();
function loadFont(name) {
  if (loaded.has(name)) return;
  loaded.add(name);
  const link = document.createElement('link');
  link.rel = 'stylesheet'; link.href = fontCssUrl(name); link.dataset.fontPreview = name;
  document.head.appendChild(link);
}

const Row = ({ font, sample, selected, toggle }) => {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const seen = new IntersectionObserver(entries => { if (entries.some(e => e.isIntersecting)) { loadFont(font.name); seen.disconnect(); } }, { rootMargin: '200px' });
    seen.observe(el);
    return () => seen.disconnect();
  }, [font.name]);
  return <button type="button" ref={ref} className={`font-row${selected ? ' on' : ''}`} onClick={() => toggle(font.name)} data-testid="font-row">
    <span className="font-meta"><b>{font.name}</b><small>{FONT_CATEGORIES[font.category]}{font.source === 'fontshare' ? ' · Fontshare' : ''}</small></span>
    <span className="font-sample" style={{ fontFamily: `'${font.name}', system-ui` }}>{sample || font.name}</span>
    {selected && <Check size={15} className="font-check" />}
  </button>;
};

export const FontPicker = ({ onClose, onUse }) => {
  const fonts = useMemo(allFonts, []);
  const [query, setQuery] = useState(''), [category, setCategory] = useState('all'), [sample, setSample] = useState('The quick brown fox jumps');
  const [selected, setSelected] = useState([]), [limit, setLimit] = useState(60);
  useEffect(() => { setLimit(60); }, [query, category]);
  useEffect(() => { const key = e => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key); }, [onClose]);
  const shown = fonts.filter(f => (category === 'all' || (category === 'fontshare' ? f.source === 'fontshare' : f.category === category)) && f.name.toLowerCase().includes(query.trim().toLowerCase()));
  const toggle = name => setSelected(list => (list.includes(name) ? list.filter(n => n !== name) : [...list, name].slice(-4)));
  const use = () => {
    if (!selected.length) return;
    const roles = selected.length === 1 ? [`${selected[0]} for headings and body`] : selected.map((n, i) => `${n}${i === 0 ? ' — headings' : i === 1 ? ' — body text' : ' — accents/labels'}`);
    onUse({ kind: 'fonts', title: `Fonts: ${selected.join(' + ')}`, text: `Use these fonts:\n${roles.map(r => `- ${r}`).join('\n')}\nLoad them from ${selected.some(isFontshare) ? 'Google Fonts / Fontshare' : 'Google Fonts'} as described in the font rules, with sensible fallbacks.` });
    onClose();
  };
  return <div className="code-modal" role="dialog" aria-label="Font library" onClick={onClose}>
    <div className="code-modal-card font-picker" onClick={e => e.stopPropagation()}>
      <div className="code-modal-head"><strong><Type size={15} /> Font library · {FONT_COUNT} free fonts</strong><button type="button" className="ghost-icon" onClick={onClose} aria-label="Close"><X size={16} /></button></div>
      <div className="font-controls">
        <label className="font-search"><Search size={14} /><input autoFocus value={query} onChange={e => setQuery(e.target.value)} placeholder="Search fonts…" aria-label="Search fonts" /></label>
        <input className="font-sample-input" value={sample} onChange={e => setSample(e.target.value)} aria-label="Preview text" placeholder="Preview text" />
      </div>
      <div className="font-tabs">{[['all', 'All'], ...Object.entries(FONT_CATEGORIES), ['fontshare', 'Fontshare']].map(([id, label]) =>
        <button type="button" key={id} className={category === id ? 'on' : ''} onClick={() => setCategory(id)}>{label}</button>)}</div>
      {!query && category === 'all' && <div className="font-pairings"><span>Pairings</span>{FONT_PAIRINGS.map(p =>
        <button type="button" key={p.heading + p.body} title={p.mood} onClick={() => { setSelected([p.heading, p.body]); loadFont(p.heading); loadFont(p.body); }}>{p.heading} + {p.body}</button>)}</div>}
      <div className="font-list" onScroll={e => { const el = e.currentTarget; if (el.scrollTop + el.clientHeight > el.scrollHeight - 400) setLimit(l => Math.min(shown.length, l + 60)); }}>
        {shown.slice(0, limit).map(font => <Row key={font.name} font={font} sample={sample} selected={selected.includes(font.name)} toggle={toggle} />)}
        {!shown.length && <p className="font-empty">No fonts match "{query}".</p>}
      </div>
      <div className="font-footer">
        <span>{selected.length ? selected.map((n, i) => <em key={n} style={{ fontFamily: `'${n}', system-ui` }}>{i ? ' + ' : ''}{n}</em>) : 'Pick up to 4 fonts (first = headings, second = body).'}</span>
        {!!selected.length && <button type="button" className="link-button" onClick={() => setSelected([])}>Clear</button>}
        <button type="button" className="save-button" disabled={!selected.length} onClick={use} data-testid="font-use">Use in next message</button>
      </div>
    </div>
  </div>;
};
