const { JSDOM, VirtualConsole } = require('jsdom');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const test = require('node:test');
const source = fs.readFileSync('bilibili-office-reader.user.js', 'utf8');
const storageKey = key => 'bilibili-office-reader-' + key;
const flush = () => new Promise(resolve => setImmediate(resolve));

function card(id, text, { author = '作者', time = '刚刚', before = '', after = '', uid = '81', attr = '' } = {}) {
  return `<article class="bili-dyn-item" ${id ? `data-did="${id}"` : ''} ${attr}>
    <a class="bili-dyn-title__text" href="https://space.bilibili.com/${uid}">${author}</a>
    <span class="bili-dyn-time">${time}</span>${before}
    <div class="bili-rich-text__content">${text}</div>${after}</article>`;
}
const commentControl = '<button class="bili-dyn-action comment">111</button>';
const params = id => commentControl + `<bili-comments data-params="17,${id}"></bili-comments>`;
const page = (next, ids, end = false) => ({ code: 0, data: {
  cursor: { next, is_end: end, all_count: 40 },
  replies: ids.map(id => ({ rpid_str: id, member: { uname: '评论者' }, content: { message: '正文 ' + id } }))
} });
const articleSample = (title, body, extra = '') =>
  `<!doctype html><html><head></head><body><div class="opus-detail">
    <h1 class="opus-module-title__text">${title}</h1>
    <div class="opus-module-content opus-paragraph-children"><p><span>${body}</span></p>${extra}</div>
    <div class="related">别的文章</div></div></body></html>`;
const refresh = '<button class="bili-dyn-list__notification">查看新动态</button>';
const backup = (groups = ['财经']) => ({
  app: 'Bilibili Office Reader', schema: 1, groups, authorGroups: { 'name:作者': groups }, alertGroups: [],
  filter: 'all', groupFilter: 'all', autoRefresh: true, refreshMinutes: 3,
  preferences: { fontSize: 15, lineHeight: 1.8, notifications: false, preview: false }
});

// Exercise the shipped userscript through the page, without patching its source or exposing internals.
async function open(t, html = '', seed = {}, pathname = '/') {
  const errors = [], requests = [], alerts = [], actions = [], menus = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', error => errors.push(error));
  const { window: w } = new JSDOM(`<!doctype html><title>动态</title><body><section>${html}</section></body>`,
    { url: 'https://t.bilibili.com' + pathname, runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole });
  const doc = w.document;
  const store = new Map(Object.entries(seed).map(([key, value]) => [storageKey(key), structuredClone(value)]));
  const get = key => store.get(storageKey(key));
  w.GM_getValue = (key, fallback) => store.has(key) ? structuredClone(store.get(key)) : fallback;
  w.GM_setValue = (key, value) => store.set(key, structuredClone(value));
  w.GM_registerMenuCommand = (title, run) => menus.push({ title, run });
  w.GM_notification = options => alerts.push(options);
  w.open = url => actions.push(url);
  w.scrollTo = () => {};
  w.GM_xmlhttpRequest = options => {
    const req = { ...options, aborted: false };
    requests.push(req);
    return { abort: () => { req.aborted = true; options.onabort(); } };
  };
  let id = 0, now = Date.now();
  const clock = new Map();
  w.Date.now = () => now;
  w.setTimeout = (fn, delay = 0) => {
    clock.set(++id, { fn, due: now + Number(delay) });
    return id;
  };
  w.clearTimeout = key => clock.delete(key);
  async function tick(ms) {
    const until = now + ms;
    await flush();
    for (let attempts = 0; attempts < 100; ++attempts) {
      const next = [...clock].filter(([, row]) => row.due <= until).sort((a, b) => a[1].due - b[1].due)[0];
      if (!next) { now = until; return; }
      const [key, row] = next;
      clock.delete(key);
      now = row.due;
      row.fn();
      await flush();
    }
    assert.fail('定时任务没有收敛');
  }
  const root = () => doc.getElementById('bor-reader')?.shadowRoot;
  const q = selector => root()?.querySelector(selector);
  const all = selector => [...root().querySelectorAll(selector)];
  const click = selector => {
    const el = q(selector);
    assert.ok(el, '缺少控件 ' + selector);
    assert.equal(el.disabled, false, '控件被禁用 ' + selector);
    el.click();
  };
  const cmd = action => click(`[data-cmd="${action}"]`);
  const key = (key, extras = {}, el = doc) => el.dispatchEvent(new w.KeyboardEvent('keydown', {
    key, bubbles: true, cancelable: true, composed: true, ...extras
  }));
  const input = (selector, value, type = 'input') => {
    const el = q(selector);
    el.value = value;
    el.dispatchEvent(new w.Event(type, { bubbles: true }));
  };
  const reply = async (data, index = -1, finalUrl) => {
    const request = requests.at(index);
    assert.ok(request, '应已发出请求');
    request.onload({ status: 200, finalUrl, responseText: typeof data === 'string' ? data : JSON.stringify(data) });
    await flush();
  };
  async function importFile(value) {
    const file = q('#file');
    Object.defineProperty(file, 'files', { configurable: true, value: [{ text: async () => JSON.stringify(value) }] });
    file.dispatchEvent(new w.Event('change', { bubbles: true }));
    await flush();
  }
  const visible = show => {
    Object.defineProperty(doc, 'hidden', { configurable: true, value: !show });
    doc.dispatchEvent(new w.Event('visibilitychange'));
  };
  t.after(() => {
    w.close();
    assert.deepEqual(errors.map(error => error.message), []);
  });
  w.eval(source);
  await flush();
  return { w, doc, q, all, cmd, click, root, get, tick, key, input, reply, requests, alerts, actions, menus, visible, importFile };
}

test('安装文件逐字节相同，脚本身份和站点范围不变', () => {
  assert.deepEqual(fs.readFileSync('bilibili-office-reader.txt'), fs.readFileSync('bilibili-office-reader.user.js'));
  assert.match(source, /@namespace\s+https:\/\/github\.com\/Hedwynnn\/bilibili-office-reader\n/);
  assert.deepEqual([...source.matchAll(/@match\s+(\S+)/g)].map(m => m[1]), ['https://t.bilibili.com/*']);
  assert.deepEqual([...source.matchAll(/@connect\s+(\S+)/g)].map(m => m[1]), ['api.bilibili.com', 'www.bilibili.com']);
});

test('原动态详情页不挂载阅读器', async t => {
  const { root, menus } = await open(t, card('1', '不用覆盖'), {}, '/1234567');
  assert.equal(root(), undefined);
  assert.equal(menus.length, 0);
});

