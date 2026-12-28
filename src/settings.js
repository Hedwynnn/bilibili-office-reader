const APP_NAME = 'Bilibili Office Reader';
const storageKey = suffix => 'bilibili-office-reader-' + suffix;
const settingKeys = {
  groups: 'groups', authorGroups: 'author-groups', alertGroups: 'alert-groups',
  filter: 'content-filter', groupFilter: 'group-filter', autoRefresh: 'auto-refresh',
  refreshMinutes: 'refresh-minutes', preferences: 'display'
};
const intervals = [1, 3, 5, 10, 30];
const fontSizes = [14, 15, 16, 18];
const lineHeights = [1.65, 1.8, 2];
const filterLabels = new Map([['all', '全部动态'], ['no-video', '排除视频'], ['text-only', '纯文字']]);
const reservedNames = ['all', 'ungrouped'];
const noGroups = Object.freeze([]);
const invalidKey = key => ['__proto__', 'constructor', 'prototype'].includes(key);

function readSettings() {
  const raw = {};
  for (const [field, suffix] of Object.entries(settingKeys)) {
    let value = GM_getValue(storageKey(suffix), null);
    if (['groups', 'authorGroups', 'alertGroups', 'preferences'].includes(field) && typeof value === 'string') {
      try { value = JSON.parse(value); } catch { value = null; }
    }
    raw[field] = value;
  }
  const groups = Array.isArray(raw.groups)
    ? unique(raw.groups.filter(name => typeof name === 'string').map(clean).filter(Boolean)) : [];
  const knownNames = names => Array.isArray(names) ? unique(names.filter(name => groups.includes(name))) : [];
  const authorGroups = {};
  if (isRecord(raw.authorGroups)) {
    for (const [key, names] of Object.entries(raw.authorGroups)) {
      if (!invalidKey(key) && Array.isArray(names)) authorGroups[key] = knownNames(names);
    }
  }
  const p = raw.preferences || {};
  return {
    app: APP_NAME, schema: 1, groups, authorGroups, alertGroups: knownNames(raw.alertGroups),
    filter: raw.filter === 'text' ? 'text-only' : filterLabels.has(raw.filter) ? raw.filter : 'all',
    groupFilter: [...reservedNames, ...groups].includes(raw.groupFilter) ? raw.groupFilter : 'all',
    autoRefresh: raw.autoRefresh === true,
    refreshMinutes: intervals.includes(Number(raw.refreshMinutes)) ? Number(raw.refreshMinutes) : 5,
    preferences: {
      fontSize: fontSizes.includes(p.fontSize) ? p.fontSize : 16,
      lineHeight: lineHeights.includes(p.lineHeight) ? p.lineHeight : 1.8,
      notifications: p.notifications === true, preview: p.preview === true
    }
  };
}

function validateBackup(value) {
  if (value?.app !== APP_NAME || value.schema !== 1) throw Error('请选择阅读器导出的 JSON 备份');
  const { groups, authorGroups, alertGroups, preferences: p } = value;
  if (!Array.isArray(groups) || groups.some(name => typeof name !== 'string' || !name || name !== clean(name))
    || unique(groups).length !== groups.length) throw Error('分组名称为空、重复或格式不正确');
  const members = new Set(groups);
  const validNames = names => Array.isArray(names) && names.every(name => members.has(name));
  if (!isRecord(authorGroups) || Object.entries(authorGroups).some(([key, names]) => invalidKey(key) || !validNames(names))) {
    throw Error('UP 主分组包含无效数据');
  }
  if (!validNames(alertGroups)) throw Error('提醒分组格式不正确');
  if (!filterLabels.has(value.filter) || ![...reservedNames, ...groups].includes(value.groupFilter)
    || typeof value.autoRefresh !== 'boolean' || !intervals.includes(value.refreshMinutes)) throw Error('筛选或刷新设置格式不正确');
  if (!isRecord(p) || !fontSizes.includes(p.fontSize) || !lineHeights.includes(p.lineHeight)
    || typeof p.notifications !== 'boolean' || typeof p.preview !== 'boolean') throw Error('显示设置格式不正确');
  return value;
}

function groupsFor(settings, item) {
  const map = settings.authorGroups;
  const uid = item.authorId && map['uid:' + item.authorId];
  return uid || map['name:' + item.author] || (Object.hasOwn(map, item.author) ? map[item.author] : noGroups);
}

function assignGroups(settings, item, selected, created) {
  const groups = unique([...settings.groups, ...created]);
  const authorGroups = { ...settings.authorGroups };
  const key = item.authorId ? 'uid:' + item.authorId : 'name:' + item.author;
  if (item.authorId) delete authorGroups['name:' + item.author];
  if (!/^(uid|name):/.test(item.author)) delete authorGroups[item.author];
  const names = unique([...selected, ...created]);
  if (names.length) authorGroups[key] = names;
  else delete authorGroups[key];
  return { groups, authorGroups };
}

function renameGroups(settings, rename, created, alertGroups) {
  const groups = [...rename.values(), ...created];
  if (unique(groups).length !== groups.length) throw Error('分组名重复，请为每组使用不同的名称');
  const authorGroups = {};
  for (const [key, names] of Object.entries(settings.authorGroups)) {
    const next = names.map(name => rename.get(name)).filter(Boolean);
    if (next.length) authorGroups[key] = next;
  }
  const current = settings.groupFilter;
  const groupFilter = reservedNames.includes(current) ? current : rename.get(current) || 'all';
  return { groups, groupFilter, authorGroups, alertGroups };
}

function mergeGroups(settings, incoming) {
  const authorGroups = { ...settings.authorGroups };
  for (const [key, names] of Object.entries(incoming.authorGroups)) {
    const old = Object.hasOwn(authorGroups, key) ? authorGroups[key] : [];
    authorGroups[key] = unique([...old, ...names]);
  }
  return {
    groups: unique([...settings.groups, ...incoming.groups]), authorGroups,
    alertGroups: unique([...settings.alertGroups, ...incoming.alertGroups])
  };
}

function createSettings() {
  let current = readSettings();
  const undoKey = storageKey('before-import');
  // Only write changed fields. Keep older script-manager keys and schema-1 backups usable.
  function save(patch) {
    const next = validateBackup({ ...current, ...patch });
    const changed = Object.keys(settingKeys).filter(field => current[field] !== next[field]);
    const written = [];
    try {
      for (const field of changed) {
        GM_setValue(storageKey(settingKeys[field]), next[field]);
        written.push(field);
      }
    } catch {
      let restored = true;
      for (const field of written.reverse()) {
        try { GM_setValue(storageKey(settingKeys[field]), current[field]); }
        catch { restored = false; }
      }
      if (!restored) throw Error('部分设置未能恢复，请先导出当前配置并检查脚本存储空间');
      throw Error('保存失败，请检查脚本管理器的存储空间并重试');
    }
    current = next;
  }

  function restore(value, merge) {
    validateBackup(value);
    const previous = GM_getValue(undoKey, '');
    GM_setValue(undoKey, JSON.stringify(current));
    try {
      save(merge ? mergeGroups(current, value) : value);
    } catch (error) {
      GM_setValue(undoKey, previous);
      throw error;
    }
  }

  function undo() {
    const prior = GM_getValue(undoKey, '');
    if (!prior) throw Error('没有可撤销的导入');
    save(validateBackup(JSON.parse(prior)));
    GM_setValue(undoKey, '');
  }
  return { get value() { return current; }, save, restore, undo };
}
