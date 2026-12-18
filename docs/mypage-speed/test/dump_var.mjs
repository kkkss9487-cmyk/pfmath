// 모의/실제 실행코드에서 APP_HTML 실제 값을 꺼내 파일로 저장 (검수용)
import fs from 'node:fs'; import vm from 'node:vm';
const [src, name, out] = process.argv.slice(2);
const fake = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : fake()), apply: () => fake() });
const ctx = { console };
for (const g of ['SpreadsheetApp', 'HtmlService', 'PropertiesService', 'Utilities', 'Session', 'ScriptApp', 'CacheService', 'LockService', 'DriveApp', 'UrlFetchApp', 'ContentService', 'Logger']) ctx[g] = fake();
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(src, 'utf8') + '\n;globalThis.__o = ' + name + ';', ctx);
fs.writeFileSync(out, ctx.__o);
console.log(out, ctx.__o.length);
