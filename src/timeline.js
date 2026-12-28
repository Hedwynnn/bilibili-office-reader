function freshPosts(items, previous) {
  if (!previous.length) return [];
  const known = new Set(previous.map(item => item.key));
  const overlap = items.findIndex(item => known.has(item.key));
  if (overlap === 0) return [];
  const latest = previous.reduce((max, item) =>
    item.dynamicId && BigInt(item.dynamicId) > max ? BigInt(item.dynamicId) : max, 0n);
  let priorContent;
  const signature = item => JSON.stringify([item.author, item.content, item.title]);
  return (overlap < 0 ? items : items.slice(0, overlap)).filter(item => {
    if (item.dynamicId && latest) return BigInt(item.dynamicId) > latest;
    if (overlap < 0) return false;
    priorContent ||= new Set(previous.map(signature));
    return !priorContent.has(signature(item));
  });
}

function refreshDue(now, interval, lastAttempt, lastActivity, resuming) {
  return now >= Math.max(lastAttempt, resuming ? 0 : lastActivity) + interval;
}

function createTimeline({ settings, reading, update, notice, toast }) {
  const source = createSource(sync);
  const checkedKey = storageKey('last-successful-check');
  const state = {
    display: source.scan(), pending: null, busy: '', message: '',
    checked: Number(GM_getValue(checkedKey, 0)) || 0, loading: false
  };
  let latest = state.display;
  let initialTimer = 0, deadline = 0, wakeTimer = 0;
  let lastActivity = Date.now(), lastAttempt = lastActivity;
  let operation = null;
  const events = new AbortController();

  function plan() {
    clearTimeout(wakeTimer);
    if (!settings.value.autoRefresh || operation || document.hidden || events.signal.aborted) return;
    const due = Math.max(lastActivity, lastAttempt) + settings.value.refreshMinutes * 60000;
    wakeTimer = setTimeout(() => checkIdle(false), Math.max(0, due - Date.now()));
  }

  function activity() {
    lastActivity = Date.now();
    // A scheduled wake-up rechecks the deadline. Scrolling does not allocate a timer for every event.
  }

  function checkIdle(resuming) {
    if (!settings.value.autoRefresh || document.hidden || operation || events.signal.aborted) return;
    if (refreshDue(Date.now(), settings.value.refreshMinutes * 60000, lastAttempt, lastActivity, resuming)) {
      check(false);
    } else plan();
  }

  function settle(message = '') {
    clearTimeout(deadline);
    operation = null;
    state.busy = '';
    state.message = message;
    plan();
  }

  function merge(snapshot, added) {
    const current = state.display;
    const live = new Map(snapshot.items.map(item => [item.key, item]));
    const missing = current.items.some(item => !live.has(item.key) && !snapshot.blocked.has(item.key));
    // Keep the reading copy while the site replaces or truncates its list. Never store post text on disk.
    if (state.pending || ((added.length || missing) && reading())) {
      const kept = current.items.filter(item => !snapshot.blocked.has(item.key)).map(item => {
        const next = live.get(item.key);
        if (!next || (item.expanded && !next.expanded)) return item;
        return next;
      });
      // Paging must still work while a batch of new posts is waiting at the top.
      const existing = new Set(kept.map(item => item.key));
      const lastKnown = snapshot.items.findLastIndex(item => existing.has(item.key));
      if (lastKnown >= 0) kept.push(...snapshot.items.slice(lastKnown + 1));
      const waiting = missing || snapshot.items.length !== kept.length;
      state.display = waiting ? { ...snapshot, items: kept } : snapshot;
      state.pending = waiting ? snapshot : null;
    } else {
      state.display = snapshot;
    }
    latest = snapshot;
  }

  function sync(expired = false) {
    const snapshot = source.scan();
    // A pending refresh or page load must not keep newly locked posts open.
    if (operation && snapshot.blocked.size) {
      const allowed = item => !snapshot.blocked.has(item.key);
      let changed = false;
      for (const field of ['display', 'pending']) {
        const view = state[field];
        if (view && !view.items.every(allowed)) {
          state[field] = { ...view, items: view.items.filter(allowed) };
          changed = true;
        }
      }
      if (changed) update();
    }
    if (snapshot.first) {
      clearTimeout(initialTimer);
      initialTimer = 0;
      state.loading = false;
      if (!latest.first && !operation) state.message = '';
    }
    if (!snapshot.first && latest.first && !expired) {
      // The site clears its list before inserting the new page.
      if (!operation && !initialTimer) initialTimer = setTimeout(() => sync(true), 6500);
      return;
    }
    if (!snapshot.first && expired) {
      initialTimer = 0;
      state.loading = false;
      if (operation) settle('暂时未读到列表，请重试');
      else {
        state.message = '暂时未读到列表，请检查登录状态';
        latest = state.display = snapshot;
        state.pending = null;
      }
      update();
      return;
    }

    const baseline = operation?.before || latest;
    const added = freshPosts(snapshot.items, baseline.items);
    let quiet = false;
    if (operation?.kind === 'check') {
      if (snapshot.items.length && (snapshot.first !== baseline.first || added.length)) {
        const manual = operation.manual;
        state.checked = Date.now();
        settle();
        try { GM_setValue(checkedKey, state.checked); } catch { toast('检查完成，未能保存检查时间'); }
        if (!added.length && manual) toast('检查完成，暂时没有新动态');
      } else if (!expired) {
        return;
      } else {
        settle('未确认更新，可再次检查');
      }
    } else if (operation?.kind === 'more') {
      const before = new Set(baseline.items.map(item => item.key));
      const extra = snapshot.items.filter(item => !before.has(item.key) && !added.includes(item));
      if (extra.length) settle();
      else if (expired) settle('暂未加载到更早动态');
      else return;
      quiet = true;
    }
    if (added.length && !quiet) {
      const known = new Set(latest.items.map(item => item.key));
      const fresh = added.filter(item => !known.has(item.key));
      if (fresh.length) notice(fresh);
    }
    merge(snapshot, added);
    update();
  }

  function start(kind, manual) {
    clearTimeout(wakeTimer);
    clearTimeout(initialTimer);
    initialTimer = 0;
    operation = { kind, manual, before: latest };
    state.message = '';
    state.busy = kind;
    deadline = setTimeout(() => sync(true), kind === 'check' ? 6500 : 8500);
    update();
  }

  function check(manual = true) {
    if (operation || document.hidden) return;
    lastAttempt = Date.now();
    const control = findRefreshControl();
    if (!control) {
      settle('未找到刷新入口，请稍后重试');
      update();
      return;
    }
    start('check', manual);
    control.click();
  }

  function more() {
    if (operation) return;
    start('more', true);
    const target = document.scrollingElement || document.documentElement;
    window.scrollTo({ top: target.scrollHeight, behavior: 'instant' });
  }

  function reveal() {
    if (!state.pending) return;
    state.display = state.pending;
    state.pending = null;
  }

  function pendingPosts() {
    return state.pending ? freshPosts(state.pending.items, state.display.items) : [];
  }

  function dispose() {
    events.abort();
    source.dispose();
    clearTimeout(initialTimer);
    clearTimeout(deadline);
    clearTimeout(wakeTimer);
  }

  if (!latest.first) {
    state.loading = true;
    initialTimer = setTimeout(() => sync(true), 6500);
  }
  const resume = () => checkIdle(true);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearTimeout(wakeTimer);
    else resume();
  }, { signal: events.signal });
  window.addEventListener('focus', resume, { signal: events.signal });
  window.addEventListener('pageshow', resume, { signal: events.signal });
  plan();
  return { state, activity, plan, check, more, reveal, pendingPosts, getNode: source.getNode, dispose };
}
