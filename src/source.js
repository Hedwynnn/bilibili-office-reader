const SOURCE_SELECTOR = '.bili-dyn-item, .bili-dyn-list__item';
const REFERENCE = '.bili-dyn-item__orig, .bili-dyn-content__orig__reference, .bili-dyn-content__forw__orig';
const COMMENTS = 'bili-comments, .bili-comments, .bili-comment-container, .reply-list, [class*="comment-container"]';
const RICH = '.bili-rich-text, .bili-rich-text__content';
const TIMESTAMP = '.bili-dyn-time, .bili-dyn-title__pub-time, [data-module="time"]';
const SOURCE_ATTRS = ['data-did', 'data-dynamic-id', 'data-dynamic-id-str', 'data-opus-id'];
const HIDDEN = '[hidden], [aria-hidden="true"], [style*="display: none"], [style*="display:none"]';

function owned(root, selector, exclude = '') {
  return [...root.querySelectorAll(selector)].filter(el =>
    el.closest(SOURCE_SELECTOR) === root && !el.closest(REFERENCE) && (!exclude || !el.closest(exclude)));
}

function firstOwned(root, selectors, exclude = COMMENTS) {
  for (const selector of selectors) {
    const first = owned(root, selector, exclude)[0];
    if (first) return first;
  }
  return null;
}

function readText(element, exclude = '', control = null) {
  if (!element) return '';
  if (!element.firstElementChild) return clean(element.textContent);
  // Walk text nodes without cloning images or forcing layout on the page behind the reader.
  const ignored = HIDDEN + ', script, style, svg, .bili-rich-text__action' + (exclude ? ', ' + exclude : '');
  const parts = [];
  function visit(parent) {
    for (const child of parent.childNodes) {
      if (child === control) continue;
      if (child.nodeType === 3) parts.push(child.data);
      else if (child.nodeType === 1 && !child.matches(ignored)) {
        if (child.tagName === 'BR') parts.push('\n');
        else if (child.tagName === 'IMG') parts.push(child.alt);
        else {
          const block = /^(?:P|DIV|LI|H[1-6])$/.test(child.tagName);
          if (block && parts.length && !parts.at(-1).endsWith('\n')) parts.push('\n');
          visit(child);
          if (block) parts.push('\n');
        }
      }
    }
  }
  visit(element);
  return clean(parts.join(''));
}

function dynamicIdFromLink(value) {
  if (!value) return '';
  try {
    const url = new URL(value, location.href);
    if (!/^https?:$/.test(url.protocol)) return '';
    if (url.hostname === 't.bilibili.com') return url.pathname.match(/^\/(\d+)\/?$/)?.[1] || '';
    if (['www.bilibili.com', 'm.bilibili.com'].includes(url.hostname)) {
      return url.pathname.match(/^\/(?:opus|dynamic)\/(\d+)\/?$/)?.[1] || '';
    }
  } catch { /* A native link may still be incomplete during hydration. */ }
  return '';
}

function dynamicIdOf(root) {
  const wrapper = root.closest('.bili-dyn-list__item');
  const meta = owned(root, '[data-did], [data-dynamic-id], [data-dynamic-id-str], [data-url], ' + TIMESTAMP,
    COMMENTS + ', ' + RICH + ', .bili-dyn-content');
  for (const el of [root, wrapper, ...meta]) {
    if (!el) continue;
    for (const attr of SOURCE_ATTRS) {
      const id = el.getAttribute(attr);
      if (isId(id)) return id;
    }
    const id = dynamicIdFromLink(el.getAttribute('data-url')) ||
      (el.matches(TIMESTAMP) && dynamicIdFromLink(el.closest('a[href]')?.href || el.querySelector('a[href]')?.href));
    if (id) return id;
  }
  return '';
}

function originalLink(item) {
  if (item.articleLink) return item.articleLink;
  if (item.dynamicId) return `https://www.bilibili.com/opus/${item.dynamicId}`;
  if (item.params?.type === '17') return `https://www.bilibili.com/opus/${item.params.oid}`;
  if (item.article && item.params?.type === '12') return 'https://www.bilibili.com/read/cv' + item.params.oid;
  return item.videoLink || '';
}

function articleAddress(value) {
  if (!value) return '';
  try {
    const url = new URL(value, location.href);
    if (url.hostname !== 'www.bilibili.com' || !/^https?:$/.test(url.protocol) ||
      !/^\/(?:opus\/\d+|read\/cv\d+)\/?$/.test(url.pathname)) return '';
    return 'https://www.bilibili.com' + url.pathname.replace(/\/$/, '');
  } catch { return ''; }
}

