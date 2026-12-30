/* 从唯一内容源 ../html 同步站点运行文件到 www/，保持三类交付物版本一致 */
const fs = require('fs');
const path = require('path');

const SRC = path.resolve(__dirname, '..', 'html');
const DST = path.resolve(__dirname, 'www');
const EXCLUDE = new Set(['node_modules', 'tests', 'README.md', '注意事项.md', 'package.json', 'package-lock.json', '.workbuddy']);

function syncDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const name of fs.readdirSync(src)) {
    if (EXCLUDE.has(name)) continue;
    const s = path.join(src, name), d = path.join(dst, name);
    if (fs.statSync(s).isDirectory()) syncDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

fs.rmSync(DST, { recursive: true, force: true });
syncDir(SRC, DST);
console.log('已从 ' + SRC + ' 同步到 ' + DST);
