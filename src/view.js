const symbols = {
  mark: 'M3 5.5 12 2l9 3.5-9 3.6zM3 11.8l9 3.6 9-3.6M3 18l9 3.6 9-3.6',
  search: 'M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0ZM16 16l5 5',
  close: 'M6 6l12 12M6 18 18 6',
  refresh: 'M20 11A8 8 0 0 0 6.2 6L4 8m0-5v5h5M4 13a8 8 0 0 0 13.8 5L20 16m0 5v-5h-5',
  settings: 'M3 7h3m5 0h10M3 17h10m5 0h3M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Zm7 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z',
  original: 'M13 4H4v16h9M9 12h12m-4-4 4 4-4 4',
  outside: 'M6 18 18 6M7 6h11v11',
  group: 'M3 6a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  all: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  ungrouped: 'M4 6h16M4 12h16M4 18h9',
  bell: 'M6 9a6 6 0 0 1 12 0c0 5 2 6 2 8H4c0-2 2-3 2-8ZM10 20q2 2 4 0',
  tag: 'M3 4v8l9.5 9.5 9-9L12 3H4zM8 8h.1',
  comment: 'M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-8l-6 3zM8 9h8M8 13h5',
  down: 'M6 9l6 6 6-6',
  up: 'M6 15l6-6 6 6',
  top: 'M12 20V5M5 12l7-7 7 7',
  manage: 'M4 15 15 4a2.83 2.83 0 0 1 4 4L8 19l-5 1zM13 6l4 4M13 20h7'
};

function icon(name) {
  return `<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7"><path d="${symbols[name]}"/></svg>`;
}

function layout() {
  return `<style>${READER_CSS}</style>
    <div id="app">
      <button class="skip" data-cmd="skip">跳到动态列表</button>
      <header class="mast">
        <div class="mast-inner">
          <h1>${icon('mark')}信息动态</h1>
          <div class="search">
            ${icon('search')}<input type="search" id="search" name="search" aria-label="搜索已加载的动态或 UP 主"
              placeholder="搜索动态或作者…" autocomplete="off" spellcheck="false">
            <button data-cmd="clear-search" class="icon" aria-label="清空搜索" hidden>${icon('close')}</button>
          </div>
          <div class="tools">
            <button class="tool" data-cmd="settings" title="阅读设置" aria-label="阅读设置">${icon('settings')}<span>设置</span></button>
            <button class="tool" data-cmd="original" title="返回 B 站原版 (Alt+B)" aria-label="返回 B 站原版">${icon('original')}<span>原版</span></button>
          </div>
        </div>
      </header>
      <div class="workspace">
        <nav id="groups" aria-label="UP 主分组">
          <div class="nav-head"><h2>我的分组</h2></div>
          <div class="group-list"></div>
          <button class="manage" data-cmd="manage">${icon('manage')}管理分组</button>
          <div class="stats"></div>
        </nav>
        <main>
          <div class="toolbar">
            <select id="group-select" name="group" aria-label="按 UP 主分组筛选"></select>
            <button data-cmd="manage" class="icon compact-manage" title="管理分组" aria-label="管理分组">${icon('manage')}</button>
            <div class="filters" role="group" aria-label="内容类型">
              ${[...filterLabels].map(([key, label]) => `<button data-filter="${key}">${label}</button>`).join('')}
            </div>
            <div class="updates">
              <span id="refresh-status" role="status" aria-live="polite"></span>
              <div class="pending" aria-live="polite" hidden><button data-cmd="reveal"></button></div>
              <button class="check" data-cmd="check" title="检查更新" aria-label="检查更新">${icon('refresh')}<span>检查更新</span></button>
            </div>
          </div>
          <div id="scroll" tabindex="0" role="region" aria-label="动态列表">
            <div id="feed"></div>
            <div class="empty" hidden><h2></h2><p></p>
              <button data-cmd="reset" class="secondary">清除筛选</button></div>
            <footer class="feed-footer"><button data-cmd="more" class="secondary">加载更早动态</button></footer>
          </div>
          <button data-cmd="top" class="icon top" aria-label="回到顶部" title="回到顶部" hidden>${icon('top')}</button>
        </main>
        <aside id="comments" aria-labelledby="comment-title" hidden></aside>
      </div>
    </div>
    <div id="modal" hidden></div><div id="toast" role="status" aria-live="polite"></div>`;
}

function renderGroups(root, value, counts) {
  const buttons = root.querySelector('.group-list'), select = root.querySelector('#group-select');
  const entries = [
    ['all', '全部 UP 主', 'all'],
    ...value.groups.map(name => [name, name, 'group']),
    ['ungrouped', '未分组', 'ungrouped']
  ];
  const html = entries.map(([name, label, glyph]) => {
    const alert = value.alertGroups.includes(name) ? `<span class="alert-icon" title="已开启提醒">${icon('bell')}</span>` : '';
    return `<button data-group="${esc(name)}" title="${esc(label)}" aria-pressed="${value.groupFilter === name}">
      ${icon(glyph)}<span class="group-name">${esc(label)}</span>${alert}<span class="count">${counts.get(name) || 0}</span></button>`;
  }).join('');
  if (buttons.signature !== html) {
    const focus = root.activeElement;
    const group = buttons.contains(focus) ? focus.dataset.group : null;
    buttons.innerHTML = html;
    buttons.signature = html;
    if (group) [...buttons.children].find(button => button.dataset.group === group)?.focus({ preventScroll: true });
  }
  if (select.groups !== value.groups) {
    select.innerHTML = entries.map(([name, label]) => `<option value="${esc(name)}">${esc(label)}</option>`).join('');
    select.groups = value.groups;
  }
  select.value = value.groupFilter;
}

