const API = 'https://api.bilibili.com';
const abortError = () => new DOMException('已取消', 'AbortError');

function request(url, signal) {
  if (!url.startsWith(API + '/x/') && !articleAddress(url)) throw Error('无法识别原文地址');
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(abortError());
    let handle;
    const timeout = setTimeout(() => cancel(Error('连接超时，请重试')), 12000);
    function done(error, response) {
      clearTimeout(timeout);
      signal.removeEventListener('abort', abort);
      if (error) reject(error);
      else resolve(response);
    }
    function cancel(error) {
      done(error);
      handle?.abort?.();
    }
    const abort = () => cancel(abortError());
    signal.addEventListener('abort', abort, { once: true });
    try {
      handle = GM_xmlhttpRequest({
        method: 'GET', url, timeout: 12000, anonymous: false,
        headers: { Accept: url.startsWith(API + '/') ? 'application/json' : 'text/html' },
        onload(response) {
          if (response.status !== 200) return done(Error(`B 站返回 ${response.status || '网络错误'}，请稍后重试`));
          done(null, response);
        },
        onerror: () => done(Error('连接失败，请检查网络和脚本权限')),
        ontimeout: () => done(Error('连接超时，请重试')),
        onabort: () => done(abortError())
      });
    } catch {
      done(Error('请求未能发出，请检查脚本权限'));
    }
  });
}

async function requestData(path, signal) {
  const { responseText } = await request(API + path, signal);
  let payload;
  try { payload = JSON.parse(responseText); } catch { throw Error('B 站未返回有效数据，请稍后重试'); }
  if (payload?.code === -101) throw Error('登录已失效，请在原页面重新登录');
  if ([-352, -403, -412].includes(payload?.code)) throw Error('B 站暂时限制了访问，请稍后重试');
  if ([12002, 12052].includes(payload?.code)) throw Error('这条动态的评论区已关闭');
  if (payload?.code !== 0 || !payload.data) throw Error(clean(payload?.message).slice(0, 80) || '未能读取数据，请稍后重试');
  return payload.data;
}

// Observe only the card being read. A label change need not mean the text is ready.
function waitForCard(node, read, signal, milliseconds, message) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(abortError());
    const observer = new MutationObserver(check);
    const timeout = setTimeout(() => done(Error(message)), milliseconds);
    const abort = () => done(abortError());
    function done(error, value) {
      clearTimeout(timeout);
      observer.disconnect();
      signal.removeEventListener('abort', abort);
      if (error) reject(error);
      else resolve(value);
    }
    function check() {
      try {
        const value = read();
        if (value) done(null, value);
      } catch (error) { done(error); }
    }
    signal.addEventListener('abort', abort, { once: true });
    observer.observe(node, { subtree: true, childList: true, characterData: true, attributes: true,
      attributeFilter: ['data-params', 'data-did', 'href', 'data-url', 'data-opus-id'] });
    check();
  });
}

function showNativeComments(node) {
  if (firstOwned(node, ['bili-comments, .root-reply-container, .reply-item'], RICH)) return;
  const control = findCommentControl(node);
  if (control && control.getAttribute('aria-expanded') !== 'true') control.click();
}

const proseKey = text => normalizeText(text).replace(/[\s\p{P}\p{S}]/gu, '');
const articleKey = text => text.normalize('NFKC').replace(/\s+/gu, '');

// A card can contain the entire article, with its title omitted or repeated.
// Preserve signs, decimals and punctuation when deciding that two texts are equal.
function matchesArticle(preview, title, body, emoji) {
  const head = articleKey(title);
  const brief = articleKey(preview).replace(/\.{3,}$/, '');
  const same = value => brief === value || brief === head + value || brief === head + head + value;
  let text = articleKey(body);
  if (same(text)) return true;
  for (const label of emoji) text = text.replaceAll(articleKey(label), '');
  return !!text && same(text);
}

function isLonger(full, preview) {
  const lines = preview.split(/\n+/).map(proseKey).filter(Boolean);
  if (lines.length > 1 && lines[0] === lines[1]) lines.shift();
  const next = proseKey(full);
  const previous = lines.join('');
  if (next.length <= previous.length) return false;
  // The feed often repeats the headline, or includes an inline emoji that differs on the article page.
  return !previous || next.includes(previous.slice(0, 16)) ||
    lines.slice(0, 3).some(line => line.length >= 8 && next.includes(line.slice(0, 16)));
}

