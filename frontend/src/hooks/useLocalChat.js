import { useCallback, useEffect, useRef, useState } from 'react';
import { api, readStorage, writeStorage } from '../lib/api';
import { deleteConversation, getConversation, listConversations, newConversation, requestMessages, saveConversation } from '../lib/chatHistory';
import { selectableModels } from '../lib/chatCosts';
import { MAX_IMAGES, imageFiles, imageToDataUrl } from '../lib/chatImages';

export const useLocalChat = () => {
  const [sessions, setSessions] = useState([]), [current, setCurrent] = useState(null), [input, setInput] = useState('');
  const [models, setModels] = useState([]), [model, setModel] = useState('');
  const [policy, setPolicy] = useState(null);
  const [busy, setBusy] = useState(false), [loading, setLoading] = useState(true);
  const [error, setError] = useState(''), [storageError, setStorageError] = useState(''), [modelError, setModelError] = useState('');
  const [legacy, setLegacy] = useState(() => readStorage('chat-sessions', []));
  const [importing, setImporting] = useState(false);
  const [lastAttempts, setLastAttempts] = useState([]);
  const [attachments, setAttachments] = useState([]);
  const mounted = useRef(true), sending = useRef(false);
  const currentRef = useRef(current), inputRef = useRef(input), modelRef = useRef(model);
  currentRef.current = current; inputRef.current = input; modelRef.current = model;
  const refresh = useCallback(async () => {
    const values = await listConversations();
    if (mounted.current) setSessions(values);
    return values;
  }, []);
  const loadModels = useCallback(async () => {
    setModelError('');
    try {
      const result = await api('/chat/models');
      if (!mounted.current) return;
      setModels(result.models.filter(item => item.publisher_verified === true));
      setPolicy(result);
      setModel(previous => result.models.some(m => m.id === previous) ? previous : result.default_model);
    } catch (failure) { if (mounted.current) { setModels([]); setPolicy(null); setModel(''); setModelError(failure.message); } }
  }, []);
  useEffect(() => {
    if (!models.length || !policy) return;
    const choices = selectableModels(models);
    if (!choices.some(item => item.id === model)) setModel(choices.some(item => item.id === policy.default_model) ? policy.default_model : choices[0]?.id || '');
  }, [models, model, policy]);
  useEffect(() => {
    mounted.current = true;
    refresh().then(values => {
      if (!mounted.current) return;
      const lastId = readStorage('last-local-conversation', null);
      const last = values.find(s => s.id === lastId);
      if (last) { setCurrent(last); setInput(last.draft || ''); if (last.model) setModel(last.model); }
    }).catch(() => setStorageError('Browser storage is unavailable. Enable site storage to save notes.'))
      .finally(() => { if (mounted.current) setLoading(false); });
    loadModels();
    const sync = () => refresh().then(values => {
      if (!mounted.current) return;
      const previous = currentRef.current;
      if (!previous) return;
      const updated = values.find(s => s.id === previous.id);
      if (!updated) { setCurrent(null); setInput(''); return; }
      setCurrent(updated);
      if (inputRef.current === previous.draft) setInput(updated.draft || '');
      if (modelRef.current === previous.model && updated.model) setModel(updated.model);
    }).catch(() => {});
    window.addEventListener('notes-updated', sync);
    return () => { mounted.current = false; window.removeEventListener('notes-updated', sync); };
  }, [refresh, loadModels]);
  const open = session => {
    if (sending.current) return;
    setCurrent(session); setInput(session.draft || ''); setError(''); setLastAttempts([]); setAttachments([]);
    if (models.some(m => m.id === session.model)) setModel(session.model);
    writeStorage('last-local-conversation', session.id);
  };
  const fresh = () => {
    if (sending.current) return;
    setCurrent(null); setInput(''); setError(''); setLastAttempts([]); setAttachments([]); writeStorage('last-local-conversation', null);
  };
  const remove = async id => {
    if (sending.current) return;
    try { await deleteConversation(id); await refresh(); if (current?.id === id) fresh(); }
    catch { setError('This conversation could not be removed from browser storage.'); }
  };
  const addImages = async list => {
    const files = imageFiles(list);
    if (!files.length || sending.current) return;
    setError('');
    const room = MAX_IMAGES - attachments.length;
    if (room <= 0) { setError(`You can attach up to ${MAX_IMAGES} images per message.`); return; }
    if (files.length > room) setError(`Only ${MAX_IMAGES} images can be attached per message; the extra ones were skipped.`);
    const added = [];
    for (const file of files.slice(0, room)) {
      try { added.push({ id: crypto.randomUUID(), url: await imageToDataUrl(file), name: file.name || 'image' }); }
      catch (failure) { setError(failure.message); }
    }
    if (mounted.current && added.length) setAttachments(previous => [...previous, ...added].slice(0, MAX_IMAGES));
  };
  const removeImage = id => setAttachments(previous => previous.filter(item => item.id !== id));
  const selected = models.find(m => m.id === model);
  const imagesSupported = !!selected?.supports_images;
  const send = async () => {
    if (sending.current || loading || storageError || (!input.trim() && !attachments.length) || !models.some(m => m.id === model)) return;
    if (attachments.length && !imagesSupported) { setError('The selected model cannot read images. Choose a model marked "Images", or remove the attached images.'); return; }
    sending.current = true; setBusy(true); setError(''); setLastAttempts([]);
    const content = input.trim(), images = attachments.map(item => item.url), base = current || newConversation(model);
    const requestId = crypto.randomUUID();
    const draft = { ...base, model, draft: content, pending_id: requestId, title: base.messages.length ? base.title : (content.slice(0, 64) || 'Image'), updated_at: new Date().toISOString() };
    try {
      await saveConversation(draft);
      if (mounted.current) { setCurrent(draft); await refresh(); writeStorage('last-local-conversation', draft.id); }
      const answer = await api('/chat/completions', { method: 'POST', body: JSON.stringify({
        session_id: draft.id, model, messages: requestMessages(draft, content, images),
      }) });
      const latest = await getConversation(draft.id);
      if (!latest || latest.pending_id !== requestId) return;
      const nextModel = answer.next_model || answer.used_model;
      const completed = { ...draft, model: nextModel, pending_id: null, draft: '', updated_at: new Date().toISOString(), messages: [...draft.messages,
        images.length ? { role: 'user', content, images } : { role: 'user', content }, { role: 'assistant', content: answer.content, model: answer.model,
          requested_model: answer.requested_model, used_model: answer.used_model,
          is_paid: answer.is_paid, estimated_cost_usd: answer.estimated_cost_usd, actual_cost_usd: answer.actual_cost_usd, budget_usd: answer.budget_usd,
          publisher_model_name: answer.publisher_model_name, publisher_label: answer.publisher_label, publisher_url: answer.publisher_url,
          fallback_used: answer.fallback_used, attempts: answer.attempts }] };
      if (mounted.current) { setCurrent(completed); setInput(''); setAttachments([]); setModel(nextModel); setLastAttempts(answer.attempts); }
      await saveConversation(completed); await refresh();
    } catch (failure) {
      if (mounted.current) {
        setLastAttempts(failure.attempts || []);
        setError(failure.name === 'QuotaExceededError'
          ? 'Browser storage is full. Export your notes and remove an older conversation.' : failure.message);
      }
    } finally { sending.current = false; if (mounted.current) setBusy(false); }
  };
  const importEarlier = async () => {
    setImporting(true); setError('');
    const remaining = [];
    for (const item of legacy) {
      try {
        if (!(await listConversations()).some(s => s.id === item.id)) {
          const session = await api(`/chat/sessions/${encodeURIComponent(item.id)}`);
          await saveConversation({ ...session, model, draft: '' });
        }
      } catch { remaining.push(item); }
    }
    writeStorage('chat-sessions', remaining); setLegacy(remaining); await refresh(); setImporting(false);
    if (remaining.length) setError('Some older notes could not be imported. Their original server records were not changed.');
  };
  return { sessions, current, input, setInput, models, model, setModel, policy, busy, loading, error,
    storageError, modelError, loadModels, open, fresh, remove, send, legacy, importing, importEarlier, lastAttempts,
    attachments, addImages, removeImage, imagesSupported };
};