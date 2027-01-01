// Small Markdown subset built from DOM nodes only, so message text can never become markup.
const INLINE = /(`[^`\n]+`)|\*\*([^\n]+?)\*\*|(https?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]'])/g;

function inline(parent, text) {
  let last = 0;
  for (const m of text.matchAll(INLINE)) {
    parent.append(text.slice(last, m.index));
    last = m.index + m[0].length;
    if (m[1]) parent.append(Object.assign(document.createElement('code'), { textContent: m[1].slice(1, -1) }));
    else if (m[2]) parent.append(Object.assign(document.createElement('strong'), { textContent: m[2] }));
    else parent.append(Object.assign(document.createElement('a'), { href: m[3], textContent: m[3], target: '_blank', rel: 'noopener noreferrer' }));
  }
  parent.append(text.slice(last));
}

export function markdown(text) {
  const out = document.createDocumentFragment();
  const block = (tag, to = out) => {
    const node = document.createElement(tag);
    node.dir = 'auto';
    to.append(node);
    return node;
  };
  let open = null; // paragraph or list still accepting lines
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.startsWith('```')) {
      const code = [];
      while (++i < lines.length && !lines[i].startsWith('```')) code.push(lines[i]);
      const pre = block('pre');
      pre.dir = 'ltr';
      pre.append(Object.assign(document.createElement('code'), { textContent: code.join('\n') }));
      open = null;
      continue;
    }
    const heading = line.match(/^#{1,4}\s+(.+)/);
    const item = line.match(/^\s*(?:([-*•])|(\d{1,3})[.)])\s+(.+)/);
    if (!line.trim()) open = null;
    else if (heading) { inline(block('h3'), heading[1]); open = null; }
    else if (item) {
      const tag = item[1] ? 'UL' : 'OL';
      if (open?.tagName !== tag) {
        open = block(tag);
        if (item[2]) open.start = Number(item[2]);
      }
      inline(block('li', open), item[3]);
    } else {
      if (open?.tagName === 'P') open.append(document.createElement('br'));
      else open = block('p');
      inline(open, line);
    }
  }
  return out;
}
