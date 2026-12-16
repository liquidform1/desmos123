import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { toast } from 'sonner';
import { copyText } from '../../lib/chatFormat';

export const CodeBlock = ({ language, code, testId }) => {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    if (await copyText(code)) { setCopied(true); setTimeout(() => setCopied(false), 1800); }
    else toast.error('Clipboard is not available.');
  };
  return <div className="code-block" data-testid={testId}>
    <div className="code-block-header">
      <span className="code-block-language">{language || 'code'}</span>
      <button type="button" className="code-block-copy" onClick={copy} aria-label="Copy code" data-testid={testId && `${testId}-copy`}>
        {copied ? <Check size={13} /> : <Copy size={13} />}{copied ? 'Copied' : 'Copy'}
      </button>
    </div>
    <pre><code className={language ? `language-${language}` : undefined}>{code}</code></pre>
  </div>;
};
