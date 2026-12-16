import { parseReply, buildRequest } from './codeProtocol';
import { rewriteImports, resolvePath } from './previewBuilder';

test('parses complete files, a streaming partial file, deletions and plain examples', () => {
  const reply = 'Plan.\n\n```html path=index.html\n<p>x</p>\n```\n```bash\nnpm i\n```\nDELETE: old.js\n```js path=js/app.js\nconst a = 1;';
  const parsed = parseReply(reply);
  expect(parsed.files.map(f => f.path)).toEqual(['index.html']);
  expect(parsed.partial).toEqual({ path: 'js/app.js', text: 'const a = 1;', complete: false });
  expect(parsed.deletes).toEqual(['old.js']);
  expect(parsed.prose).toContain('npm i');
});

test('paths are cleaned and cannot escape the project', () => {
  expect(parseReply('```css path=../../etc/x.css\na{}\n```').files[0].path).toBe('etc/x.css');
});

test('history sent to the model starts with a user turn', () => {
  const request = buildRequest({ files: [], messages: [{ role: 'assistant', content: 'hi' }], text: 'build', model: { context: 100000 } });
  expect(request.map(m => m.role)).toEqual(['system', 'user']);
});

test('relative module imports are rewritten for the preview import map', () => {
  expect(rewriteImports("import { a } from './util.js';\nimport('../x.js');\nimport 'three';", 'js/app.js'))
    .toBe("import { a } from 'https://project.local/js/util.js';\nimport('https://project.local/x.js');\nimport 'three';");
  expect(resolvePath('pages/a.html', '../img/b.png?v=2')).toBe('img/b.png');
  expect(resolvePath('index.html', 'https://cdn.example.com/a.js')).toBe(null);
});
