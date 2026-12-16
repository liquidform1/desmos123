"""Pure helpers (stdlib only) that read a web page and summarise its visual style."""
import re
from collections import Counter
from html.parser import HTMLParser
from urllib.parse import urljoin

SKIP_TEXT = {'script', 'style', 'noscript', 'svg', 'template', 'iframe', 'canvas', 'head'}
BLOCK = {'p', 'div', 'section', 'article', 'li', 'tr', 'br', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'footer', 'main', 'nav', 'blockquote', 'pre', 'td', 'th', 'figcaption'}


class PageParser(HTMLParser):
    def __init__(self, base_url: str):
        super().__init__(convert_charrefs=True)
        self.base = base_url
        self.title, self.description, self.theme_color = '', '', ''
        self.stylesheets, self.font_links, self.inline_css, self.style_attrs = [], [], [], []
        self.links, self.images, self.headings, self.text = [], [], [], []
        self._skip, self._in_title, self._heading, self._link = 0, False, None, None
        self.tag_counts = Counter()
        self.classes = Counter()

    def _abs(self, value):
        try:
            return urljoin(self.base, value.strip())
        except ValueError:
            return ''

    def handle_starttag(self, tag, attrs):
        a = {k.lower(): (v or '') for k, v in attrs}
        self.tag_counts[tag] += 1
        for name in a.get('class', '').split():
            self.classes[name] += 1
        if a.get('style'):
            self.style_attrs.append(a['style'])
        if tag in SKIP_TEXT:
            self._skip += 1
        if tag == 'title':
            self._in_title = True
        elif tag == 'meta':
            name = (a.get('name') or a.get('property') or '').lower()
            if name in ('description', 'og:description') and not self.description:
                self.description = a.get('content', '')[:400]
            if name == 'theme-color':
                self.theme_color = a.get('content', '')
        elif tag == 'link':
            rel, href = a.get('rel', '').lower(), a.get('href', '')
            if 'stylesheet' in rel and href:
                url = self._abs(href)
                (self.font_links if 'fonts.googleapis.com' in url or 'use.typekit' in url else self.stylesheets).append(url)
        elif tag == 'img' and a.get('src') and len(self.images) < 30:
            self.images.append({'src': self._abs(a['src']), 'alt': a.get('alt', '')[:150]})
        elif tag == 'a' and a.get('href') and not a['href'].startswith(('#', 'javascript:', 'mailto:')):
            self._link = {'href': self._abs(a['href']), 'text': ''}
        elif tag in ('h1', 'h2', 'h3'):
            self._heading = [tag, '']
        if tag in BLOCK and not self._skip:
            self.text.append('\n')

    def handle_endtag(self, tag):
        if tag in SKIP_TEXT and self._skip:
            self._skip -= 1
        if tag == 'title':
            self._in_title = False
        if tag == 'a' and self._link is not None:
            if len(self.links) < 60 and self._link['text'].strip():
                self._link['text'] = ' '.join(self._link['text'].split())[:120]
                self.links.append(self._link)
            self._link = None
        if self._heading and tag == self._heading[0]:
            text = ' '.join(self._heading[1].split())
            if text and len(self.headings) < 40:
                self.headings.append(f'{tag}: {text[:160]}')
            self._heading = None
        if tag in BLOCK and not self._skip:
            self.text.append('\n')

    def handle_data(self, data):
        if self._in_title:
            self.title += data
        if self._skip:
            if self.lasttag == 'style':
                self.inline_css.append(data)
            return
        self.text.append(data)
        if self._link is not None:
            self._link['text'] += data
        if self._heading:
            self._heading[1] += data


def parse_page(html: str, base_url: str) -> PageParser:
    parser = PageParser(base_url)
    try:
        parser.feed(html)
        parser.close()
    except Exception:  # Malformed HTML should still return what was read.
        pass
    return parser


def readable_text(parser: PageParser, limit: int = 20000) -> str:
    lines = [' '.join(line.split()) for line in ''.join(parser.text).split('\n')]
    text = '\n'.join(line for line in lines if line)
    return text[:limit]


COLOR = re.compile(r'#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b|(?:rgba?|hsla?|oklch|oklab|lab|lch)\([^)]*\)')
DECL = re.compile(r'([-a-zA-Z]+)\s*:\s*([^;{}]+)')
VAR = re.compile(r'(--[-\w]+)\s*:\s*([^;{}]+)')
MEDIA = re.compile(r'@media[^{]*?\((?:min|max)-width\s*:\s*([\d.]+(?:px|em|rem))\)')
FONT_FACE = re.compile(r'@font-face\s*{[^}]*?font-family\s*:\s*([^;}]+)', re.I)
IMPORT = re.compile(r'@import\s+(?:url\()?\s*["\']?([^"\')\s;]+)', re.I)
COMMENT = re.compile(r'/\*.*?\*/', re.S)


def css_imports(css: str, base: str) -> list[str]:
    return [urljoin(base, m) for m in IMPORT.findall(css)]


def _norm_color(value: str) -> str:
    value = value.strip().lower().replace(' ', '')
    if re.fullmatch(r'#[0-9a-f]{3}', value):
        value = '#' + ''.join(c * 2 for c in value[1:])
    return value


def _top(counter: Counter, n: int) -> list[str]:
    return [value for value, _ in counter.most_common(n)]


