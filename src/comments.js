function deepAll(root, selector) {
  const matches = [...root.querySelectorAll(selector)];
  if (root.shadowRoot) matches.push(...deepAll(root.shadowRoot, selector));
  for (const el of root.querySelectorAll('*')) {
    if (el.shadowRoot) matches.push(...deepAll(el.shadowRoot, selector));
  }
  return matches;
}

function visibleComments(node) {
  const area = node && firstOwned(node, [COMMENTS], RICH);
  if (!area) return [];
  if (firstOwned(node, ['bili-comments[data-params]'], RICH) && !commentParams(node)) return [];
  const rows = deepAll(area, '.root-reply-container, .sub-reply-item, bili-comment-renderer, .reply-item, .comment-item');
  if (!rows.length) rows.push(...deepAll(area, 'bili-comment-thread-renderer'));
  const seen = new Set();
  const results = [];
  for (const row of rows) {
    const read = selector => readText(deepAll(row, selector)[0]);
    const author = read('.user-name, .sub-user-name, #user-name, [class*="user-name"], [class*="username"]') || '匿名用户';
    const content = read('.reply-content, .sub-reply-content, #contents, #content, [class*="reply-content"]');
    const id = JSON.stringify([author, content]);
    if (!content || seen.has(id)) continue;
    seen.add(id);
    results.push({ id, author, content, time: read('.reply-time, #pubdate'), isReply: row.matches('.sub-reply-item') });
  }
  return results;
}

async function resolveComments(item, getNode, signal) {
  const node = getNode(item);
  const params = (node && commentParams(node)) || item.params;
  if (params) return params;
  if (item.dynamicId) {
    try {
      const data = await requestData('/x/polymer/web-dynamic/v1/detail?id=' + item.dynamicId, signal);
      const basic = data.item?.basic;
      const type = String(basic?.comment_type);
      if ((!data.item?.id_str || data.item.id_str === item.dynamicId) && isId(type) && isId(basic?.comment_id_str)) {
        return { type, oid: basic.comment_id_str };
      }
      throw Error('未能确认这条动态的评论区');
    } catch (error) {
      if (signal.aborted || !node || !findCommentControl(node)) throw error;
    }
  }
  if (!node) throw Error('原列表已更新，请从新列表打开评论');
  if (!findCommentControl(node) && !firstOwned(node, [COMMENTS], RICH)) throw Error('未找到这条动态的评论入口');
  showNativeComments(node);
  return waitForCard(node, () => {
    if (getNode(item) !== node) throw Error('原列表已更新，请从新列表打开评论');
    return commentParams(node);
  }, signal, 4500, '评论区尚未就绪，请重试或打开原动态');
}

function commentPage(data, state) {
  const { cursor, replies } = data;
  const next = String(cursor?.next ?? '');
  if (typeof cursor?.is_end !== 'boolean' || (replies != null && !Array.isArray(replies)) ||
    (!cursor.is_end && (!/^\d+$/.test(next) ||
      (typeof cursor.next === 'number' && !Number.isSafeInteger(cursor.next))))) {
    throw Error('评论响应不完整，请重试');
  }
  const rows = [], seen = new Set(state.ids);
  function add(reply, isReply) {
    const content = clean(reply?.content?.message);
    if (!content) return;
    const author = clean(reply?.member?.uname) || '匿名用户';
    const id = String(reply.rpid_str || reply.rpid || JSON.stringify([author, reply.ctime, content]));
    if (seen.has(id)) return;
    seen.add(id);
    const time = clean(reply.reply_control?.time_desc) || (reply.ctime ? formatClock(reply.ctime * 1000) : '');
    rows.push({ id, author, content, time, like: Number(reply.like) || 0, isReply });
  }
  for (const reply of replies || []) {
    add(reply, false);
    if (Array.isArray(reply?.replies)) for (const child of reply.replies) add(child, true);
  }
  if (!cursor.is_end && (state.cursors.has(next) || !rows.length)) throw Error('没有取得下一批评论，请稍后重试');
  return { rows, next, end: cursor.is_end, total: Number(cursor.all_count) || 0 };
}

function commentMarkup(row) {
  return `<article class="comment${row.isReply ? ' nested' : ''}">
    <header><strong>${esc(row.author)}</strong><span>${esc(row.time)}</span>
      ${row.like ? `<span class="likes">${esc(row.like)} 赞</span>` : ''}</header>
    <div class="prose">${esc(row.content)}</div></article>`;
}

