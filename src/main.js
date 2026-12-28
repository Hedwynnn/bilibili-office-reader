// Direct links should open the original dynamic, even when the reader is enabled.
if (/^\/(?:[a-z]{2}(?:-[a-z]+)?\/)?(?:\d+|opus|dynamic)(?:\/|$)/i.test(location.pathname) || window.top !== window.self) return;

const enabledKey = storageKey('enabled');
let reader;
function toggle(next = !reader, remember = true) {
  if (!!reader === next) return;
  if (next) {
    if (!document.body || document.getElementById('bor-reader')) return;
    const host = document.createElement('div');
    host.id = 'bor-reader';
    host.lang = 'zh-CN';
    host.style.cssText = 'all:initial!important;position:fixed!important;inset:0!important;display:block!important;z-index:2147483646!important';
    document.body.append(host);
    try {
      reader = createReader(host, () => toggle(false));
      const lock = document.createElement('style');
      lock.textContent = 'html:has(#bor-reader){overflow:hidden!important;overscroll-behavior:none}';
      host.append(lock);
    } catch (error) {
      host.remove();
      throw error;
    }
  } else {
    reader.dispose();
    reader = null;
  }
  if (remember) GM_setValue(enabledKey, next);
}

function init() {
  if (GM_getValue(enabledKey, true)) toggle(true, false);
  GM_registerMenuCommand('切换办公阅读器（Alt+B）', () => toggle());
  GM_registerMenuCommand('阅读设置与备份', () => {
    if (!reader) toggle(true);
    reader?.settings();
  });
  document.addEventListener('keydown', event => {
    if (event.altKey && !event.ctrlKey && !event.metaKey && !event.repeat && event.key.toLowerCase() === 'b') {
      event.preventDefault();
      toggle();
    }
  });
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
else init();