def extract_styles(css_sources: list[str], style_attrs: list[str]) -> dict:
    css = COMMENT.sub('', '\n'.join(css_sources) + '\n' + '\n'.join('x{' + s + '}' for s in style_attrs))
    props = {key: Counter() for key in ('background', 'text', 'border', 'font-family', 'font-size', 'font-weight', 'line-height',
                                        'letter-spacing', 'border-radius', 'box-shadow', 'spacing', 'max-width', 'transition', 'gradient')}
    all_colors = Counter()
    variables = {}
    for name, value in VAR.findall(css):
        value = ' '.join(value.split())
        if name not in variables and len(value) < 120 and len(variables) < 80:
            variables[name] = value
    for prop, value in DECL.findall(css):
        prop, value = prop.lower(), ' '.join(value.replace('!important', '').split())
        if prop.startswith('--') or len(value) > 300:
            continue
        colors = [_norm_color(c) for c in COLOR.findall(value)]
        for color in colors:
            all_colors[color] += 1
        if prop in ('background', 'background-color'):
            props['background'].update(colors)
            if 'gradient(' in value:
                props['gradient'][value[:200]] += 1
        elif prop == 'color':
            props['text'].update(colors)
        elif prop.startswith('border') and 'radius' not in prop:
            props['border'].update(colors)
        if prop == 'font-family':
            props['font-family'][value.split(',')[0].strip('\'" ') + ' — ' + value[:120]] += 1
        elif prop == 'font':
            props['font-family'][value[:120]] += 1
        elif prop in ('font-size', 'font-weight', 'line-height', 'letter-spacing', 'border-radius', 'box-shadow', 'max-width', 'transition'):
            if not value.startswith('var(') and value not in ('inherit', 'initial', 'unset', 'none', '0', 'normal'):
                props[prop][value[:160]] += 1
        elif prop in ('padding', 'margin', 'gap', 'row-gap', 'column-gap') and value not in ('0', 'auto', '0 auto'):
            props['spacing'][value] += 1
    breakpoints = sorted(set(MEDIA.findall(css)), key=lambda v: float(re.sub(r'[a-z]+', '', v)))
    return {
        'css_variables': variables,
        'colors': {'background': _top(props['background'], 10), 'text': _top(props['text'], 8),
                   'border': _top(props['border'], 6), 'most_used': _top(all_colors, 20)},
        'gradients': _top(props['gradient'], 5),
        'typography': {'font_families': [v.split(' — ')[-1] for v in _top(props['font-family'], 6)],
                       'font_faces': sorted({f.strip().strip('\'"') for f in FONT_FACE.findall(css)})[:10],
                       'font_sizes': _top(props['font-size'], 14), 'font_weights': _top(props['font-weight'], 6),
                       'line_heights': _top(props['line-height'], 6), 'letter_spacing': _top(props['letter-spacing'], 5)},
        'shape': {'border_radius': _top(props['border-radius'], 8), 'box_shadow': _top(props['box-shadow'], 6)},
        'layout': {'spacing': _top(props['spacing'], 14), 'max_widths': _top(props['max-width'], 6), 'breakpoints': breakpoints[:10]},
        'motion': _top(props['transition'], 5),
    }


def style_guide_markdown(url: str, page: PageParser, styles: dict, css_bytes: int) -> str:
    def line(label, values):
        return f'- **{label}:** ' + ', '.join(f'`{v}`' for v in values) if values else None

    c, t, s, l = styles['colors'], styles['typography'], styles['shape'], styles['layout']
    parts = [f'# Style guide extracted from {url}',
             'Use these design tokens to recreate the *look and feel* only. Do not copy the site\'s text, images, logos or brand name.',
             '', '## Colors',
             line('Backgrounds', c['background']), line('Text', c['text']), line('Borders', c['border']),
             line('Most used overall', c['most_used']), line('Gradients', styles['gradients']),
             line('Theme color', [page.theme_color] if page.theme_color else []),
             '', '## Typography',
             line('Font families', t['font_families']), line('@font-face families', t['font_faces']),
             line('Font stylesheet links', page.font_links[:4]),
             line('Font sizes', t['font_sizes']), line('Font weights', t['font_weights']),
             line('Line heights', t['line_heights']), line('Letter spacing', t['letter_spacing']),
             '', '## Shape & depth', line('Border radius', s['border_radius']), line('Shadows', s['box_shadow']),
             '', '## Layout', line('Spacing (padding / margin / gap)', l['spacing']), line('Container max widths', l['max_widths']),
             line('Breakpoints', l['breakpoints']), line('Transitions', styles['motion'])]
    variables = styles['css_variables']
    if variables:
        parts += ['', '## CSS custom properties', '```css', ':root {'] + [f'  {k}: {v};' for k, v in list(variables.items())[:60]] + ['}', '```']
    structure = [f'{tag}×{count}' for tag, count in page.tag_counts.most_common(40)
                 if tag in ('header', 'nav', 'main', 'section', 'article', 'aside', 'footer', 'form', 'button', 'table', 'ul', 'img', 'video')]
    parts += ['', '## Page structure (for layout reference)', line('Elements', structure[:12]),
              line('Common class names', _top(page.classes, 15)), f'- Analysed {css_bytes:,} bytes of CSS.']
    return '\n'.join(p for p in parts if p is not None).strip() + '\n'