function articleText(html, address, preview) {
  // Template contents stay inert. Never mount remote nodes, execute page scripts or load their images.
  const template = document.createElement('template');
  template.innerHTML = html;
  const root = template.content;
  const canonical = articleAddress(root.querySelector('link[rel="canonical"]')?.getAttribute('href'));
  if (canonical && canonical !== address && !address.includes('/read/cv')) throw Error('返回的文章与当前动态不一致');
  const body = root.querySelector('.opus-module-content, #article-content, .article-holder');
  if (!body || body.closest(HIDDEN)) throw Error('原文页没有可读正文，请打开原文确认登录和阅读权限');
  const scope = body.closest('.opus-detail, .article-container') || body;
  const gates = scope.querySelectorAll('[class*="paywall"], [class*="charging"], [class*="locked"], [class*="onlyfans"]');
  if ([...gates].some(gate => !gate.closest(HIDDEN) && /解锁|充电后|充电可见|开通后/.test(readText(gate)))) {
    throw Error('正文需要阅读权限，请打开原文确认');
  }
  const title = clean(root.querySelector('.opus-module-title__text, .article-title, h1.title')?.textContent);
  body.querySelectorAll(HIDDEN + ', script, style, template, noscript, iframe, svg, video, audio, button, .opus-para-pic, .img-box')
    .forEach(el => el.remove());
  const emoji = new Set();
  body.querySelectorAll('img').forEach(el => {
    const label = el.closest('[class*="emoji"]') ? clean(el.alt) : '';
    if (label) emoji.add(label);
    el.replaceWith(label);
  });
  body.querySelectorAll('br').forEach(el => el.replaceWith('\n'));
  body.querySelectorAll('p, li, blockquote, pre, h1, h2, h3, h4, h5, h6, div, tr').forEach(el => el.append('\n\n'));
  const paragraphs = clean(body.textContent).split(/\n\s*\n/).map(clean).filter(line => line && line !== '[图片]');
  if (!paragraphs.length) throw Error('这篇文章没有可读的文字正文，请打开原文查看');
  const bodyText = paragraphs.join('\n\n');
  const text = title && articleKey(title) !== articleKey(paragraphs[0]) ? title + '\n\n' + bodyText : bodyText;
  const complete = matchesArticle(preview, title, bodyText, emoji);
  if (/(?:…|\.{3})\s*(?:查看|阅读)?全文$/.test(text) || (!complete && !isLonger(text, preview))) {
    throw Error('原文页只返回了摘要或内容不匹配，请打开原文确认');
  }
  return { text, complete };
}

function createContent(getNode, update) {
  const cache = new Map();

  function view(item) {
    let entry = cache.get(item.key);
    if (entry?.complete && entry.brief !== item.content) {
      cache.delete(item.key);
      entry = null;
    }
    return {
      text: (entry?.expanded || entry?.complete ? entry.full : entry?.brief) || item.content,
      expanded: entry?.expanded ?? item.expanded,
      complete: !!entry?.complete,
      expandable: !entry?.complete && (!!entry || item.expandable),
      error: entry?.error || '', loading: !!entry?.controller
    };
  }

  async function fromArticle(item, signal) {
    let address = articleAddress(originalLink(item));
    const node = getNode(item);
    if (!address && node) {
      // Some cards only expose a public ID after their own comment component mounts.
      showNativeComments(node);
      address = await waitForCard(node, () => {
        if (getNode(item) !== node) throw Error('原列表已更新，请从新列表打开文章');
        return articleAddress(originalLink(extractSource(node, item)));
      }, signal, 4500, '没有找到文章链接，请打开原动态查看');
    }
    if (!address) throw Error('没有找到文章链接，请打开原动态查看');
    const response = await request(address, signal);
    const final = response.finalUrl ? articleAddress(response.finalUrl) : address;
    if (!final || (final !== address && !(address.includes('/read/cv') && final.includes('/opus/')))) {
      throw Error('文章链接已跳转，请打开原文确认');
    }
    return articleText(response.responseText, final, item.content);
  }

  async function load(item, signal) {
    const node = getNode(item);
    const action = node && findExpandControl(node, !item.article);
    const label = clean(action?.textContent);
    // “全文” on article previews usually navigates away. Only click known inline expanders.
    if (action && !action.closest('a[href]') && /^展开(?:全文)?$/.test(label) && !(item.article && originalLink(item))) {
      action.click();
      try {
        return await waitForCard(node, () => {
          const current = extractSource(node, item);
          if (current.key !== item.key) throw Error('原动态已变化，请更新列表后重试');
          if (isLonger(current.content, item.content) || (current.expanded &&
            proseKey(current.content).length > proseKey(item.content).length)) return { text: current.content };
        }, signal, 6500, '原页面没有展开正文，请重试或打开原动态');
      } catch (error) {
        if (signal.aborted || getNode(item) !== node || (!item.article && !articleAddress(originalLink(item)))) throw error;
      }
    }
    return fromArticle(item, signal);
  }

  async function toggle(item) {
    let entry = cache.get(item.key);
    if (!entry) {
      // The user may have expanded this post before enabling the reader.
      const brief = item.expanded ? item.content.slice(0, Math.min(140, Math.ceil(item.content.length / 2))).trimEnd() + '…' : item.content;
      entry = { brief, full: item.expanded ? item.content : '', expanded: item.expanded };
      cache.set(item.key, entry);
    }
    if (entry.controller) {
      entry.controller.abort();
      entry.controller = null;
      update();
      return;
    }
    if (entry.full) {
      entry.expanded = !entry.expanded;
      update();
      return;
    }
    const controller = new AbortController();
    entry.error = '';
    entry.controller = controller;
    update();
    try {
      const { text, complete = false } = await load(item, controller.signal);
      if (controller.signal.aborted) return;
      // Keep the feed's line spacing when the detail page only changes paragraph markup.
      entry.full = complete && !item.article && articleKey(text) === articleKey(item.content) ? item.content : text;
      entry.complete = complete;
      entry.expanded = !complete;
    } catch (error) {
      if (!controller.signal.aborted) entry.error = error.message;
    } finally {
      if (entry.controller === controller) {
        entry.controller = null;
        update();
      }
    }
  }

  function retain(keys) {
    for (const [key, entry] of cache) {
      if (!keys.has(key)) {
        cache.delete(key);
        entry.controller?.abort();
        entry.controller = null;
      }
    }
  }
  return { view, toggle, retain };
}