test('原版切换、菜单重入、ESC 和 Alt+B 释放旧实例', async t => {
  const { root, cmd, q, key, get, menus, requests, doc } = await open(t, card('1', 'Hello', { after: params('1') }), { enabled: false });
  assert.equal(root(), undefined);
  menus[1].run();
  assert.ok(q('.dialog'));
  key('Escape');
  assert.equal(q('.dialog'), null);
  cmd('comment');
  await flush();
  key('b', { altKey: true });
  assert.equal(get('enabled'), false);
  assert.equal(root(), undefined);
  assert.equal(requests[0].aborted, true);
  menus[0].run();
  assert.equal(doc.querySelectorAll('#bor-reader').length, 1);
  assert.equal(q('#comments').hidden, true);
  cmd('original');
  assert.equal(root(), undefined);
});

test('去重、空白、直播、可读充电与未解锁卡片分开处理', async t => {
  const { all, q } = await open(t,
    card('1', '今天聊聊充电可见', { before: '<i class="charging-label">充电专属</i>', after: '<div hidden class="locked">立即解锁</div>' }) +
    card('1', '重复内容') + card('2', '　') + card('3', '直播通知', { after: '<div class="bili-dyn-card-live"></div>' }) +
    card('4', '预览', { after: '<div class="paywall">充电后查看</div>' }) +
    card('5', '我们今天没有直播', { after: '<div class="bili-dyn-item__orig"><div class="locked">立即解锁</div></div>' }));
  assert.equal(all('.post').length, 2);
  assert.match(q('#feed').textContent, /聊聊充电可见/);
  assert.match(q('#feed').textContent, /没有直播/);
  assert.match(q('.stats').textContent, /已过滤 3 条/);
});

test('发帖人、链接、评论不受转发、评论和正文引用影响，兼容外层 ID', async t => {
  const html = `<div class="bili-dyn-list__item" data-did="1161234567890123456">${card('',
    '<a href="https://www.bilibili.com/opus/666">引用</a>', { before: `
      <div class="bili-dyn-item__orig">
      <span class="bili-dyn-title__text">引用源</span><a href="https://space.bilibili.com/2">其他</a>
      <bili-comments data-params="17,333"></bili-comments><button>展开</button></div>`,
    after: '<button class="bili-dyn-action">转发</button><button class="bili-dyn-action">点赞</button>' })}</div>`;
  const { q, all, cmd, doc, requests, reply } = await open(t, html, { groups: ['财经'], 'author-groups': { 'uid:81': ['财经'] } });
  assert.equal(all('.post').length, 1);
  assert.equal(q('.byline strong').textContent, '作者');
  assert.equal(q('.tag').textContent, '财经');
  assert.equal(q('.actions a').href, 'https://www.bilibili.com/opus/1161234567890123456');
  assert.equal(q('[data-cmd=expand]'), null);
  let clicked = 0;
  doc.querySelectorAll('.bili-dyn-action').forEach(button => { button.onclick = () => ++clicked; });
  cmd('comment');
  assert.match(requests[0].url, /id=1161234567890123456$/);
  await reply({ code: -352 });
  assert.equal(clicked, 0);
  assert.match(q('.comment-status').textContent, /限制/);
});

test('筛选、标签、全角搜索和清空不联网，不记录搜索词', async t => {
  const { all, q, input, click, cmd, requests, get } = await open(t, card('1', 'Ａ股日记') +
    card('2', '图文', { uid: '12', author: '乙', after: '<div class="bili-album"><img alt=""></div>' }) +
    card('3', '', { uid: '13', author: '丙', after: '<div class="bili-dyn-card-video__title">视频标题</div>' }),
    { groups: JSON.stringify(['财经']), 'author-groups': JSON.stringify({ 'name:作者': ['财经'] }) });
  assert.equal(all('.post').length, 3);
  assert.equal(q('#feed').textContent.match(/视频标题/g).length, 1);
  click('.tag');
  assert.equal(get('group-filter'), '财经');
  assert.equal(all('.post').length, 1);
  input('#group-select', 'all', 'change');
  click('[data-filter=no-video]');
  assert.equal(all('.post').length, 2);
  click('[data-filter=text-only]');
  assert.equal(all('.post').length, 1);
  input('#search', 'a股');
  assert.equal(all('.post').length, 1);
  input('#search', '无结果');
  assert.equal(all('.post').length, 0);
  cmd('reset');
  assert.equal(all('.post').length, 3);
  input('#search', '乙');
  assert.equal(all('.post').length, 1);
  assert.equal(get('search'), undefined);
  assert.equal(requests.length, 0);
});

test('保留旧版设置和姓名分组，重新分配后按 UID 保存', async t => {
  const { cmd, q, get, input, click } = await open(t, card('1', '老用户'), {
    groups: ['财经'], 'author-groups': { 'name:作者': ['财经'] }, 'content-filter': 'text',
    display: { fontSize: 15, lineHeight: 2 }, 'refresh-minutes': 10
  });
  assert.equal(q('[data-filter=text-only]').getAttribute('aria-pressed'), 'true');
  assert.equal(q('#app').style.getPropertyValue('--reading'), '15px');
  assert.equal(q('#app').style.getPropertyValue('--leading'), '2');
  cmd('assign');
  assert.ok(q('.choice input').checked);
  input('#new-groups', '快讯，游戏');
  click('[type=submit]');
  assert.deepEqual(get('author-groups'), { 'uid:81': ['财经', '快讯', '游戏'] });
  assert.equal(get('refresh-minutes'), 10);
});

test('管理分组可撤销删除，校验重名与空值，同步改名、提醒和当前筛选', async t => {
  const { cmd, click, get, all, q } = await open(t, card('1', '文章'), {
    groups: ['财经', '随笔'], 'group-filter': '财经', 'alert-groups': ['财经'], 'author-groups': { 作者: ['财经'] }
  });
  cmd('manage');
  const fields = all('.group-row input[type=text]');
  fields[0].value = '';
  click('[type=submit]');
  assert.match(q('[role=alert]').textContent, /为空/);
  fields[0].value = '随笔';
  click('[type=submit]');
  assert.match(q('[role=alert]').textContent, /重复/);
  fields[0].value = '市场';
  click('[data-remove]'); click('[data-remove]');
  click('[type=submit]');
  assert.deepEqual(get('groups'), ['市场', '随笔']);
  assert.deepEqual(get('alert-groups'), ['市场']);
  assert.equal(get('group-filter'), '市场');
  assert.deepEqual(get('author-groups'), { 作者: ['市场'] });
});

test('弹窗焦点循环，设置保存，关闭系统通知时不允许勾选摘要', async t => {
  const { root, cmd, q, input, key, click, get } = await open(t, card('1', '正文'));
  cmd('settings');
  const last = q('[type=submit]');
  last.focus();
  key('Tab', {}, last);
  assert.equal(root().activeElement, q('.dialog button'));
  assert.equal(q('#preview').disabled, true);
  input('#font', '18', 'change');
  assert.equal(q('.sample').style.fontSize, '18px');
  click('#auto');
  click('[type=submit]');
  assert.equal(get('display').fontSize, 18);
  assert.equal(get('auto-refresh'), true);
});

