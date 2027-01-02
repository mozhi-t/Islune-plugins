import { expect, it } from 'vitest';
import { exportMarkdownDocument, markdownFileName, splitMarkdownDocument } from './note-markdown';

it('does not accumulate title headings over repeated exports, including provider copies', () => {
  const title = '读书 / 小记';
  const body = '# 保留正文标题\n\n**内容**和图片。';
  let file = exportMarkdownDocument(title, body);
  for (const name of [markdownFileName(title), '读书 _ 小记 (1).md', '读书 _ 小记 (22).MD']) {
    const note = splitMarkdownDocument(name, file);
    expect(note).toEqual({ title, body });
    file = exportMarkdownDocument(note.title, note.body);
    expect(file).toBe('# 读书 / 小记\n\n' + body);
  }
});

it('preserves unrelated headings, title-like code and text files verbatim', () => {
  for (const source of ['# 另一个标题\n\n内容', '# 示例\n下一行', '    # 示例\n\n内容']) {
    expect(splitMarkdownDocument('示例.md', source)).toEqual({ title: '示例', body: source });
  }
  expect(splitMarkdownDocument('示例.txt', '# 示例\n\n正文').body).toBe('# 示例\n\n正文');
  expect(splitMarkdownDocument('示例.markdown', '# 示例\r\n\r\n正文').body).toBe('正文');
});
