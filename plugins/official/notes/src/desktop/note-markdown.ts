function fileStem(title: string) {
  return title.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_');
}

export function markdownFileName(title: string) {
  return fileStem(title || '未命名笔记') + '.md';
}

export function exportMarkdownDocument(title: string, body: string) {
  return '# ' + (title || '未命名笔记') + '\n\n' + body;
}

export function splitMarkdownDocument(name: string, source: string) {
  const stem = name.replace(/\.(?:md|markdown|txt)$/i, '');
  // The file picker can disambiguate repeated exports as "Note (1).md".
  // Consume only the exact title prefix our exporter would have added.
  const heading = /^# ([^\r\n]+)\r?\n\r?\n/.exec(source);
  if (heading && /\.(?:md|markdown)$/i.test(name)) {
    const title = heading[1];
    const saved = fileStem(title);
    if (saved === stem || saved === stem.replace(/ \(\d+\)$/, '')) {
      return { title, body: source.slice(heading[0].length) };
    }
  }
  return { title: stem, body: source };
}
