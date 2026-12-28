function selectPosts(items, value, query, content) {
  const counts = new Map();
  const visible = [];
  const increment = name => counts.set(name, (counts.get(name) || 0) + 1);
  for (const item of items) {
    if (value.filter === 'no-video' && item.kind === 'video') continue;
    if (value.filter === 'text-only' && item.kind !== 'text') continue;
    const body = content.view(item);
    if (query && !normalizeText([item.author, item.title, body.text].join('\n')).includes(query)) continue;
    const groups = groupsFor(value, item);
    increment('all');
    for (const name of groups) increment(name);
    if (!groups.length) increment('ungrouped');
    if (value.groupFilter === 'all' || groups.includes(value.groupFilter) ||
      (value.groupFilter === 'ungrouped' && !groups.length)) visible.push({ item, groups, body });
  }
  return { visible, counts };
}

function createReader(host, exit) {
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = layout();
  const find = selector => root.querySelector(selector);
  const app = find('#app'), scroll = find('#scroll'), search = find('#search');
  const panel = find('#comments');
  const feed = createFeed(root, find('#feed'));
  const settings = createSettings();
  const events = new AbortController();
  const { signal } = events;
  const timeline = createTimeline({ settings, reading, update, notice, toast });
  const comments = createComments({ panel, getNode: timeline.getNode, update, openOriginal });
  const content = createContent(timeline.getNode, update);
  const dialogs = createDialogs({ root, settings, changed, toast });
  const narrow = window.matchMedia?.('(max-width: 1119px)');
  let toastTimer, titleTimer, previousTitle, alertTitle;
  let query = '';

  function reading() {
    return scroll.scrollTop > 4 || comments.key || dialogs.opened || query ||
      !!find('.post [data-cmd="expand"][aria-expanded="true"]') || !window.getSelection()?.isCollapsed;
  }

  function toast(message) {
    const output = find('#toast');
    clearTimeout(toastTimer);
    setText(output, message);
    toastTimer = setTimeout(() => setText(output, ''), 4200);
  }

  function resetTitle() {
    clearTimeout(titleTimer);
    if (alertTitle && document.title === alertTitle) document.title = previousTitle;
    alertTitle = '';
  }

  function notice(items) {
    const value = settings.value;
    const counts = new Map();
    const matches = items.filter(item => {
      const hit = groupsFor(value, item).filter(name => value.alertGroups.includes(name));
      for (const name of hit) counts.set(name, (counts.get(name) || 0) + 1);
      return hit.length;
    });
    if (!matches.length) {
      if (!reading()) toast(`有 ${items.length} 条新动态`);
      return;
    }
    const summary = [...counts].map(([name, count]) => `${name} ${count} 条`).join('、');
    toast(`分组更新 · ${summary}`);
    resetTitle();
    previousTitle = document.title;
    document.title = alertTitle = `（${matches.length} 条新动态）${previousTitle}`;
    titleTimer = setTimeout(resetTitle, 30000);
    if (!value.preferences.notifications) return;
    const preview = matches.slice(0, 2).map(item => item.author + ' · ' + item.content.slice(0, 42)).join('\n');
    try {
      GM_notification({
        title: '分组更新 · ' + summary,
        text: value.preferences.preview ? preview : `有 ${matches.length} 条新动态`,
        timeout: 10000,
        onclick: () => {
          if (signal.aborted) return;
          window.focus();
          const first = counts.keys().next().value;
          if (!settings.value.groups.includes(first)) return;
          dialogs.close();
          timeline.reveal();
          filter({ groupFilter: first }, true);
        }
      });
    } catch { /* The page alert remains available if system notifications are disabled. */ }
  }

  function openOriginal(item, target) {
    const href = originalLink({ ...item, params: target || item.params });
    if (href) {
      window.open(href, '_blank', 'noopener,noreferrer');
      return;
    }
    const node = timeline.getNode(item);
    const time = node && firstOwned(node, [TIMESTAMP], COMMENTS + ', ' + RICH + ', .bili-dyn-content');
    if (time) {
      time.click();
      toast('已点击原页面的时间链接。若未打开，可按 Alt+B 切回原版');
    } else toast('未找到原动态入口，请按 Alt+B 切回原版');
  }

  function updateStatus(total, shown) {
    const { busy, message, checked, pending, loading, display } = timeline.state;
    const { autoRefresh, refreshMinutes } = settings.value;
    const check = find('[data-cmd="check"]'), more = find('[data-cmd="more"]');
    check.disabled = more.disabled = !!busy || loading;
    check.classList.toggle('busy', busy === 'check');
    setText(check.querySelector('span'), busy === 'check' ? '检查中…' : '检查更新');
    const status = find('#refresh-status');
    status.classList.toggle('problem', !!message);
    const lastCheck = busy === 'check' ? `上次 ${formatClock(checked)}` : `${formatClock(checked)} 已检查`;
    setText(status, message || (loading ? '正在读取动态…' : checked ? lastCheck : `显示 ${shown} 条`));
    more.hidden = loading || (!total && !display.first);
    setText(more, busy === 'more' ? '正在加载…' : '加载更早动态');
    const stats = find('.stats');
    const { live, charging, empty } = display.skipped;
    const skipped = live + charging + empty;
    const mode = autoRefresh ? `空闲 ${refreshMinutes} 分钟后检查` : '手动检查更新';
    setText(stats, `已加载 ${total} 条${skipped ? ' · 已过滤 ' + skipped + ' 条' : ''}\n${mode}`);
    stats.title = `隐藏了 ${live} 条直播、${charging} 条需解锁内容和 ${empty} 条空动态`;
    find('.pending').hidden = !pending;
    if (pending) {
      const posts = timeline.pendingPosts();
      const { visible } = selectPosts(posts, settings.value, query, content);
      const reveal = find('[data-cmd="reveal"]');
      setText(reveal, visible.length ? `↑ ${visible.length} 条更新` : '↑ 列表更新');
      reveal.title = posts.length && !visible.length ? '其他分组或筛选范围外有新动态，回到顶部查看最新列表' : '回到顶部查看最新列表';
    }
  }

  function update() {
    if (signal.aborted) return;
    const value = settings.value;
    const { display, loading } = timeline.state;
    const keys = new Set(display.items.map(item => item.key));
    content.retain(keys);
    comments.retain(keys);
    const { visible, counts } = selectPosts(display.items, value, query, content);
    const filtered = !!query || value.filter !== 'all' || value.groupFilter !== 'all';
    app.classList.toggle('with-comments', !!comments.key);
    const overlay = !!comments.key && !!narrow?.matches;
    find('.mast').inert = find('main').inert = find('#groups').inert = overlay;
    panel.setAttribute('role', overlay ? 'dialog' : 'complementary');
    if (overlay) panel.setAttribute('aria-modal', 'true');
    else panel.removeAttribute('aria-modal');
    find('[data-cmd="clear-search"]').hidden = !search.value;
    for (const button of root.querySelectorAll('[data-filter]')) {
      button.setAttribute('aria-pressed', String(button.dataset.filter === value.filter));
    }
    renderGroups(root, value, counts);
    updateStatus(display.items.length, visible.length);
    const empty = find('.empty');
    empty.hidden = !!visible.length;
    if (!visible.length) {
      setText(find('.empty h2'), loading ? '正在读取动态…' : filtered ? '没有符合条件的动态' : '暂时没有可读动态');
      setText(find('.empty p'), loading ? '' : filtered ? '可以更换关键词、切换分组或加载更早的内容。'
        : '请检查 B 站登录状态，或按 Alt+B 切回原版查看。');
      find('[data-cmd="reset"]').hidden = loading || !filtered;
    }
    feed.draw(visible, comments.key);
  }

  function changed() {
    const { fontSize, lineHeight } = settings.value.preferences;
    app.style.setProperty('--reading', fontSize + 'px');
    app.style.setProperty('--leading', String(lineHeight));
    timeline.plan();
    update();
  }

  function filter(patch, resetSearch = false) {
    try {
      if (patch) settings.save(patch);
    } catch (error) {
      toast(error.message);
      update();
      return;
    }
    comments.close(false);
    if (resetSearch) search.value = '';
    query = normalizeText(search.value);
    scroll.scrollTop = 0;
    update();
  }

  function handle(event) {
    if (comments.key && narrow?.matches && !panel.contains(event.target)) {
      comments.close();
      return;
    }
    const button = event.target.closest('button');
    if (!button || button.disabled) return;
    const { group, cmd, filter: mode } = button.dataset;
    if (group) return filter({ groupFilter: group });
    if (mode) return filter({ filter: mode });
    const item = feed.itemFor(button);
    switch (cmd) {
      case 'skip': scroll.focus(); break;
      case 'settings': dialogs.preferences(); break;
      case 'original': exit(); break;
      case 'manage': dialogs.manage(); break;
      case 'assign': dialogs.assign(item); break;
      case 'comment': comments.toggle(item); break;
      case 'fold':
      case 'expand': {
        const row = button.closest('.post');
        const collapse = button.getAttribute('aria-expanded') === 'true';
        const above = row.getBoundingClientRect().top < scroll.getBoundingClientRect().top;
        content.toggle(item);
        if (collapse && above) row.scrollIntoView?.({ block: 'start', behavior: 'instant' });
        break;
      }
      case 'open': openOriginal(item); break;
      case 'check': timeline.check(); break;
      case 'more': timeline.more(); break;
      case 'reveal':
        timeline.reveal();
        comments.close(false);
        update();
        scroll.scrollTop = 0;
        scroll.focus({ preventScroll: true });
        break;
      case 'top': scroll.scrollTop = 0; break;
      case 'reset': filter({ groupFilter: 'all', filter: 'all' }, true); break;
      case 'clear-search': filter(null, true); search.focus(); break;
    }
  }

  app.addEventListener('click', handle, { signal });
  find('#group-select').onchange = event => filter({ groupFilter: event.target.value });
  search.oninput = event => { if (!event.isComposing) filter(null); };
  search.oncompositionend = () => filter(null);
  const topButton = find('[data-cmd="top"]');
  scroll.onscroll = () => { topButton.hidden = scroll.scrollTop < 420; };
  for (const type of ['pointerdown', 'keydown', 'wheel', 'scroll', 'input']) {
    root.addEventListener(type, timeline.activity, { capture: true, passive: true, signal });
  }
  narrow?.addEventListener('change', update, { signal });
  document.addEventListener('keydown', event => {
    if (event.isComposing || event.defaultPrevented) return;
    if (event.key === 'Escape') {
      if (dialogs.opened) dialogs.close();
      else if (comments.key) comments.close();
      else if (root.activeElement === search && search.value) filter(null, true);
      else return;
      event.preventDefault();
      event.stopPropagation();
    } else if (event.key === 'Tab' && !dialogs.opened) {
      if (comments.key && narrow?.matches) trapTab(event, panel);
      else if (!root.activeElement) {
        event.preventDefault();
        find('.skip').focus();
      } else trapTab(event, app);
    }
  }, { capture: true, signal });

  function dispose() {
    events.abort();
    timeline.dispose();
    comments.retain(new Set());
    content.retain(new Set());
    resetTitle();
    clearTimeout(toastTimer);
    host.remove();
  }
  changed();
  return { dispose, settings: dialogs.preferences };
}
