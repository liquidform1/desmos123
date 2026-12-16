from style_extract import extract_styles, parse_page, readable_text, style_guide_markdown

HTML = '''<html><head><title> Demo  Site </title><meta name="theme-color" content="#112233">
<link rel="stylesheet" href="/main.css"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter">
<style>:root{--brand:#ff6600;--radius:12px} body{font-family:"Inter",sans-serif;color:#333;background:#FFF}</style></head>
<body><nav><a href="/about">About us</a></nav><h1>Hello <b>world</b></h1><p style="padding:24px;border-radius:8px">Some text</p>
<script>var x = "hidden";</script><img src="/a.png" alt="A"></body></html>'''


def test_page_parsing_and_text():
    page = parse_page(HTML, 'https://example.com/')
    assert ' '.join(page.title.split()) == 'Demo Site'
    assert page.stylesheets == ['https://example.com/main.css']
    assert page.font_links and 'fonts.googleapis.com' in page.font_links[0]
    assert page.links == [{'href': 'https://example.com/about', 'text': 'About us'}]
    assert page.headings == ['h1: Hello world']
    assert page.images[0]['src'] == 'https://example.com/a.png'
    text = readable_text(page)
    assert 'Some text' in text and 'hidden' not in text


def test_style_tokens():
    page = parse_page(HTML, 'https://example.com/')
    styles = extract_styles(page.inline_css + ['.card{box-shadow:0 2px 8px rgba(0,0,0,.1);border:1px solid #ddd} @media (max-width: 768px){a{gap:8px}}'], page.style_attrs)
    assert styles['css_variables']['--brand'] == '#ff6600'
    assert '#ffffff' in styles['colors']['background'] and '#333333' in styles['colors']['text']
    assert 'Inter' in styles['typography']['font_families'][0]
    assert '8px' in styles['shape']['border_radius'] and styles['shape']['box_shadow']
    assert styles['layout']['breakpoints'] == ['768px']
    guide = style_guide_markdown('https://example.com/', page, styles, 100)
    assert '--brand: #ff6600;' in guide and 'Do not copy' in guide