function itemMarkup(item, groups, body) {
  const { author, time, title, article, images, kind } = item;
  const tags = groups.map(name => `<button class="tag" data-group="${esc(name)}">${esc(name)}</button>`).join('');
  const type = article ? '文章' : kind === 'video' ? '视频' : images ? '图片 ' + images : '';
  const stamp = time.replace(/\s*[·•]?\s*(?:投稿了(?:文章|专栏|视频)|发布了文章)$/, '').trim();
  const url = originalLink(item);
  const linkText = article ? '打开原文' : url && url === item.videoLink ? '打开视频' : '打开原动态';
  let content = body.text, heading = '';
  if (article && content.includes('\n')) {
    const first = clean(content.split('\n', 1)[0]);
    if (first && first.length <= 72) {
      heading = first;
      content = content.slice(content.indexOf('\n') + 1).trim();
      if (articleKey(content.split('\n', 1)[0]) === articleKey(first)) content = content.slice(content.split('\n', 1)[0].length).trim();
    }
  }
  const expandText = body.loading ? '取消加载' : body.error ? '重试展开' : body.expanded ? '收起全文' : '展开全文';
  const paragraphs = content.split(/\n\s*\n/).map(line => `<p>${esc(line)}</p>`).join('\n\n');
  return `<header class="byline${body.expanded ? ' sticky' : ''}">
      <strong>${esc(author)}</strong>${tags}
      <span class="meta">${esc([stamp, type].filter(Boolean).join(' · '))}</span>
      ${body.expanded ? `<button class="quick-fold" data-cmd="fold" aria-expanded="true">收起全文${icon('up')}</button>` : ''}
      <button data-cmd="assign" class="assign" title="设置分组" aria-label="给${esc(author)}设置分组">${icon('tag')}<span>分组</span></button>
    </header>
    <div class="post-body">
      ${heading ? `<h3>${esc(heading)}</h3>` : ''}<div class="prose paragraphs">${paragraphs}</div>
      ${title ? `<div class="video-title">${esc(title)}</div>` : ''}
    </div>
    ${body.loading || body.error ? `<p class="post-status" role="status">${esc(body.error || '正在读取全文…')}</p>` : ''}
    <footer class="actions">
      ${body.complete ? '<span role="status">已是全文</span>' : ''}
      ${body.expandable ? `<button data-cmd="expand" aria-expanded="${body.expanded}">${expandText}${icon(body.expanded ? 'up' : 'down')}</button>` : ''}
      <button data-cmd="comment" aria-controls="comments" aria-expanded="false">${icon('comment')}<span></span></button>
      ${url ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${linkText}${icon('outside')}</a>`
        : `<button data-cmd="open">${linkText}${icon('outside')}</button>`}
    </footer>`;
}

// Keep existing nodes and selections intact when only counts, other cards or the drawer change.
function createFeed(root, container) {
  const rows = new Map();
  const owners = new WeakMap();

  function draw(items, activeKey) {
    const keep = new Set(items.map(({ item }) => item.key));
    for (const [key, row] of rows) {
      if (keep.has(key)) continue;
      row.node.remove();
      rows.delete(key);
    }
    let cursor = container.firstElementChild;
    for (const { item, groups, body } of items) {
      const key = item.key;
      let row = rows.get(key);
      if (!row) {
        const node = document.createElement('article');
        node.className = 'post';
        row = { node };
        rows.set(key, row);
        owners.set(node, row);
      }
      const { node } = row;
      if (row.item !== item || row.groups !== groups || row.text !== body.text ||
        row.loading !== body.loading || row.error !== body.error || row.expanded !== body.expanded || row.complete !== body.complete) {
        const focus = root.activeElement;
        const command = node.contains(focus) && focus.dataset.cmd;
        node.innerHTML = itemMarkup(item, groups, body);
        Object.assign(row, { item, groups, text: body.text, loading: body.loading, error: body.error, expanded: body.expanded, complete: body.complete });
        row.button = node.querySelector('[data-cmd="comment"]');
        row.active = null;
        if (command) {
          const control = node.querySelector(`[data-cmd="${command === 'fold' ? 'expand' : command}"]`);
          (control || row.button).focus({ preventScroll: true });
        }
      }
      if (row.active !== (key === activeKey)) {
        row.active = key === activeKey;
        row.button.setAttribute('aria-expanded', String(row.active));
        setText(row.button.querySelector('span'), row.active ? '收起评论' : '查看评论' + (item.commentCount ? ' ' + item.commentCount : ''));
        node.classList.toggle('selected', row.active);
      }
      if (node !== cursor) container.insertBefore(node, cursor);
      cursor = node.nextElementSibling;
    }
  }
  return { draw, itemFor: target => owners.get(target.closest('.post'))?.item };
}
