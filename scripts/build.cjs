const fs = require('node:fs');
const path = require('node:path');
const { version } = require('../package.json');

const base = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(base, 'src', file), 'utf8').replace(/\r\n/g, '\n').trimEnd();
const header = read('metadata.txt').replace('{{version}}', version);
const modules = ['common', 'settings', 'source', 'timeline', 'content', 'comments', 'dialogs', 'view', 'reader', 'main'];
const sources = modules.map(name => `// ── ${name} ──\n${read(name + '.js')}`);
const css = read('reader.css');
if (css.includes('`') || css.includes('${')) throw Error('Unexpected template literal in reader.css');
const body = ["'use strict';", 'const READER_CSS = `\n' + css + '\n`;', ...sources].join('\n\n');
const script = header + '\n\n(() => {\n' + body.replace(/^(?=.)/gm, '  ') + '\n})();\n';

for (const suffix of ['user.js', 'txt']) {
  const file = path.join(base, 'bilibili-office-reader.' + suffix);
  if (process.argv.includes('--check')) {
    if (fs.readFileSync(file, 'utf8') !== script) throw Error(path.basename(file) + ' 已过期，请先运行 pnpm run build');
  } else {
    fs.writeFileSync(file, script);
  }
}