test('旧备份合并不覆盖偏好，替换可撤销一次', async t => {
  const { cmd, click, get, importFile } = await open(t, card('123', '正文'), {
    groups: ['财经'], 'author-groups': { 'name:作者': ['财经'] }, 'refresh-minutes': 1
  });
  cmd('settings');
  await importFile(backup(['比赛']));
  click('[data-merge]');
  assert.deepEqual(get('groups'), ['财经', '比赛']);
  assert.deepEqual(get('author-groups'), { 'name:作者': ['财经', '比赛'] });
  assert.equal(get('refresh-minutes'), 1);
  cmd('settings');
  await importFile(backup(['随笔']));
  click('[data-replace]');
  assert.deepEqual(get('groups'), ['随笔']);
  assert.equal(get('refresh-minutes'), 3);
  cmd('settings'); click('#undo');
  assert.equal(get('before-import'), '');
  assert.deepEqual(get('groups'), ['财经', '比赛']);
  assert.equal(get('refresh-minutes'), 1);
});

test('拒绝畸形备份、危险键和越界偏好，防止部分写入', async t => {
  const { w, cmd, q, click, get, importFile } = await open(t, '', { groups: ['原组'] });
  cmd('settings');
  for (const change of [{ authorGroups: JSON.parse('{"__proto__":[]}') }, { preferences: { fontSize: 99 } }, { alertGroups: ['无效'] }]) {
    await importFile({ ...backup(), ...change });
    assert.ok(q('[role=alert]').textContent);
    assert.equal(q('#import-choice').hidden, true);
    assert.deepEqual(get('groups'), ['原组']);
  }
  const save = w.GM_setValue;
  w.GM_setValue = (key, value) => {
    if (key === storageKey('author-groups')) throw Error('满了');
    save(key, value);
  };
  await importFile(backup());
  click('[data-replace]');
  assert.match(q('[role=alert]').textContent, /保存失败/);
  assert.deepEqual(get('groups'), ['原组']);
  assert.equal(get('before-import'), '');
});

const articleTime = '3小时前 · 投稿了文章';
const firstId = '1130000000000000031';
const secondId = '1130000000000000032';

test('投稿文章末尾仅有一行“全文”时，按点击读取同一篇，收起再展开不重复请求', async t => {
  const heading = '市场观察的三个角度';
  const { cmd, q, requests, reply } = await open(t, card(firstId,
    heading + '<br><br>' + heading + '<br><br>第一段文字<br>[图片]<br>第二段…<br><br>全文',
    { time: articleTime, after: params(firstId) }));
  const brief = q('.post-body').textContent;
  assert.doesNotMatch(brief, /全文|图片/);
  assert.equal(brief.match(/市场观察/g).length, 1);
  assert.equal(requests.length, 0);
  cmd('expand');
  assert.equal(requests[0].url, 'https://www.bilibili.com/opus/' + firstId);
  await reply(articleSample(heading, '第一段文字', '<div class="opus-para-pic"><img src="bad"></div><p>第二段的完整内容</p><p>还有最后一段</p>'));
  assert.match(q('.post-body').textContent, /还有最后一段/);
  assert.doesNotMatch(q('.post-body').textContent, /别的文章/);
  assert.equal(q('[data-cmd=expand]').getAttribute('aria-expanded'), 'true');
  cmd('fold');
  assert.equal(q('.post-body').textContent, brief);
  cmd('expand'); cmd('expand');
  assert.equal(q('.post-body').textContent, brief);
  assert.equal(requests.length, 1);
});

test('带失效展开按钮的文章只剩摘要时不能误报成功，失败保留摘要并支持原地重试', async t => {
  const { cmd, q, requests, reply, doc } = await open(t,
    card(firstId, '随笔标题\n\n门口有一棵树…\n\n全文', { time: articleTime, after: '<span class="bili-rich-text__action">展开</span>' }));
  let clicks = 0;
  doc.querySelector('.bili-rich-text__action').onclick = () => ++clicks;
  cmd('expand');
  await reply(articleSample('随笔标题', '门口有一棵树…'));
  assert.equal(clicks, 0);
  assert.match(q('.post-status').textContent, /摘要/);
  assert.match(q('[data-cmd=expand]').textContent, /重试/);
  assert.match(q('.post-body').textContent, /门口有一棵树/);
  assert.equal(q('.actions a').href, 'https://www.bilibili.com/opus/' + firstId);
  cmd('expand');
  await reply(articleSample('随笔标题', '门口有一棵树，树下有一只猫。'));
  assert.match(q('.post-body').textContent, /树下有一只猫/);
  assert.equal(q('.post-status'), null);
  assert.equal(requests.length, 2);
});

test('普通长文由原页展开，先变按钮再慢速写入正文，不再两秒后报错', async t => {
  const { doc, cmd, q, tick, requests } = await open(t, card('', '短文…',
    { after: '<span class="bili-rich-text__action">展开</span>' }));
  const native = doc.querySelector('.bili-rich-text__action');
  native.onclick = () => { native.textContent = '收起'; };
  cmd('expand');
  await tick(3500);
  assert.match(q('.post-status').textContent, /正在读取/);
  doc.querySelector('.bili-rich-text__content').textContent = '短文被展开成完整的正文。';
  await tick(150);
  assert.match(q('.post-body').textContent, /完整/);
  cmd('expand');
  assert.equal(q('.post .prose').textContent, '短文…');
  cmd('expand');
  assert.match(q('.post .prose').textContent, /完整/);
  assert.equal(requests.length, 0);
});

test('没有动态 ID 时，只从本卡片的评论组件补齐文章地址', async t => {
  const { cmd, q, doc, tick, reply, requests } = await open(t, card('', '文章题目\n\n第一段…\n全文',
    { time: articleTime, after: commentControl }) + card('222', '另一条动态', { after: params('222') }));
  doc.querySelector('.comment').onclick = event => {
    event.target.insertAdjacentHTML('afterend', `<bili-comments data-params="17,${firstId}"></bili-comments>`);
  };
  cmd('expand');
  await tick(150);
  assert.equal(requests[0].url, 'https://www.bilibili.com/opus/' + firstId);
  await reply(articleSample('文章题目', '第一段后面的文字终于出现了'));
  assert.match(q('.post .prose').textContent, /终于/);
});

