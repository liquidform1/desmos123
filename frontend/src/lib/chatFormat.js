// Tidies model output so it renders as clean Markdown instead of broken text.
const CODE_SPANS = /(```[\s\S]*?(?:```|$)|~~~[\s\S]*?(?:~~~|$)|`[^`\n]+`)/g;

function convertMath(text) {
  return text
    .replace(/\\\[([\s\S]+?)\\\]/g, (_, body) => `\n$$\n${body.trim()}\n$$\n`)
    .replace(/\\\(([\s\S]+?)\\\)/g, (_, body) => `$${body.trim()}$`);
}

export function cleanMarkdown(value) {
  let text = String(value ?? '').replace(/\r\n?/g, '\n');

  // Some models return escaped newlines ("\n") instead of real line breaks.
  if (!text.includes('\n') && (text.match(/\\n/g) || []).length >= 2) text = text.replace(/\\n/g, '\n').replace(/\\t/g, '  ');

  // Hidden reasoning that some models leak into the answer.
  text = text.replace(/<think(?:ing)?>[\s\S]*?<\/think(?:ing)?>/gi, '');
  if (/<\/think(?:ing)?>/i.test(text) && !/<think/i.test(text)) text = text.replace(/^[\s\S]*?<\/think(?:ing)?>/i, '');

  // A whole reply wrapped in one ```markdown fence should render as Markdown, not as a code box.
  const wrapped = text.trim().match(/^```(?:markdown|md)[ \t]*\n([\s\S]*?)\n```$/i);
  if (wrapped && !wrapped[1].includes('```')) text = wrapped[1];

  // Fences must start on their own line, and every opened fence must be closed.
  text = text.replace(/(\S)[ \t]*(```[\w+-]*[ \t]*\n)/g, '$1\n\n$2');
  if ((text.match(/^[ \t]*```/gm) || []).length % 2) text += '\n```';

  // Outside code only: normalise \( \) / \[ \] math, add the space after "#" in headings, collapse blank runs.
  text = text.split(CODE_SPANS).map((part, index) => (index % 2 ? part
    : convertMath(part).replace(/^(#{1,6})([^\s#])/gm, '$1 $2').replace(/\n{3,}/g, '\n\n'))).join('');
  return text.trim();
}

// Plain text of a hast node (used for code blocks).
export function nodeText(node) {
  if (!node) return '';
  if (node.type === 'text') return node.value;
  return (node.children || []).map(nodeText).join('');
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Clipboard API can be blocked inside frames; fall back to a hidden textarea.
    const area = document.createElement('textarea');
    area.value = text; area.setAttribute('readonly', ''); area.style.cssText = 'position:fixed;opacity:0;top:0;left:0';
    document.body.appendChild(area); area.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    area.remove();
    return ok;
  }
}
