// The user's own OpenRouter key stays in this browser and is sent straight to OpenRouter.
const BASE = 'https://openrouter.ai/api/v1';
const KEY = 'code-studio-openrouter-key';
const MODEL = 'code-studio-model';

export const getKey = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } };
export const setKey = key => { try { localStorage.setItem(KEY, key); } catch { /* Storage blocked. */ } };
export const clearKey = () => { try { localStorage.removeItem(KEY); } catch { /* Storage blocked. */ } };
export const getSavedModel = () => { try { return localStorage.getItem(MODEL) || ''; } catch { return ''; } };
export const saveModel = model => { try { localStorage.setItem(MODEL, model); } catch { /* Storage blocked. */ } };

async function errorMessage(response) {
  const body = await response.json().catch(() => ({}));
  const message = body?.error?.message || body?.message;
  if (response.status === 401) return 'OpenRouter rejected this API key. Check it at openrouter.ai/keys.';
  if (response.status === 402) return 'Your OpenRouter account is out of credits for this model. Add credits or pick a free model.';
  if (response.status === 429) return 'OpenRouter is rate limiting this key. Wait a moment and try again.';
  return message ? `OpenRouter: ${message}` : `OpenRouter returned HTTP ${response.status}.`;
}

export async function checkKey(key) {
  const response = await fetch(`${BASE}/key`, { headers: { Authorization: `Bearer ${key}` } });
  if (!response.ok) throw new Error(await errorMessage(response));
  return (await response.json()).data || {};
}

export async function listModels() {
  const response = await fetch(`${BASE}/models`);
  if (!response.ok) throw new Error(await errorMessage(response));
  const { data } = await response.json();
  return (data || []).filter(m => (m.architecture?.output_modalities || ['text']).includes('text')).map(m => ({
    id: m.id, name: m.name || m.id, context: m.context_length || 32000,
    prompt: Number(m.pricing?.prompt || 0) * 1e6, completion: Number(m.pricing?.completion || 0) * 1e6,
    images: (m.architecture?.input_modalities || []).includes('image'),
    maxOutput: m.top_provider?.max_completion_tokens || null,
  })).sort((a, b) => a.name.localeCompare(b.name));
}

const PREFERRED = [/anthropic\/claude-(opus|sonnet)-4\.5/, /anthropic\/claude-sonnet-4/, /openai\/gpt-5(?!.*(mini|nano))/, /google\/gemini-2\.5-pro/,
  /anthropic\/claude/, /qwen\/qwen3-coder/, /deepseek\/deepseek-chat/];
export function defaultModel(models) {
  const saved = getSavedModel();
  if (saved && models.some(m => m.id === saved)) return saved;
  for (const pattern of PREFERRED) {
    const match = models.find(m => pattern.test(m.id));
    if (match) return match.id;
  }
  return models[0]?.id || '';
}

// Streams a completion. onDelta(textSoFar) is called as text arrives.
export async function streamChat({ key, model, messages, web, signal, onDelta, maxTokens }) {
  const body = { model, messages, stream: true };
  if (maxTokens) body.max_tokens = maxTokens;
  if (web) body.plugins = [{ id: 'web', max_results: 5 }];
  const response = await fetch(`${BASE}/chat/completions`, {
    method: 'POST', signal,
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'X-Title': 'Code Studio',
      'HTTP-Referer': window.location.origin },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(await errorMessage(response));
  const reader = response.body.getReader(), decoder = new TextDecoder();
  let buffer = '', text = '', finish = null, usage = null, citations = [];
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop();
    for (const raw of lines) {
      const line = raw.trim();
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (data === '[DONE]') continue;
      let event;
      try { event = JSON.parse(data); } catch { continue; }
      if (event.error) throw new Error(`OpenRouter: ${event.error.message || 'the model stopped with an error.'}`);
      const choice = event.choices?.[0];
      const delta = choice?.delta?.content;
      if (delta) { text += delta; onDelta?.(text); }
      for (const note of choice?.delta?.annotations || []) {
        if (note.type === 'url_citation' && note.url_citation?.url) citations.push(note.url_citation);
      }
      if (choice?.finish_reason) finish = choice.finish_reason;
      if (event.usage) usage = event.usage;
    }
  }
  return { text, finish, usage, citations };
}