function articleLinkOf(node, control) {
  const cards = owned(node, 'a[class*="card-article"], a[class*="card-opus"], [class*="card-article"] a[href], ' +
    '[class*="card-opus"] a[href], [data-opus-id], [class*="card-article"][data-url], [class*="card-opus"][data-url], ' +
    '.bili-dyn-content > a[href*="/read/cv"], .bili-dyn-content > a[href*="/opus/"], ' +
    '.bili-dyn-time a[href*="/read/cv"], a.bili-dyn-time[href*="/read/cv"]', COMMENTS + ', ' + RICH);
  for (const el of [control, control?.closest('a[href], [data-url]'), ...cards]) {
    if (!el) continue;
    const address = articleAddress(el.getAttribute('href') || el.getAttribute('data-url'));
    if (address) return address;
    if (isId(el.dataset.opusId)) return 'https://www.bilibili.com/opus/' + el.dataset.opusId;
  }
  return '';
}

function findExpandControl(root, probe = false) {
  const labels = /^(?:展开(?:全文)?|收起(?:全文)?|(?:查看|阅读)?全文)$/;
  const exclude = COMMENTS + ', ' + HIDDEN;
  const action = owned(root, '.bili-rich-text__action, [class*="show-more"], [class*="read-more"], ' +
    '[class*="rich-text"] :is([class*="action"], [class*="expand"], [class*="fold"], [class*="toggle"], [aria-expanded])', exclude)
    .find(el => labels.test(clean(el.textContent)));
  const control = action || owned(root, 'button, a, .bili-rich-text > span, [role="button"]', exclude).find(el =>
    labels.test(clean(el.textContent)) && !el.matches('.bili-rich-text__content'));
  if (control || !probe) return control;
  // Only probe styles on demand. A pointer inherited from the entire card is not a control.
  return owned(root, '[class*="rich-text"] :is(span, div):last-child', exclude).find(el =>
    /^展开(?:全文)?$/.test(clean(el.textContent)) && (typeof el.onclick === 'function' ||
      (getComputedStyle(el).cursor === 'pointer' && getComputedStyle(el.parentElement).cursor !== 'pointer')));
}

function findCommentControl(root) {
  const actions = owned(root, '.bili-dyn-action, [class*="action-comment"], [class*="dyn-action"]', COMMENTS + ', ' + RICH);
  return actions.find(el => el.matches('.comment, [class*="action-comment"], [class*="dyn-action"][class*="comment"]')) ||
    actions.find(el => /评论/.test(el.getAttribute('aria-label') || el.title || clean(el.textContent)));
}

function commentParams(root, dynamicId = dynamicIdOf(root)) {
  const element = firstOwned(root, ['bili-comments[data-params]'], RICH);
  const [type, oid] = (element?.getAttribute('data-params') || '').split(',').map(clean);
  if (type === '17' && dynamicId && dynamicId !== oid) return null;
  return isId(type) && isId(oid) ? { type, oid } : null;
}

function isLocked(root) {
  const ignored = RICH + ', ' + COMMENTS + ', ' + HIDDEN;
  const candidates = owned(root, '[class*="charging"], [class*="paywall"], [class*="locked"], [class*="onlyfans"]', ignored);
  const gate = candidates.some(el => {
    const label = readText(el, ignored + ', ' + REFERENCE);
    return /解锁观看|充电后(?:可见|查看|观看)|充电可见|加入当前UP主|开通后查看|立即解锁/.test(label);
  });
  return gate || owned(root, 'button, [role="button"], a', ignored).some(el =>
    /^(?:充电后(?:可见|查看|观看)|充电可见|充电解锁(?:观看)?)$/.test(clean(el.textContent)));
}

