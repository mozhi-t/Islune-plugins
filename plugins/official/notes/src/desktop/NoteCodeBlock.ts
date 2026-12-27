import CodeBlock from '@tiptap/extension-code-block';
import type { Node } from '@tiptap/pm/model';
import { Plugin } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { common, createLowlight } from 'lowlight';
import { ReactRenderer } from '@tiptap/react';
import { NoteCodeBar } from './NoteCodeBar';

const syntax = createLowlight(common);
const labels: Record<string, string> = {
  plaintext: '纯文本',
  javascript: 'JavaScript',
  typescript: 'TypeScript',
  json: 'JSON',
  cpp: 'C++',
  csharp: 'C#',
  css: 'CSS',
  xml: 'HTML / XML',
  sql: 'SQL',
  php: 'PHP',
  yaml: 'YAML',
  objectivec: 'Objective-C',
};
const languages = [
  'plaintext',
  ...syntax
    .listLanguages()
    .filter((key) => key !== 'plaintext')
    .sort(),
].map((value) => ({ value, label: labels[value] ?? value[0].toUpperCase() + value.slice(1) }));

function highlight(doc: Node, from: number, to: number, set: DecorationSet) {
  const spans: Decoration[] = [];
  doc.nodesBetween(from, to, (node, pos) => {
    if (!node.isTextblock) return true;
    const end = pos + node.nodeSize;
    const old = set.find(pos + 1, end - 1);
    if (old.length) set = set.remove(old);
    const language = node.attrs.language;
    if (node.type.name !== 'codeBlock' || !language || !syntax.registered(language)) return false;
    const tree = syntax.highlight(language, node.textContent);
    let cursor = pos + 1;
    function visit(part: (typeof tree.children)[number]) {
      if (part.type === 'text') cursor += part.value.length;
      if (part.type !== 'element') return;
      const start = cursor;
      part.children.forEach(visit);
      const classes = part.properties.className;
      if (cursor > start && Array.isArray(classes))
        spans.push(Decoration.inline(start, cursor, { class: classes.join(' ') }));
    }
    tree.children.forEach(visit);
    return false;
  });
  return set.add(doc, spans);
}

export const NoteCodeBlock = CodeBlock.extend({
  addProseMirrorPlugins() {
    return [
      ...(this.parent?.() ?? []),
      new Plugin<DecorationSet>({
        state: {
          init: (_, { doc }) => highlight(doc, 0, doc.content.size, DecorationSet.empty),
          apply(tr, set) {
            if (!tr.docChanged) return set;
            const mapped = set.map(tr.mapping, tr.doc);
            const start = tr.before.content.findDiffStart(tr.doc.content);
            const end = tr.before.content.findDiffEnd(tr.doc.content);
            if (start == null || !end) return mapped;
            // A deletion can leave a zero-width range inside a code block.
            return highlight(
              tr.doc,
              Math.max(0, start - 1),
              Math.min(tr.doc.content.size, Math.max(start, end.b) + 1),
              mapped,
            );
          },
        },
        props: {
          decorations(state) {
            return this.getState(state);
          },
        },
      }),
    ];
  },
  addNodeView() {
    return ({ node, editor, getPos }) => {
      const dom = document.createElement('div');
      dom.className = 'note-code';
      // Keep the editable code DOM stable while React owns only the controls.
      const bar = new ReactRenderer(NoteCodeBar, {
        editor,
        className: 'note-code-bar',
        props: {
          language: node.attrs.language || 'plaintext',
          languages,
          getSource: () => node.textContent,
          onLanguageChange(language: string) {
            const pos = getPos();
            if (pos == null || !editor.isEditable) return;
            editor.view.dispatch(editor.state.tr.setNodeAttribute(pos, 'language', language));
          },
        },
      });
      bar.element.contentEditable = 'false';
      dom.append(bar.element);
      const pre = dom.appendChild(document.createElement('pre'));
      const contentDOM = pre.appendChild(document.createElement('code'));
      function update(next: Node) {
        if (next.type !== node.type) return false;
        node = next;
        bar.updateProps({ language: node.attrs.language || 'plaintext' });
        pre.dataset.blockId = node.attrs.blockId || '';
        pre.style.color = node.attrs.textColor || '';
        pre.style.backgroundColor = node.attrs.backgroundColor || '';
        return true;
      }
      update(node);
      return {
        dom,
        contentDOM,
        update,
        stopEvent: (event) => bar.element.contains(event.target as HTMLElement),
        ignoreMutation: (mutation) =>
          mutation.type !== 'selection' && !contentDOM.contains(mutation.target),
        destroy: () => bar.destroy(),
      };
    };
  },
});