test('旧 cv 链接可跟随到同站 opus，其他文章跳转、锁定页和无正文页会明确提示', async t => {
  const { q, cmd, requests, reply } = await open(t, card('18', '春天的见闻\n\n春天…',
    { after: '<a class="bili-rich-text__action" href="https://www.bilibili.com/read/cv7474?from=feed">全文</a>' }));
  const full = articleSample('春天的见闻', '春天花开，燕子飞过池塘。');
  cmd('expand');
  assert.equal(requests[0].url, 'https://www.bilibili.com/read/cv7474');
  await reply(full, -1, 'https://example.invalid/opus/123');
  assert.match(q('.post-status').textContent, /跳转/);
  cmd('expand');
  await reply(articleSample('春天的见闻', '无权阅读的文字', '<div class="paywall">充电后查看</div>'));
  assert.match(q('.post-status').textContent, /权限/);
  assert.doesNotMatch(q('.post-body').textContent, /无权/);
  cmd('expand');
  await reply('<html><body>需要登录</body></html>');
  assert.match(q('.post-status').textContent, /原文/);
  cmd('expand');
  await reply(full, -1, 'https://www.bilibili.com/opus/7475');
  assert.match(q('.post-body').textContent, /池塘/);
});

test('不挂载远端脚本、隐藏块、媒体或事件属性，正文标记作为文本显示', async t => {
  const { cmd, q, reply } = await open(t, card('42', '文本解析\n\n正文…', { time: articleTime }));
  cmd('expand');
  await reply(articleSample('文本解析', '正文&lt;button&gt;这里只是文字&lt;/button&gt;',
    '<p hidden>不应显示</p><script>alert(1)</script><style>body{display:none}</style><img src="x" onerror="alert(1)">'));
  assert.equal(q('.prose button, .prose img, .prose style, .prose script'), null);
  assert.match(q('.prose').textContent, /<button>这里只是文字/);
  assert.doesNotMatch(q('.prose').textContent, /alert|不应显示/);
});

test('取消读取后拒绝迟到的文章响应，超时可重试，错误 ID 不渲染', async t => {
  const { q, cmd, tick, requests, reply } = await open(t, card(firstId, '每日观察\n\n第一条…', { time: articleTime }));
  const full = articleSample('每日观察', '第一条的更多内容');
  cmd('expand'); cmd('expand');
  assert.equal(requests[0].aborted, true);
  await reply(full);
  assert.doesNotMatch(q('.post-body').textContent, /更多/);
  cmd('expand');
  await tick(12000);
  assert.match(q('.post-status').textContent, /超时/);
  cmd('expand');
  await reply(full, -1, 'https://www.bilibili.com/opus/' + secondId);
  assert.match(q('.post-status').textContent, /跳转/);
  assert.doesNotMatch(q('.post-body').textContent, /更多/);
});

test('评论重试使用原游标、追加去重，重开保留位置和缓存，再次点击关闭', async t => {
  const { cmd, q, all, reply, requests, click } = await open(t, card('10', '甲', { after: params('10') }));
  q('#scroll').scrollTop = 520;
  cmd('comment'); await flush();
  await reply(page('1098000000000000024', ['a', 'b']));
  const first = q('.comment');
  assert.equal(all('.comment').length, 2);
  click('[data-action=page]');
  requests.at(-1).onerror(); await flush();
  assert.equal(q('.comment'), first);
  assert.equal(q('[data-action=page]').textContent, '重试');
  click('[data-action=page]');
  assert.match(requests.at(-1).url, /next=1098000000000000024/);
  await reply(page(3, ['b', 'c']));
  assert.equal(all('.comment').length, 3);
  assert.equal(q('.comment'), first);
  q('.comment-list').scrollTop = 137;
  cmd('comment');
  assert.equal(q('#comments').hidden, true);
  cmd('comment');
  assert.equal(q('.comment-list').scrollTop, 137);
  assert.equal(q('#scroll').scrollTop, 520);
  assert.equal(requests.length, 3);
  click('[data-action=page]');
  await reply(page(3, ['c']));
  assert.match(q('.comment-status').textContent, /下一批/);
  click('[data-action=page]');
  await reply({ code: 0, data: {} });
  assert.match(q('.comment-status').textContent, /不完整/);
  assert.equal(all('.comment').length, 3);
});

test('动态详情映射的评论 ID 保持精度，展示楼中楼，空评论与异常分开显示', async t => {
  const { cmd, q, all, reply, requests, click } = await open(t, card(firstId, '甲'));
  cmd('comment');
  await reply({ code: 0, data: { item: { id_str: firstId, basic: { comment_type: 11, comment_id_str: secondId } } } });
  assert.match(requests[1].url, /type=11&oid=1130000000000000032&next=0/);
  const data = page(null, ['主评论'], true);
  data.data.replies[0].replies = page(1, ['楼中楼']).data.replies;
  await reply(data);
  assert.equal(all('.comment').length, 2);
  assert.match(q('.nested').textContent, /楼中楼/);
  click('[data-action=reload]');
  await reply({ code: 0, data: { cursor: { is_end: true }, replies: null } });
  assert.equal(all('.comment').length, 0);
  assert.match(q('.comment-status').textContent, /还没有/);
});

test('评论 A 的请求晚于 B 返回也不会串帖，关闭后不再改动抽屉', async t => {
  const { all, q, reply, requests, key } = await open(t, card('11', '甲', { after: params('11') }) + card('12', '乙', { after: params('12') }));
  const [one, two] = all('[data-cmd=comment]');
  one.click(); await flush(); two.click(); await flush();
  assert.equal(requests[0].aborted, true);
  await reply(page(2, ['乙的评论']), 1);
  await reply(page(2, ['甲的评论']), 0);
  assert.match(q('.comment-list').textContent, /乙的评论/);
  assert.doesNotMatch(q('.comment-list').textContent, /甲的评论/);
  key('Escape');
  assert.equal(q('#comments').hidden, true);
  assert.equal(q('.comment-list').textContent, '');
});

test('接口失败时读取自己组件的 Shadow DOM，页面级评论不会串入', async t => {
  const { q, cmd, doc, reply } = await open(t, card('11', '甲', { after: params('11') }) +
    '<div class="reply-list"><div class="reply-item"><i class="reply-content">串帖</i></div></div>');
  const root = doc.querySelector('bili-comments').attachShadow({ mode: 'open' });
  root.innerHTML = '<bili-comment-renderer></bili-comment-renderer>';
  root.firstElementChild.attachShadow({ mode: 'open' }).innerHTML = '<i id="user-name">用户</i><div id="contents">本条评论</div>';
  cmd('comment'); await flush();
  await reply({ code: -352 });
  assert.match(q('.comment-list').textContent, /本条评论/);
  assert.doesNotMatch(q('.comment-list').textContent, /串帖/);
  assert.match(q('.comment-status').textContent, /原页面/);
});

test('刷新超时、无关 DOM 变化和时间变动不能写成功时间', async t => {
  const { q, doc, get, cmd, tick } = await open(t, refresh + card('11', '旧文'));
  assert.equal(q('#refresh-status').getAttribute('aria-live'), 'polite');
  cmd('check');
  doc.body.append(doc.createElement('small'));
  doc.querySelector('.bili-dyn-time').textContent = '1 分钟前';
  await tick(6500);
  assert.equal(get('last-successful-check'), undefined);
  assert.match(q('#refresh-status').textContent, /未确认/);
  assert.equal(q('[data-cmd=check]').disabled, false);
});

