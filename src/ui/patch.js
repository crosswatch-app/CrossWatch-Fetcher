/* src/ui/patch.js */
/* CrossWatch Fetcher - Changes only what is different in the window */
/* Copyright (c) 2025-2026 CrossWatch / Cenodude (https://github.com/cenodude/CrossWatch) */
const keyOf = node => node.getAttribute?.("data-key") ?? "";
const alike = (left, right) => left.nodeName === right.nodeName && keyOf(left) === keyOf(right);

function attributes(from, to) {
  for (const {name} of [...from.attributes]) if (name !== "data-enter" && !to.hasAttribute(name)) from.removeAttribute(name);
  for (const {name, value} of to.attributes) if (from.getAttribute(name) !== value) from.setAttribute(name, value);
}

function children(from, to) {
  const wanted = [...to.childNodes];
  wanted.forEach((next, index) => {
    const now = from.childNodes[index];
    if (!now) return from.append(next);
    if (!alike(now, next)) {
      if (keyOf(now) && keyOf(next)) next.setAttribute("data-enter", "");
      return now.replaceWith(next);
    }
    if (next.nodeType !== Node.ELEMENT_NODE) {
      if (now.data !== next.data) now.data = next.data;
      return;
    }
    attributes(now, next);
    children(now, next);
  });
  while (from.childNodes.length > wanted.length) from.lastChild.remove();
}

export function patch(host, html) {
  const template = document.createElement("template");
  template.innerHTML = html;
  children(host, template.content);
}
