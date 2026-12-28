const clean = value => String(value ?? '').replace(/\u200b/g, '').replace(/[ \t]+/g, ' ')
  .replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

const esc = value => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#039;');

const unique = values => [...new Set(values)];
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const normalizeText = value => clean(value).normalize('NFKC').toLowerCase();
const isId = value => typeof value === 'string' && /^[1-9]\d*$/.test(value);

function formatClock(timestamp) {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  const options = { hour: '2-digit', minute: '2-digit', hour12: false };
  if (date.toDateString() !== new Date().toDateString()) Object.assign(options, { month: 'numeric', day: 'numeric' });
  return date.toLocaleString('zh-CN', options);
}

function setText(element, value) {
  if (element.textContent !== value) element.textContent = value;
}

function trapTab(event, container) {
  if (event.key !== 'Tab') return;
  const fields = [...container.querySelectorAll('button, input, select, a[href], textarea, [tabindex="0"]')]
    .filter(field => !field.disabled && !field.closest('[hidden], [inert]') && field.type !== 'hidden');
  const active = container.getRootNode().activeElement;
  if (active === (event.shiftKey ? fields[0] : fields.at(-1))) {
    event.preventDefault();
    (event.shiftKey ? fields.at(-1) : fields[0])?.focus();
  }
}