test('手动检查成功只计顶部新增，页内提醒不发送默认系统通知', async t => {
  const { doc, cmd, tick, get, q, alerts } = await open(t, refresh + card('50', '原文'), {
    groups: ['财经'], 'author-groups': { 'uid:81': ['财经'] }, 'alert-groups': ['财经']
  });
  doc.querySelector('.bili-dyn-list__notification').onclick = () => {
    doc.querySelector('.bili-dyn-item').insertAdjacentHTML('beforebegin', card('51', '今天'));
    doc.querySelector('section').insertAdjacentHTML('beforeend', card('49', '昨天'));
  };
  cmd('check');
  await tick(100);
  assert.ok(get('last-successful-check'));
  assert.match(q('#toast').textContent, /财经 1 条/);
  assert.equal(alerts.length, 0);
  assert.match(doc.title, /1 条新动态/);
  await tick(30000);
  assert.equal(doc.title, '动态');
  assert.equal(q('.post .prose').textContent, '今天');
});

test('空闲时间重置、后台暂停、返回补查与连续聚焦合并', async t => {
  const { q, doc, w, tick, visible, get } = await open(t, refresh + card('100', '原文'),
    { 'auto-refresh': true, 'refresh-minutes': 1 });
  let calls = 0;
  doc.querySelector('.bili-dyn-list__notification').onclick = () => {
    calls++;
    doc.querySelector('.bili-dyn-item').insertAdjacentHTML('beforebegin', card(String(100 + calls), '第' + calls + '次'));
  };
  await tick(55000);
  q('#scroll').dispatchEvent(new w.Event('scroll'));
  await tick(59000);
  assert.equal(calls, 0);
  await tick(1100);
  assert.equal(calls, 1);
  assert.ok(get('last-successful-check'));
  visible(false);
  await tick(240000);
  assert.equal(calls, 1);
  visible(true);
  w.dispatchEvent(new w.Event('focus'));
  w.dispatchEvent(new w.Event('pageshow'));
  await tick(150);
  assert.equal(calls, 2);
  assert.equal(q('.post .prose').textContent, '第2次');
});

test('没有刷新入口不假报成功，不因连续聚焦反复尝试', async t => {
  const { q, w, cmd, get, doc, tick } = await open(t, card('1', '正文'), { 'auto-refresh': true, 'refresh-minutes': 1 });
  cmd('check');
  assert.match(q('#refresh-status').textContent, /未找到/);
  assert.equal(get('last-successful-check'), undefined);
  let calls = 0;
  doc.body.insertAdjacentHTML('beforeend', refresh);
  doc.querySelector('.bili-dyn-list__notification').onclick = () => ++calls;
  w.dispatchEvent(new w.Event('focus'));
  await tick(59999);
  assert.equal(calls, 0);
  await tick(1);
  assert.equal(calls, 1);
});

test('深读时暂存新增，原卡片和滚动位置不变，仍可继续加载更早动态', async t => {
  const { doc, w, q, all, cmd, tick } = await open(t, refresh + card(firstId, '读到这里') + card('8', '早一点'));
  const anchor = q('.post');
  q('#scroll').scrollTop = 420;
  doc.querySelector('.bili-dyn-list__notification').onclick = () => {
    doc.querySelector('.bili-dyn-item').insertAdjacentHTML('beforebegin', card(secondId, '刚来的'));
  };
  cmd('check');
  await tick(100);
  assert.equal(q('.post'), anchor);
  assert.equal(q('#scroll').scrollTop, 420);
  assert.match(q('.pending').textContent, /1 条/);
  w.scrollTo = () => doc.querySelector('section').insertAdjacentHTML('beforeend', card('7', '更早'));
  cmd('more');
  await tick(100);
  assert.equal(q('.post'), anchor);
  assert.equal(all('.post').length, 3);
  assert.match(q('#feed').textContent, /更早/);
  cmd('reveal');
  assert.equal(q('#scroll').scrollTop, 0);
  assert.equal(all('.post').length, 4);
  assert.equal(q('.post .prose').textContent, '刚来的');
});

test('原站清空并缩短列表时，深读过的尾部动态留到主动查看新列表', async t => {
  const { doc, q, cmd, tick, all } = await open(t, refresh + card('30', '顶部') + card('29', '尾部'));
  q('#scroll').scrollTop = 510;
  cmd('check');
  const section = doc.querySelector('section');
  section.querySelectorAll('article').forEach(item => item.remove());
  await tick(200);
  assert.equal(all('.post').length, 2);
  section.insertAdjacentHTML('beforeend', card('31', '新头部') + card('30', '顶部'));
  await tick(110);
  assert.match(q('#feed').textContent, /尾部/);
  assert.equal(q('#scroll').scrollTop, 510);
  cmd('reveal');
  assert.match(q('#feed').textContent, /新头部/);
  assert.doesNotMatch(q('#feed').textContent, /尾部/);
});

test('正在查看的文章变成明确锁定时，清除正文缓存并停止请求', async t => {
  const { doc, q, cmd, tick, requests } = await open(t, card('13', '摘要…', { time: articleTime }) + card('12', '日常'));
  q('#scroll').scrollTop = 220;
  cmd('expand');
  doc.querySelector('.bili-dyn-item').insertAdjacentHTML('beforeend', '<div class="locked">充电后查看</div>');
  await tick(150);
  assert.equal(requests[0].aborted, true);
  assert.doesNotMatch(q('#feed').textContent, /摘要/);
  assert.match(q('#feed').textContent, /日常/);
});

test('提醒默认不含作者和正文，多组命中只通知一次，点击通知切入对应分组', async t => {
  const { doc, q, w, get, tick, alerts } = await open(t, card('6', '旧文', { uid: '22' }), {
    groups: ['财经', '快讯'], 'alert-groups': ['财经', '快讯'], 'author-groups': { 'uid:81': ['财经', '快讯'] },
    display: { notifications: true, preview: false }
  });
  w.focus = () => {};
  q('#scroll').scrollTop = 600;
  doc.querySelector('.bili-dyn-item').insertAdjacentHTML('beforebegin', card('7', '隐私内容', { author: '隐私作者' }));
  await tick(100);
  assert.equal(alerts.length, 1);
  assert.doesNotMatch(alerts[0].text + alerts[0].title, /隐私/);
  assert.match(alerts[0].text, /1 条/);
  alerts[0].onclick();
  assert.equal(get('group-filter'), '财经');
  assert.match(q('.post').textContent, /隐私内容/);
});

test('停用阅读器后，待处理的定时刷新和监听不会继续触发', async t => {
  const { doc, w, cmd, tick, root } = await open(t, refresh + card('88', '日常'), { 'auto-refresh': true, 'refresh-minutes': 1 });
  let clicks = 0;
  doc.querySelector('.bili-dyn-list__notification').onclick = () => ++clicks;
  cmd('original');
  await tick(180000);
  w.dispatchEvent(new w.Event('focus'));
  assert.equal(clicks, 0);
  assert.equal(root(), undefined);
});

