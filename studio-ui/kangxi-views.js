// The Studio shell uses CSS variables. Embedded project documents keep their own
// Latin stacks, including headings, code and controls. Touch declarations only.
const base = new URL('../', import.meta.url);
const href = new URL('kangxi.css', import.meta.url).href;
const family = '"Studio Kangxi"';
const heads = new WeakSet();

function prepend(style) {
  const stack = style.fontFamily;
  if (!stack || stack.includes('Studio Kangxi') || /^(inherit|initial|revert(-layer)?|unset)$/.test(stack)) return;
  style.setProperty('font-family', family + ', ' + stack, style.getPropertyPriority('font-family'));
}

function applyRules(list) {
  for (const rule of list) {
    if (rule.type === CSSRule.STYLE_RULE) prepend(rule.style);
    if (rule.cssRules) applyRules(rule.cssRules);
  }
}

function styleSheet(sheet) {
  if (!sheet || sheet.href === href) return;
  try { applyRules(sheet.cssRules); } catch (err) {
    // Cross-origin styles stay under the control of their owner.
    if (err.name !== 'SecurityError') throw err;
  }
}

function frameReady(frame) {
  const child = frame.contentDocument;
  if (!child || child === document) return;
  if (child.URL === 'about:srcdoc' || child.URL.startsWith(base.href)) follow(child);
}

function install(doc) {
  const head = doc.head;
  if (!head || heads.has(head)) return;
  heads.add(head);
  const shell = !!doc.getElementById('accessPanel');
  doc.addEventListener('load', event => {
    const el = event.target;
    if (el.tagName === 'IFRAME') frameReady(el);
    if (!shell && el.tagName === 'LINK') styleSheet(el.sheet);
  }, true);
  doc.querySelectorAll('iframe').forEach(frameReady);
  if (shell) return;

  // Standalone projects can assemble a new document, or load their CSS later.
  if (![...doc.styleSheets].some(s => s.href === href)) {
    const link = doc.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    head.append(link);
  }
  for (const sheet of doc.styleSheets) styleSheet(sheet);
  for (const el of doc.querySelectorAll('[style*="font"]')) prepend(el.style);
  const fallback = doc.createElement('style');
  fallback.textContent = ':where(html){font-family:"Studio Kangxi",serif}';
  head.prepend(fallback);
  new MutationObserver(records => {
    for (const record of records) for (const node of record.addedNodes) {
      if (node.nodeName === 'STYLE') styleSheet(node.sheet);
    }
  }).observe(head, {childList:true});
}

function follow(doc) {
  if (doc.head && heads.has(doc.head)) return;
  // document.open() replaces the root and clears load listeners. Observe only
  // the document and root children, never interactive content or text.
  let root;
  const observer = new MutationObserver(sync);
  function sync() {
    if (root !== doc.documentElement) {
      root = doc.documentElement;
      observer.disconnect();
      observer.observe(doc, {childList:true});
      if (root) observer.observe(root, {childList:true});
    }
    if (doc.body) install(doc);
  }
  observer.observe(doc, {childList:true});
  sync();
}
follow(document);

