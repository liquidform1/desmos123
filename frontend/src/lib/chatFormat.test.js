import { cleanMarkdown } from './chatFormat';

test('converts \\( \\) and \\[ \\] math outside code', () => {
  expect(cleanMarkdown('Area \\(\\pi r^2\\) and \\[\\int f\\]')).toBe('Area $\\pi r^2$ and \n$$\n\\int f\n$$');
});

test('closes an unfinished code fence without touching code lines', () => {
  expect(cleanMarkdown('Here:```c\n#include <x>\n\n\n\nint a;')).toBe('Here:\n\n```c\n#include <x>\n\n\n\nint a;\n```');
});

test('strips leaked reasoning and fixes headings', () => {
  expect(cleanMarkdown('<think>plan</think>##Title\n\n\n\ntext')).toBe('## Title\n\ntext');
});

test('unwraps a reply wrapped in a markdown fence but keeps real code fences', () => {
  expect(cleanMarkdown('```markdown\n# Hi\n- a\n```')).toBe('# Hi\n- a');
  expect(cleanMarkdown('```\nplain code\n```')).toBe('```\nplain code\n```');
});

test('turns escaped newlines into real ones', () => {
  expect(cleanMarkdown('Line1\\nLine2\\n- item')).toBe('Line1\nLine2\n- item');
});
