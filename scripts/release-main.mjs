// Local pre-push entry point. Only publish a clean, fast-forward main release.
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';

const git = (...args) => execFileSync('git', args, {encoding:'utf8'}).trim();
const [remote, base, head] = process.argv.slice(2);
if (remote !== 'origin' || !/^[0-9a-f]{40}$/.test(base) || !/^[0-9a-f]{40}$/.test(head)) {
  throw new Error('Expected origin, base and head from the local Git hook.');
}
if (!git('diff','--name-only',base,head,'--','backend/*.gs','src/answer-rules.js','src/campaign-rules.js','src/room-catalog.js')) process.exit(0);
git('merge-base','--is-ancestor',base,head);
if (git('rev-parse','HEAD') !== head || git('branch','--show-current') !== 'main' ||
    git('status','--porcelain','--untracked-files=no')) throw new Error('Use a clean main checkout for releases.');
const run = (cmd,args,env=process.env) => execFileSync(cmd,args,{stdio:'inherit',env});
run('npm',['run','check']);
run('npm',['run','build']);
const {version} = JSON.parse(fs.readFileSync('version.json','utf8'));
run(process.execPath,['scripts/deploy-gas.mjs','--main-only','--description',
  'HinHin ' + version.split('.').pop() + ' ' + head.slice(0,7)],{
    ...process.env, GAS_BASE_COMMIT:base,
    GAS_SCRIPT_ID:git('config','--local','hinhin.scriptId'),
    LOCAL_CLASP:git('config','--local','hinhin.clasp')
  });
