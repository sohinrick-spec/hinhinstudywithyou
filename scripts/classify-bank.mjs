// Usage: node scripts/classify-bank.mjs live-bank.json [report.csv] [pending.csv]
// The live input stays local. Use the very same filtering and rules as the app.
import fs from 'node:fs';
import vm from 'node:vm';
const read = path => fs.readFileSync(path,'utf8');
const utils = read('src/utils.js');
const result = read('src/screens-result.js');
const api = read('src/api.js');
const ctx = vm.createContext({});
vm.runInContext([
  result.slice(0,result.indexOf('const ReviewItem')),
  utils.slice(utils.indexOf('function getQuestionFingerprint'),utils.indexOf('const CHAPTER_SIMULATIONS')),
  api.slice(api.indexOf('function mergeQuestionBank'), api.indexOf('const api = {')),
  read('src/concepts.js')
].join('\n'),ctx);
const live = process.argv[2] ? JSON.parse(read(process.argv[2])) : [];
const papers = JSON.parse(read('assets/past-paper-mcq/questions.json'));
const fixes = JSON.parse(read('assets/past-paper-mcq/image-corrections.json'));
const rows = [];
for (const q of ctx.mergeQuestionBank(live,papers,fixes)) {
  const id = String(q.id);
  const {chapter,key,label,source} = ctx.classifyQuestion(q);
  rows.push([id,q.category,chapter,key,label,source,ctx.isQuestionComplete(q)?'可練習':'資料未齊',q.question || q.title]);
}
const pending = rows.filter(r=>!r[3]);
const counts = {live:live.length,papers:papers.length,unique:rows.length,complete:rows.filter(r=>r[6]==='可練習').length,
  classified:rows.length-pending.length,pending:pending.length,chapters:new Set(rows.map(r=>r[2])).size,
  concepts:new Set(rows.map(r=>r[3]).filter(Boolean)).size};
console.log(counts);
function exportReport(path, data) {
  const csv = v => '"'+String(v ?? '').replace(/^[=+\-@\t\r]/,"'$&").replaceAll('"','""')+'"';
  const table=[['題號','原章節','標準章節','概念編號','概念','分類狀態','完整度','題幹'],...data];
  fs.writeFileSync(path,'\ufeff'+table.map(row=>row.map(csv).join(',')).join('\r\n'));
}
if (process.argv[3]) exportReport(process.argv[3],pending.concat(rows.filter(r=>r[3])));
if (process.argv[4]) exportReport(process.argv[4],pending);
