jest.mock('./api', () => ({ API: '/api', api: jest.fn() }));
import { parseGitHubUrl } from './github';
import { parseReply } from './codeProtocol';

test('parses GitHub links, folders and short forms', () => {
  expect(parseGitHubUrl('https://github.com/o/r/tree/main/games/snake')).toEqual({ owner: 'o', repo: 'r', ref: 'main', path: 'games/snake', label: 'o/r@main/games/snake' });
  expect(parseGitHubUrl('git@github.com:o/r.git').label).toBe('o/r');
  expect(parseGitHubUrl('o/r@v2/assets').path).toBe('assets');
  expect(parseGitHubUrl('https://example.com/a/b')).toBe(null);
});

test('reads IMPORT lines from AI replies, but not from code examples', () => {
  const reply = 'Importing.\nIMPORT: o/engine@v1/dist -> vendor/engine\n```bash\nIMPORT: no/no -> x\n```';
  expect(parseReply(reply).imports).toEqual([{ source: 'o/engine@v1/dist', target: 'vendor/engine' }]);
});