function createComments({ panel, getNode, update, openOriginal }) {
  const sessions = new Map();
  let active = null;
  panel.innerHTML = `<header class="panel-title">
      <h2 id="comment-title">评论</h2><button class="icon" data-action="reload" aria-label="刷新评论" title="刷新评论">${icon('refresh')}</button>
      <button class="icon" data-action="close" aria-label="关闭评论" title="关闭评论 (Esc)">${icon('close')}</button></header>
    <div class="comment-context"></div><div class="comment-list" tabindex="0" aria-label="评论列表"></div>
    <footer><div class="comment-status" role="status"></div><div class="comment-tools">
      <button data-action="page" class="secondary"></button>
      <button data-action="original" class="link">打开原动态 ${icon('outside')}</button></div></footer>`;
  const find = selector => panel.querySelector(selector);
  const list = find('.comment-list');
  const pageButton = find('[data-action="page"]');
  const closeButton = find('[data-action="close"]');

  function render(reset = false) {
    const state = active;
    if (!state) return;
    const { item, rows, fallback, loading, error, total, end } = state;
    const comments = fallback || rows;
    setText(find('h2'), '评论' + (total ? ' · ' + total : ''));
    setText(find('.comment-context'), `${item.author} · ${item.content.slice(0, 72)}`);
    if (reset) list.replaceChildren();
    const append = comments.slice(list.childElementCount);
    if (append.length) list.insertAdjacentHTML('beforeend', append.map(commentMarkup).join(''));
    list.setAttribute('aria-busy', String(loading));
    find('[data-action="reload"]').disabled = loading;
    pageButton.disabled = loading;
    pageButton.hidden = !error && (end || (loading && !comments.length));
    setText(pageButton, loading ? '加载中…' : error ? '重试' : '继续加载');
    const message = loading ? '正在读取评论…' : error || (end
      ? (rows.length ? '已读到最后一条评论' : '还没有文字评论') : `已加载 ${rows.length} 条评论`);
    setText(find('.comment-status'), message);
  }

  async function load(reset = false) {
    const state = active;
    if (!state || state.loading || (!reset && state.end && !state.error)) return;
    const controller = new AbortController();
    const { signal } = controller;
    state.controller = controller;
    state.loading = true;
    state.error = '';
    state.retryReset = reset;
    render();
    try {
      const target = state.target || await resolveComments(state.item, getNode, signal);
      if (signal.aborted) return;
      state.target = target;
      const cursor = reset ? '0' : state.next;
      const query = new URLSearchParams({ type: target.type, oid: target.oid, next: cursor, mode: '3' });
      const data = await requestData('/x/v2/reply/main?' + query, signal);
      if (signal.aborted) return;
      const base = reset ? { ids: new Set(), cursors: new Set(['0']) } : state;
      const page = commentPage(data, base);
      if (reset) Object.assign(state, { ...base, rows: [] });
      for (const row of page.rows) {
        state.rows.push(row);
        state.ids.add(row.id);
      }
      state.cursors.add(page.next);
      state.next = page.next;
      state.end = page.end;
      state.total = page.total;
      state.loaded = true;
      if (reset || state.fallback) {
        list.replaceChildren();
        list.scrollTop = 0;
      }
      state.fallback = null;
    } catch (error) {
      if (signal.aborted) return;
      state.error = error.message;
      if (!state.rows.length) {
        const existing = visibleComments(getNode(state.item));
        if (existing.length) {
          state.fallback = existing;
          list.replaceChildren();
          state.error = '暂时只能显示原页面已加载的评论';
        }
      }
    } finally {
      if (state.controller === controller) {
        state.controller = null;
        state.loading = false;
        if (state === active) render();
      }
    }
  }

  function close(restoreFocus = true) {
    if (!active) return;
    const state = active;
    state.top = list.scrollTop;
    state.controller?.abort();
    state.controller = null;
    state.loading = false;
    active = null;
    panel.hidden = true;
    setText(find('.comment-context'), '');
    list.replaceChildren();
    if (restoreFocus) {
      const trigger = panel.getRootNode().querySelector('.post.selected [data-cmd="comment"]');
      update();
      trigger?.focus({ preventScroll: true });
    }
  }

  function toggle(item) {
    if (active?.item.key === item.key) return close();
    close(false);
    active = sessions.get(item.key) || {
      rows: [], ids: new Set(), cursors: new Set(['0']), top: 0, next: '0', total: 0
    };
    active.item = item;
    sessions.delete(item.key);
    sessions.set(item.key, active);
    if (sessions.size > 12) sessions.delete(sessions.keys().next().value);
    panel.hidden = false;
    update();
    render(true);
    list.scrollTop = active.top;
    closeButton.focus({ preventScroll: true });
    if (!active.loaded && !active.error) load();
  }

  function retain(keys) {
    if (active && !keys.has(active.item.key)) close(false);
    for (const key of sessions.keys()) if (!keys.has(key)) sessions.delete(key);
  }

  closeButton.onclick = () => close();
  find('[data-action="reload"]').onclick = () => load(true);
  pageButton.onclick = () => load(active?.error && active.retryReset);
  find('[data-action="original"]').onclick = () => openOriginal(active.item, active.target);
  return { get key() { return active?.item.key; }, toggle, close, retain };
}