test('原站复用动态节点时不采信残留的上一条动态评论区', async t => {
  const { q, cmd, doc, tick, requests, reply } = await open(t, card(firstId, '原内容', { after: params(firstId) }));
  const node = doc.querySelector('.bili-dyn-item');
  node.dataset.did = secondId;
  node.querySelector('.bili-rich-text__content').textContent = '替换后的动态';
  await tick(120);
  assert.match(q('.post .prose').textContent, /替换后的动态/);
  cmd('comment'); await flush();
  assert.match(requests[0].url, new RegExp('/detail\\?id=' + secondId + '$'));
  await reply({ code: 0, data: { item: { id_str: secondId, basic: { comment_type: 17, comment_id_str: secondId } } } });
  assert.match(requests[1].url, new RegExp('oid=' + secondId + '&'));
  await reply(page(1, ['新评论'], true));
  assert.match(q('.comment-list').textContent, /新评论/);
});

test('换行、图片占位、表情、隐藏操作和正文中的“全文”互不混淆', async t => {
  const { q, all } = await open(t, card('61', '第一行<br>第二行<img alt="[微笑]"><span hidden>隐藏</span><br>我已经读过全文',
    { after: '<div class="locked" style="display:none">充电后查看</div>' }) +
    card('62', '只有摘要…<span>全文</span>', { time: articleTime }));
  assert.equal(q('.post .prose').textContent, '第一行\n第二行[微笑]\n我已经读过全文');
  assert.equal(all('[data-cmd=expand]').length, 1);
  assert.equal(all('.post .prose')[1].textContent, '只有摘要…');
});

test('列表底部追加的高 ID 历史卡片不会触发分组通知或冒充刷新成功', async t => {
  const { doc, alerts, cmd, tick, get, all } = await open(t, refresh + card('200', '起点'), {
    groups: ['财经'], 'alert-groups': ['财经'], 'author-groups': { 'uid:81': ['财经'] }, display: { notifications: true }
  });
  cmd('check');
  doc.querySelector('section').insertAdjacentHTML('beforeend', card('250', '历史'));
  await tick(6500);
  assert.equal(alerts.length, 0);
  assert.equal(get('last-successful-check'), undefined);
  assert.equal(all('.post').length, 2);
});

test('有明确文章链接但没有动态容器 ID 时，标题链接和评论仍指向该文章', async t => {
  const { q, cmd, requests } = await open(t, card('', '原文摘要…', {
    after: `<a class="bili-rich-text__action" href="//www.bilibili.com/opus/${firstId}?from=test">阅读全文</a>`
  }));
  assert.equal(q('.actions a').href, 'https://www.bilibili.com/opus/' + firstId);
  cmd('comment');
  assert.match(requests[0].url, new RegExp('id=' + firstId + '$'));
});

test('初始页面迟到时可恢复，长列表只更新真正变化的卡片', async t => {
  const { doc, q, all, tick } = await open(t);
  await tick(6500);
  assert.match(q('#refresh-status').textContent, /暂时/);
  doc.querySelector('section').innerHTML = Array.from({ length: 40 }, (_, i) => card(String(90 - i), '动态 ' + i)).join('');
  await tick(100);
  assert.equal(all('.post').length, 40);
  assert.doesNotMatch(q('#refresh-status').textContent, /暂时/);
  const first = q('.post .prose');
  doc.querySelectorAll('.bili-rich-text__content')[30].textContent = '编辑过内容';
  await tick(100);
  assert.equal(q('.post .prose'), first);
  assert.match(all('.post .prose')[30].textContent, /编辑过内容/);
});

test('从动态时间的 t 站链接还原原文地址，去掉查询参数，保持 19 位 ID', async t => {
  const html = card('', '今天的文章<br>正文…<br>全文').replace(
    '<span class="bili-dyn-time">刚刚</span>',
    `<a class="bili-dyn-time" href="https://t.bilibili.com/${firstId}?spm_id_from=demo">${articleTime}</a>`);
  const { cmd, q, requests, reply } = await open(t, html);
  cmd('expand');
  const address = 'https://www.bilibili.com/opus/' + firstId;
  assert.equal(requests[0].url, address);
  await reply(articleSample('今天的文章', '正文第二部分和结尾'), -1, address);
  assert.match(q('.post-body').textContent, /结尾/);
});

test('旧专栏可以用本条评论区的专栏 ID 取得原文，原文只含图片时保留摘要', async t => {
  const { cmd, q, requests, reply } = await open(t, card('', '专栏摘要…\n全文', {
    time: '刚刚 · 投稿了专栏', after: '<bili-comments data-params="12,34567"></bili-comments>'
  }));
  cmd('expand');
  assert.equal(requests[0].url, 'https://www.bilibili.com/read/cv34567');
  await reply('<div class="article-holder"><p><img alt="" src="/x"></p></div>');
  assert.match(q('.post-status').textContent, /没有可读/);
  assert.equal(q('.post .prose').textContent, '专栏摘要…');
  cmd('expand');
  await reply('<div id="article-content"><p>专栏摘要后面的内容</p></div>');
  assert.match(q('.post-body').textContent, /后面的内容/);
});

