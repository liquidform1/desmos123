import { useEffect, useRef, useState } from 'react';
import { ArrowUp, ImagePlus, Loader2, X } from 'lucide-react';
import { CompanionNav } from '../components/Header';
import { ChatMessage, ImageViewer, MessageImages } from '../components/chat/ChatMessage';
import { MAX_IMAGES } from '../lib/chatImages';
import { ChatSidebar } from '../components/chat/ChatSidebar';
import { ModelPicker } from '../components/chat/ModelPicker';
import { ModelAttempts } from '../components/chat/ModelAttempts';
import { downloadConversations } from '../lib/chatHistory';
import { useLocalChat } from '../hooks/useLocalChat';
import { routingNotice } from '../lib/chatCosts';

export default function Chat() {
  const chat = useLocalChat();
  const conversation = chat.current;
  const bottom = useRef(null), textbox = useRef(null), picker = useRef(null);
  const [dragging, setDragging] = useState(false), [viewing, setViewing] = useState(null);
  const disabled = chat.busy || chat.loading || !!chat.storageError;
  useEffect(() => { bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, [conversation, chat.busy]);
  const canSend = (chat.input.trim() || chat.attachments.length) && !disabled && chat.models.some(m => m.id === chat.model);
  const paste = event => {
    const files = Array.from(event.clipboardData?.files || []).filter(file => file.type.startsWith('image/'));
    if (files.length) { event.preventDefault(); chat.addImages(files); }
  };
  const drop = event => { event.preventDefault(); setDragging(false); if (!disabled) chat.addImages(event.dataTransfer?.files); };
  const send = async event => { event?.preventDefault(); await chat.send(); textbox.current?.focus(); };
  const backup = () => downloadConversations(chat.current
    ? [chat.current, ...chat.sessions.filter(s => s.id !== chat.current.id)] : chat.sessions);
  return <main className="companion-page chat-page ph-no-capture" data-testid="chat-page"><CompanionNav /><div className="chat-layout">
    <ChatSidebar {...chat} disabled={disabled} exportNotes={backup} />
    <section className="chat-main">
      <div className="chat-topline"><span data-testid="conversation-title">{chat.current?.title || 'New conversation'}</span>
        <ModelPicker models={chat.models} value={chat.model} onChange={chat.setModel} disabled={disabled} error={chat.modelError} retry={chat.loadModels} />
      </div>
      <div className="chat-scroll" data-testid="chat-scroll">
        {chat.loading ? <div className="stage-message" data-testid="conversation-loading"><Loader2 className="spin" />Opening notes…</div>
          : chat.current?.messages?.length ? <div className="messages">{chat.current.messages.map((m, index) => <ChatMessage message={m} index={index} key={index} />)}</div>
          : <div className="chat-empty" data-testid="chat-empty"><h1 data-testid="notes-heading">Notes</h1><p>What would you like to work on?</p></div>}
        {chat.busy && <div className="pending-message" data-testid="chat-thinking"><div className="pending-user"><MessageImages images={chat.attachments.map(a => a.url)} onOpen={setViewing} testId="chat-pending-images" />{chat.input}</div><span role="status" aria-label="Waiting for a response" data-testid="chat-pending-status"><i /><i /><i /></span></div>}<div ref={bottom} />
      </div>
      <div className="composer-area">
        {(chat.error || chat.storageError || chat.modelError) && <div className="error-banner" role="alert" data-testid="chat-error">{chat.storageError || chat.error || chat.modelError}</div>}
        {chat.error && <ModelAttempts attempts={chat.lastAttempts} testId="chat-failed-attempts" />}
        <form className={`chat-composer${dragging ? ' dragging' : ''}`} onSubmit={send}
          onDragOver={event => { if (Array.from(event.dataTransfer?.types || []).includes('Files')) { event.preventDefault(); setDragging(true); } }}
          onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false); }} onDrop={drop}>
          {!!chat.attachments.length && <div className="composer-attachments" data-testid="chat-attachments">{chat.attachments.map((item, i) =>
            <div className="composer-attachment" key={item.id}><button type="button" className="composer-attachment-view" onClick={() => setViewing(item.url)} aria-label={`View ${item.name}`}><img src={item.url} alt={item.name} /></button>
              <button type="button" className="composer-attachment-remove" aria-label={`Remove ${item.name}`} data-testid={`chat-attachment-remove-${i}`} disabled={chat.busy} onClick={() => chat.removeImage(item.id)}><X size={12} /></button></div>)}</div>}
          <textarea ref={textbox} data-testid="chat-input" aria-label="Write a message" value={chat.input} maxLength={6000} disabled={disabled}
          onChange={event => chat.setInput(event.target.value)} onPaste={paste} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); send(); } }} placeholder={chat.attachments.length ? 'Ask about the image…' : 'Write a message or paste an image…'} rows={2} />
          <div className="composer-bottom">
            <input ref={picker} type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden data-testid="chat-image-input"
              onChange={event => { chat.addImages(event.target.files); event.target.value = ''; }} />
            <button type="button" className="composer-attach" title={chat.imagesSupported ? `Attach images (up to ${MAX_IMAGES})` : 'Attach images (choose a model marked "Images" to send them)'}
              aria-label="Attach images" data-testid="chat-attach" disabled={disabled || chat.attachments.length >= MAX_IMAGES} onClick={() => picker.current?.click()}><ImagePlus size={18} /></button>
            <span data-testid="chat-cost-notice">{chat.attachments.length && !chat.imagesSupported ? 'This model cannot read images. Pick one marked "Images".' : routingNotice(chat.policy)}</span>
            <button type="submit" title="Send message" aria-label="Send message" data-testid="chat-send" disabled={!canSend}>{chat.busy ? <Loader2 className="spin" size={18} /> : <ArrowUp size={20} />}</button>
          </div>
        </form><p className="chat-budget-policy" data-testid="chat-budget-policy">One paid attempt maximum. Estimates are not billing caps; OpenRouter key limits still apply.</p>
        <p className="chat-disclaimer" data-testid="chat-disclaimer">History stays on this device; requests go to OpenRouter and its providers. Check important answers.</p>
      </div>
    </section>
  </div><ImageViewer src={viewing} onClose={() => setViewing(null)} /></main>;
}