function extractSource(node, previous) {
  const time = readText(firstOwned(node, [TIMESTAMP, '[class*="pub-time"], [class*="dyn-time"]']));
  let dynamicId = dynamicIdOf(node);
  if (firstOwned(node, ['.bili-dyn-card-live, [class*="dyn-card-live"], [class*="live-card"]']) ||
    /^(直播了|正在直播|直播中)$/.test(time)) return { skip: 'live', dynamicId };
  if (isLocked(node)) return { skip: 'charging', dynamicId };

  const authorNode = firstOwned(node, ['.bili-dyn-title__text', '.bili-dyn-title', '[class*="dyn-title"], [class*="author"]'], COMMENTS + ', ' + RICH);
  const author = readText(authorNode) || '未知用户';
  const authorLink = authorNode?.closest('a[href]') || firstOwned(node, [
    '.bili-dyn-title a[href*="space.bilibili.com/"]', 'a[href*="space.bilibili.com/"]'
  ], COMMENTS + ', ' + RICH + ', .bili-dyn-content');
  const authorId = authorLink?.href?.match(/^https?:\/\/space\.bilibili\.com\/(\d+)(?:[/?#]|$)/)?.[1] || '';
  const expand = findExpandControl(node);
  const action = clean(expand?.textContent);
  const articleLink = articleLinkOf(node, expand);
  dynamicId ||= dynamicIdFromLink(articleLink);
  const video = firstOwned(node, ['.bili-dyn-card-video__title', '[class*="dyn-card-video"] [class*="title"]', '.bili-dyn-card-video__desc']);
  const title = readText(video);
  const href = firstOwned(node, ['a.bili-dyn-card-video[href]', '.bili-dyn-card-video a[href]'])?.href || '';
  const videoLink = /^https:\/\/www\.bilibili\.com\/video\/(?:BV\w+|av\d+)/i.test(href) ? href : '';
  const hasVideo = Boolean(video || videoLink || firstOwned(node, ['[class*="dyn-card-video"]']));
  const images = owned(node, '.bili-album img, [class*="gallery"] img, [class*="album"] img', COMMENTS + ', ' + RICH).length;
  const rich = firstOwned(node, ['.bili-rich-text__content', '.bili-rich-text', '.bili-dyn-content__orig__desc', '[class*="rich-text"]']);
  const articleTitle = readText(firstOwned(node, ['.bili-dyn-card-article__title, .bili-dyn-card-opus__title']));
  let content = readText(rich, '', expand) || title;
  if (articleTitle && !content.startsWith(articleTitle)) content = clean(articleTitle + '\n' + content);
  if (!content && !hasVideo) {
    const fallback = firstOwned(node, ['.bili-dyn-content']);
    content = readText(fallback, REFERENCE + ', ' + COMMENTS + ', ' + SOURCE_SELECTOR + ', button, .bili-album', expand);
  }
  // A trailing image placeholder can otherwise hide the final control.
  content = clean(content.replace(/^\s*\[图片\]\s*(?=$|(?:展开|收起)(?:全文)?$)/gm, '\n\n'));
  const article = !!(articleTitle || articleLink) || /投稿了(?:文章|专栏)|发布了文章/.test(time) ||
    /^(查看|阅读)?全文$/.test(action) || /(?:…|\.{3})\s*(?:查看|阅读)?全文$/.test(content);
  // A toggle can be plain text in the last line, including on unlocked supporter posts.
  // Require a boundary so a sentence like “故事从这里展开” stays intact.
  const tail = content.match(/(?:\n|(?<=…|\.{3}))[^\S\n]*((?:展开|收起)(?:全文)?)$/) ||
    (article && content.match(/(?<=[。！？!?\]】])[^\S\n]*(展开|收起)$/));
  if (tail) content = content.slice(0, tail.index).trimEnd();
  const toggle = action || tail?.[1] || '';
  const expanded = /^收起/.test(toggle);
  const truncated = /(?:\s|…|\.{3})(?:查看|阅读)?全文$|(?:…|\.{3})$/.test(content);
  if (article) {
    content = content.replace(/(?:\s|(?<=…|\.{3}))(?:展开全文|收起全文|查看全文|阅读全文|全文)$/, '').trimEnd();
  }
  if (!content) return { skip: 'empty', dynamicId };
  const params = commentParams(node, dynamicId);
  const commentCount = readText(findCommentControl(node)).match(/\d+(?:[,.]\d+)*(?:万|亿|[kKwW])?\+?/)?.[0] || '';
  const samePost = previous && !previous.skip && previous.author === author && previous.authorId === authorId &&
    (!previous.params || !params || (previous.params.oid === params.oid && previous.params.type === params.type)) &&
    (previous.content === content || (previous.expandable && (previous.expanded !== expanded ||
      content.startsWith(previous.content.replace(/(?:…|\.{3})$/, '')))));
  // Never coerce a Bilibili ID to Number. Keep a node's fallback key through expansion and time changes.
  const key = dynamicId ? 'dynamic:' + dynamicId
    : samePost && !previous.dynamicId ? previous.key
    : params?.type === '17' ? 'dynamic:' + params.oid
    : JSON.stringify([authorId || author, time, content, title]);
  return {
    key, author, authorId, time, dynamicId, params, content, videoLink, article, articleLink,
    title: title !== content ? title : '', commentCount, expanded, images,
    expandable: !!toggle || (article && (truncated || !!articleLink || !!articleTitle)),
    kind: hasVideo ? 'video' : images ? 'image' : 'text'
  };
}

function findRefreshControl() {
  const controls = [...document.querySelectorAll(
    '.bili-dyn-list__notification, [class*="new-dynamic"], [class*="refresh"], .bili-dyn-list-tabs__item'
  )].filter(el => !el.closest(SOURCE_SELECTOR + ', [hidden], [aria-hidden="true"]') && !el.disabled);
  return controls.find(el => /新动态|点击刷新|刷新动态/.test(clean(el.textContent))) ||
    controls.find(el => el.matches('.bili-dyn-list-tabs__item.active, .bili-dyn-list-tabs__item[class*="active"]'));
}

function createSource(onChange) {
  const cache = new WeakMap();
  const dirty = new WeakSet();
  const sourceByKey = new Map();
  let timer = 0;

  function invalidate(node) {
    if (!node) return;
    dirty.add(node);
    if (node.matches('.bili-dyn-list__item')) node.querySelectorAll('.bili-dyn-item').forEach(el => dirty.add(el));
  }

  function changed(records) {
    let relevant = false;
    for (const record of records) {
      const target = record.target.nodeType === 1 ? record.target : record.target.parentElement;
      const node = target?.closest(SOURCE_SELECTOR);
      if (node) {
        invalidate(node);
        relevant = true;
        continue;
      }
      for (const el of [...record.addedNodes, ...record.removedNodes]) {
        if (el.nodeType !== 1) continue;
        if (el.matches(SOURCE_SELECTOR)) { invalidate(el); relevant = true; }
        else if (el.querySelector(SOURCE_SELECTOR)) {
          el.querySelectorAll(SOURCE_SELECTOR).forEach(invalidate);
          relevant = true;
        }
      }
    }
    if (relevant && !timer) timer = setTimeout(() => { timer = 0; onChange(); }, 100);
  }

  const observer = new MutationObserver(changed);
  observer.observe(document.body, {
    subtree: true, characterData: true, childList: true, attributes: true,
    attributeFilter: [...SOURCE_ATTRS, 'href', 'data-url', 'data-params', 'hidden', 'aria-hidden']
  });

  function scan() {
    const items = [], skipped = { live: 0, charging: 0, empty: 0 };
    const blocked = new Set();
    sourceByKey.clear();
    let first = null;
    for (const node of document.querySelectorAll(SOURCE_SELECTOR)) {
      if (node.parentElement?.closest('.bili-dyn-item') || node.closest(REFERENCE)) continue;
      if (node.matches('.bili-dyn-list__item') && node.querySelector('.bili-dyn-item')) continue;
      first ||= node;
      let item = cache.get(node);
      if (!item || dirty.has(node)) {
        const previous = item;
        item = extractSource(node, previous);
        if (item.skip === 'charging' && !item.dynamicId) item.blockedKey = previous?.key || previous?.blockedKey;
        if (previous && previous.key === item.key && !item.skip && Object.keys(item).every(key =>
          key === 'params' ? item.params?.oid === previous.params?.oid && item.params?.type === previous.params?.type :
          previous[key] === item[key])) item = previous;
        cache.set(node, item);
        dirty.delete(node);
      }
      if (item.skip) {
        skipped[item.skip]++;
        if (item.skip === 'charging' && (item.dynamicId || item.blockedKey)) {
          blocked.add(item.dynamicId ? 'dynamic:' + item.dynamicId : item.blockedKey);
        }
      } else if (!sourceByKey.has(item.key)) {
        sourceByKey.set(item.key, node);
        items.push(item);
      }
    }
    return { items, first, skipped, blocked };
  }

  function getNode(item) {
    const node = sourceByKey.get(item.key);
    if (!node?.isConnected) return null;
    if (dirty.has(node) || dynamicIdOf(node) !== item.dynamicId) {
      if (extractSource(node, cache.get(node)).key !== item.key) return null;
    }
    return node;
  }

  function dispose() {
    observer.disconnect();
    clearTimeout(timer);
    sourceByKey.clear();
  }
  return { scan, getNode, dispose };
}