test('备份实际导出内容可重新导入，不含搜索词、正文和评论', async t => {
  const { w, cmd, click, input, reply, importFile, get, tick } = await open(t, card('3', '保密样例文字', { after: params('3') }),
    { groups: ['工作日'], 'author-groups': { 'uid:81': ['工作日'] } });
  let blob, filename, revoked;
  w.URL.createObjectURL = value => { blob = value; return 'blob:example'; };
  w.URL.revokeObjectURL = url => { revoked = url; };
  w.HTMLAnchorElement.prototype.click = function () { filename = this.download; };
  input('#search', '保密样例');
  cmd('comment'); await flush(); await reply(page(null, ['评论不可备份'], true));
  cmd('settings'); click('#export');
  assert.match(filename, /^bilibili-office-reader-.*\.json$/);
  const exported = await new Promise((resolve, reject) => {
    const reader = new w.FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
  assert.doesNotMatch(exported, /保密样例|评论不可备份/);
  assert.equal(JSON.parse(exported).schema, 1);
  await importFile(JSON.parse(exported));
  click('[data-replace]');
  assert.deepEqual(get('author-groups'), { 'uid:81': ['工作日'] });
  await tick(1100);
  assert.equal(revoked, 'blob:example');
});

test('明确缺少链接时不跨卡片猜测，保留重试与原版入口', async t => {
  const { cmd, q, tick, requests } = await open(t,
    card('', '内容很长…\n全文', { time: articleTime }) + card('123', '隔壁动态', { after: params('123') }));
  cmd('expand'); await tick(4500);
  assert.equal(requests.length, 0);
  assert.match(q('.post-status').textContent, /没有找到文章链接/);
  assert.match(q('[data-cmd=expand]').textContent, /重试/);
  assert.ok(q('[data-cmd=open]'));
});

test('短文章与预览相同时显示已是全文，切换筛选后不重复请求', async t => {
  const title = '市集的下午';
  const body = '广场旁的旧书摊今天还是开着，下午风很轻。';
  const { cmd, q, click, requests, reply } = await open(t, card(firstId, title + '<br><br>' + body, {
    time: articleTime, after: '<span class="bili-rich-text__action">展开</span>'
  }));
  assert.equal(requests.length, 0);
  cmd('expand');
  await reply(articleSample(title, body));
  assert.equal(q('.post-status'), null);
  assert.equal(q('.post .prose').textContent, body);
  assert.equal(q('[data-cmd=expand], [data-cmd=fold]'), null);
  assert.match(q('.actions').textContent, /已是全文/);
  assert.ok(q('[data-cmd=comment]'));
  assert.equal(q('.actions a').href, 'https://www.bilibili.com/opus/' + firstId);
  click('[data-filter=no-video]'); click('[data-filter=all]');
  assert.equal(requests.length, 1);
  assert.equal(q('[data-cmd=expand]'), null);
});

test('短文含表情和残留的展开字样时保留表情，不把控件当作正文', async t => {
  const title = '今日见闻', body = '这场比赛很精彩！';
  const { q, cmd, reply } = await open(t, card(secondId,
    title + '<br><br>' + body + '<img alt="[吃瓜]"><span>展开</span>', {
      time: articleTime, after: '<button class="bili-rich-text__action">展开</button>'
    }));
  assert.equal(q('.post .prose').textContent, body + '[吃瓜]');
  cmd('expand');
  await reply(articleSample(title, body + '<span class="opus-text-rich-emoji "><img alt="[吃瓜]" src="/sample"></span>'));
  assert.equal(q('.post .prose').textContent, body + '[吃瓜]');
  assert.equal(q('.post img, .post-status, [data-cmd=expand]'), null);
  assert.match(q('.actions').textContent, /已是全文/);
});

test('预览末尾单独一行展开可清理，作者句末真正的展开不能被吞掉', async t => {
  const { all, q, cmd, reply } = await open(t,
    card('545', '小标题<br>正文已经在这里。<br>展开', { time: articleTime }) +
    card('546', '小标题<br>故事从这里展开', { time: articleTime }) +
    card('547', '请把这幅画展开'));
  const text = all('.post .prose').map(el => el.textContent);
  assert.deepEqual(text, ['正文已经在这里。', '故事从这里展开', '请把这幅画展开']);
  cmd('expand');
  await reply(articleSample('小标题', '正文已经在这里。'));
  assert.match(q('.actions').textContent, /已是全文/);
});

test('即使预览漏掉标题、空白或表情，也不把题头和表情当作新增正文', async t => {
  const { cmd, q, reply } = await open(t, card(firstId, '春天  过去了。', {
    time: articleTime, after: '<a href="/article">全文</a>'
  }));
  cmd('expand');
  await reply(articleSample('四季', '春天过去了。<span class="opus-text-rich-emoji"><img alt="[微笑]"></span>'));
  assert.match(q('.actions').textContent, /已是全文/);
  assert.equal(q('.post-body h3').textContent, '四季');
  assert.equal(q('.post .prose').textContent, '春天过去了。[微笑]');
});

test('等长但数值或正负号不同的短文不能认作全文，原文被截断仍可重试', async t => {
  const { q, cmd, reply } = await open(t, card(firstId, '样本记录<br>读数为 +3.5%。', {
    time: articleTime, after: '<button class="bili-rich-text__action">全文</button>'
  }));
  for (const text of ['读数为 -3.5%。', '读数为 +3.6%。', '读数为 +3…', '读数为 +3.5%。<br>…全文']) {
    cmd('expand');
    await reply(articleSample('样本记录', text));
    assert.ok(q('.post-status'));
    assert.match(q('[data-cmd=expand]').textContent, /重试/);
    assert.equal(q('.post .prose').textContent, '读数为 +3.5%。');
  }
});

test('已确认的短文被编辑后重新判断，已是全文的标记不会遮住后续长文', async t => {
  const { q, doc, cmd, reply, tick } = await open(t, card(firstId, '小记<br>今天晴。', {
    time: articleTime, after: '<span class="bili-rich-text__action">展开</span>'
  }));
  cmd('expand'); await reply(articleSample('小记', '今天晴。'));
  assert.match(q('.actions').textContent, /已是全文/);
  doc.querySelector('.bili-rich-text__content').innerHTML = '小记<br>下午有雨…';
  await tick(130);
  assert.match(q('.post .prose').textContent, /下午有雨/);
  cmd('expand'); await reply(articleSample('小记', '下午有雨，后来出了太阳。'));
  assert.ok(q('[data-cmd=fold]'));
  assert.match(q('.post .prose').textContent, /出了太阳/);
});

test('普通动态尾行的展开不会混入正文或评论摘要，检查更新时仍可核对全文', async t => {
  const lines = ['出门走走', '天放晴了', '绕过小桥', '慢慢回家'];
  const { q, cmd, requests, reply, get, tick } = await open(t, refresh + card(firstId,
    lines.join('<br>') + '<br><br><span><span>展开</span></span>', { after: params(firstId) }), {
    groups: ['随笔'], 'author-groups': { 'uid:81': ['随笔'] }, 'last-successful-check': Date.now() - 60000
  });
  assert.equal(q('.post .prose').textContent, lines.join('\n'));
  assert.equal(q('.post-body h3'), null);
  assert.equal(q('.actions a').textContent, '打开原动态');
  assert.equal(requests.length, 0);
  cmd('comment'); await flush(); await reply(page(1, ['51'], true));
  assert.doesNotMatch(q('.comment-context').textContent, /展开/);
  cmd('check');
  assert.match(q('[data-cmd=check]').textContent, /检查中/);
  assert.match(q('#refresh-status').textContent, /上次/);
  assert.equal(q('[data-cmd=comment]').textContent, '收起评论');
  cmd('expand');
  assert.equal(requests.length, 2);
  assert.equal(requests.at(-1).url, 'https://www.bilibili.com/opus/' + firstId);
  await reply(articleSample('', lines[0], lines.slice(1).map(line => `<p>${line}</p>`).join('')));
  assert.equal(q('.post .prose').textContent, lines.join('\n'));
  assert.match(q('.actions').textContent, /已是全文/);
  assert.equal(q('[data-cmd=expand], .post-status'), null);
  await tick(6600);
  assert.equal(q('#comments').hidden, false);
  assert.equal(q('.post .tag').textContent, '随笔');
  assert.deepEqual(get('author-groups'), { 'uid:81': ['随笔'] });
  assert.equal(requests.length, 2);
});

test('纯文本展开标记按需读本条原动态，失败可重试，折叠后复用正文', async t => {
  const brief = '今天去看展\n这是一幅画';
  const { q, cmd, requests, reply } = await open(t,
    card(firstId, brief + '\n\n\u00a0展开\u200b') + card(secondId, '另一条动态', { after: params(secondId) }));
  assert.equal(q('.post .prose').textContent, brief);
  assert.equal(requests.length, 0);
  cmd('expand');
  assert.equal(requests[0].url, 'https://www.bilibili.com/opus/' + firstId);
  await reply(articleSample('', '其他人的文字'));
  assert.match(q('[data-cmd=expand]').textContent, /重试/);
  assert.equal(q('.post .prose').textContent, brief);
  cmd('expand');
  await reply(articleSample('', brief + '，很大的一幅画。'));
  assert.match(q('.post .prose').textContent, /很大的一幅画/);
  cmd('fold');
  assert.equal(q('.post .prose').textContent, brief);
  cmd('expand');
  assert.match(q('.post .prose').textContent, /很大的一幅画/);
  assert.equal(requests.length, 2);
});

test('普通动态嵌套的原生折叠控件可直接展开，不点击隐藏控件或请求详情', async t => {
  const { doc, cmd, q, requests, tick } = await open(t, card(firstId,
    '原来的文字<br><span class="text-fold" aria-expanded="false"><span>展开</span></span>',
    { before: '<button hidden>展开</button>' }));
  const action = doc.querySelector('.text-fold');
  let clicks = 0;
  doc.querySelector('[hidden]').onclick = () => assert.fail('点击了隐藏控件');
  action.onclick = () => {
    clicks++;
    action.setAttribute('aria-expanded', 'true');
    action.firstElementChild.textContent = '收起';
    action.before('还有下一行');
  };
  assert.equal(q('.post .prose').textContent, '原来的文字');
  cmd('expand'); await tick(120);
  assert.equal(clicks, 1);
  assert.equal(q('.post .prose').textContent, '原来的文字\n还有下一行');
  assert.ok(q('[data-cmd=fold]'));
  cmd('fold');
  assert.equal(q('.post .prose').textContent, '原来的文字');
  assert.equal(requests.length, 0);
});

test('只处理正文末端的独立控件，保留作者句子、段落和其他卡片文字', async t => {
  const body = ['请把这幅画展开', '请把地图<span>展开</span>', '展开<br>然后继续', '一<br>展开<br>二', '展开',
    '按原样收起', '这是全文', '本条正文'];
  const extra = '<div class="reply-list"><button>展开</button></div>' +
    '<div class="bili-dyn-item__orig"><span class="bili-rich-text__action">展开</span></div>';
  const { all, q, requests } = await open(t, body.map((text, i) =>
    card(String(i + 1), text, { after: extra })).join(''));
  assert.deepEqual(all('.post .prose').map(el => el.textContent),
    ['请把这幅画展开', '请把地图展开', '展开\n然后继续', '一\n展开\n二', '展开', '按原样收起', '这是全文', '本条正文']);
  assert.equal(q('[data-cmd=expand]'), null);
  assert.equal(requests.length, 0);
});

test('可读充电动态的无类名展开控件只在点击时触发，并保留原生换行', async t => {
  const { q, doc, requests, cmd, tick } = await open(t,
    card('', '第一行<br>第二行<br><br><span style="cursor:pointer"><span>展开</span></span>',
      { before: '<i class="charging-label">充电专属</i>' }) +
    card(secondId, '锁定摘要<br>展开', { after: '<div class="paywall">充电后查看</div>' }));
  const control = doc.querySelector('[style*="cursor"]');
  let clicks = 0;
  control.addEventListener('click', () => {
    clicks++;
    control.firstChild.textContent = '收起';
    control.before('已经读到最后一行', doc.createElement('br'));
  });
  assert.doesNotMatch(q('#feed').textContent, /锁定摘要/);
  assert.equal(q('.post .prose').textContent, '第一行\n第二行');
  assert.equal(clicks, 0);
  cmd('expand'); await tick(130);
  assert.equal(clicks, 1);
  assert.equal(q('.post .prose').textContent, '第一行\n第二行\n\n已经读到最后一行');
  cmd('fold'); cmd('expand');
  assert.equal(clicks, 1);
  assert.equal(requests.length, 0);
});

test('检查期间充电卡片重新锁定，立即停止正文请求并关闭评论，不计为刷新成功', async t => {
  const { doc, q, cmd, tick, get, requests, reply } = await open(t, refresh +
    card(firstId, '两行文字<br>暂时可读<br><br>展开', { before: '<i class="charging-label">充电专属</i>', after: params(firstId) }) +
    card(secondId, '另一条动态'));
  cmd('comment'); await flush(); await reply(page(1, ['37'], true));
  cmd('check');
  cmd('expand');
  assert.equal(requests.at(-1).url, 'https://www.bilibili.com/opus/' + firstId);
  doc.querySelector('.bili-dyn-item').insertAdjacentHTML('beforeend', '<button class="locked">充电后查看</button>');
  await tick(150);
  assert.equal(requests.at(-1).aborted, true);
  assert.equal(q('#comments').hidden, true);
  assert.equal(q('.comment-context').textContent, '');
  assert.doesNotMatch(q('#feed').textContent, /暂时可读/);
  assert.equal(q('.post .prose').textContent, '另一条动态');
  assert.equal(get('last-successful-check'), undefined);
  await reply(articleSample('', '两行文字<br>暂时可读的内容已返回'));
  assert.doesNotMatch(q('#feed').textContent, /暂时可读/);
  await tick(6500);
  assert.equal(get('last-successful-check'), undefined);
  assert.equal(q('[data-cmd=check]').disabled, false);
});

test('整张卡片可点击时不误点正文尾行，详情页要求解锁时保留可见预览', async t => {
  const { doc, q, cmd, requests, reply } = await open(t, card(firstId,
    '已显示的一段<br><br><span style="cursor:pointer">展开</span>\n[图片]',
    { before: '<i class="charging-label">充电专属</i>' }));
  const rich = doc.querySelector('.bili-rich-text__content');
  rich.style.cursor = 'pointer';
  let clicks = 0;
  rich.addEventListener('click', () => ++clicks);
  assert.equal(q('.post .prose').textContent, '已显示的一段');
  cmd('expand');
  assert.equal(clicks, 0);
  assert.equal(requests[0].url, 'https://www.bilibili.com/opus/' + firstId);
  await reply(articleSample('', '已显示的一段，不应显示的详情', '<div class="paywall">充电后查看</div>'));
  assert.equal(q('.post .prose').textContent, '已显示的一段');
  assert.match(q('.post-status').textContent, /权限/);
  assert.match(q('[data-cmd=expand]').textContent, /重试/);
  assert.equal(q('.actions a').href, requests[0].url);
});
