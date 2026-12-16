import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import { Copy, Check, MessageSquare, UserRound, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { ModelAttempts } from './ModelAttempts';
import { ChatCost } from './ChatCost';
import { CodeBlock } from './CodeBlock';
import { cleanMarkdown, copyText, nodeText } from '../../lib/chatFormat';
import 'katex/dist/katex.min.css';

export const ImageViewer = ({ src, onClose }) => {
  useEffect(() => {
    if (!src) return undefined;
    const key = event => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [src, onClose]);
  if (!src) return null;
  return <div className="image-viewer" role="dialog" aria-label="Image preview" data-testid="chat-image-viewer" onClick={onClose}>
    <button type="button" className="image-viewer-close" aria-label="Close image" onClick={onClose}><X size={20} /></button>
    <img src={src} alt="Attached" onClick={event => event.stopPropagation()} />
  </div>;
};

export const MessageImages = ({ images, onOpen, testId }) => images?.length
  ? <div className="message-images" data-testid={testId}>{images.map((src, i) =>
    <button type="button" key={i} className="message-image" onClick={() => onOpen(src)} aria-label={`View image ${i + 1}`}><img src={src} alt={`Attachment ${i + 1}`} loading="lazy" /></button>)}</div>
  : null;

export const Markdown = ({ text, index }) => {
  const content = useMemo(() => cleanMarkdown(text), [text]);
  return <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]} components={{
    a: ({ node, ...props }) => <a {...props} target="_blank" data-testid={`chat-message-link-${index}-${node.position?.start.offset}`} rel="noopener noreferrer" />,
    pre: ({ node }) => {
      const code = node?.children?.find(child => child.tagName === 'code');
      const classes = [].concat(code?.properties?.className || []);
      const language = classes.find(name => String(name).startsWith('language-'))?.slice(9);
      return <CodeBlock language={language} code={nodeText(code || node).replace(/\n$/, '')} testId={`chat-code-${index}-${node?.position?.start.offset ?? 0}`} />;
    },
    table: ({ node, ...props }) => <div className="table-scroll"><table {...props} /></div>,
  }}>{content}</ReactMarkdown>;
};

export const ChatMessage = ({ message, index }) => {
  const [copied, setCopied] = useState(false);
  const [viewing, setViewing] = useState(null);
  const copy = async () => {
    if (await copyText(message.content)) { setCopied(true); setTimeout(() => setCopied(false), 1800); }
    else toast.error('Clipboard is not available.');
  };
  const user = message.role === 'user';
  return <article className={`chat-message ${message.role}`} data-testid={`chat-message-${index}`}>
    <div className="message-avatar">{user ? <UserRound size={17} /> : <MessageSquare size={17} />}</div>
    <div className="message-body"><div className="message-author" data-testid={`chat-message-author-${index}`}>{user ? 'You' : 'Response'}{!user && message.model && <span className="message-model" title={message.model} data-testid={`chat-message-model-${index}`}>Answered by {message.model}</span>}</div>
      {!user && message.fallback_used && <p className="message-fallback" data-testid={`chat-message-fallback-${index}`}>{message.is_paid ? 'Used the lowest-cost eligible paid fallback' : 'Switched models'}</p>}
      <MessageImages images={message.images} onOpen={setViewing} testId={`chat-message-images-${index}`} />
      {message.content && (user
        ? <div className="user-text" data-testid={`chat-message-content-${index}`}>{message.content}</div>
        : <div className="markdown-content" data-testid={`chat-message-content-${index}`}><Markdown text={message.content} index={index} /></div>)}
      {!user && <ModelAttempts attempts={message.attempts} testId={`chat-message-attempts-${index}`} />}
      {!user && <ChatCost message={message} index={index} />}
      {!user && <button className="copy-message" title="Copy response" data-testid={`copy-message-${index}`} onClick={copy}>{copied ? <Check size={14} /> : <Copy size={14} />}{copied ? 'Copied' : 'Copy'}</button>}
    </div>
    <ImageViewer src={viewing} onClose={() => setViewing(null)} />
  </article>;
};
