// Local testnet UI launcher. Build and start with the same public run.
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {verifyFreeze} from '../bots/shared/full-orbit.js';

const [run='p1',mode='dev'] = process.argv.slice(2);
if (!['p1','full-orbit'].includes(run) || !['dev','build','start'].includes(mode)) {
  throw new Error('Usage: node scripts/valantyr-web.mjs p1|full-orbit dev|build|start');
}
const file = new URL('../docs/valantyr/12-validation/runs/'+run+'.json',import.meta.url);
const state = JSON.parse(readFileSync(file,'utf8'));
if (state.run!==run || state.network!=='testnet' || state.asset!=='VUSD' ||
    state.wasmHash!==verifyFreeze() || !state.contract || !state.token) {
  throw Error('Expected an initialized frozen testnet instance');
}
// While recording, use the live market route. The homepage always identifies a
// completed archive, so no future transactions are presented as already settled.
const archive = run === 'full-orbit' && process.env.VALANTYR_REPLAY_RUN !== 'full-orbit' ? 'p1' : run;
const replay = spawnSync(process.execPath,[fileURLToPath(new URL('../bots/shared/scripts/replay.js',import.meta.url)),archive],
  {encoding:'utf8',stdio:['ignore','pipe','inherit']});
if (replay.status!==0) throw Error('Archive failed verification');
const cwd = fileURLToPath(new URL('../frontend/',import.meta.url));
const next = fileURLToPath(new URL('../frontend/node_modules/next/dist/bin/next',import.meta.url));
const endpoint = 'https://soroban-testnet.stellar.org';
const env = {...process.env,
  NEXT_PUBLIC_STELLAR_NETWORK:'testnet', NEXT_PUBLIC_ORAKEL_CONTRACT_ID:state.contract,
  NEXT_PUBLIC_TEST_USDC_SAC:state.token, NEXT_PUBLIC_TEST_ASSET:'VUSD', NEXT_PUBLIC_ADMIN_ADDRESS:state.accounts.admin,
  NEXT_PUBLIC_STELLAR_RPC_URL:endpoint, NEXT_PUBLIC_STELLAR_SUBMIT_RPC_URL:endpoint,
  VALANTYR_SUPABASE_SECRET_KEY:'', SUPABASE_SERVICE_ROLE_KEY:'', SUPABASE_URL:'', VALANTYR_REPLAY_RUN:archive,
};
const hosted = process.env.VALANTYR_HOSTED_PROJECT !== undefined;
if (hosted) {
  if (run !== 'p1' || !['dev','start'].includes(mode) || process.env.VALANTYR_HOSTED_PROJECT !== 'wjgrcwrzolutluwdinwn' ||
      process.env.SUPABASE_URL !== 'https://wjgrcwrzolutluwdinwn.supabase.co' ||
      !process.env.SUPABASE_SERVICE_ROLE_KEY?.startsWith('sb_secret_')) {
    throw new Error('Hosted access requires the local P1 testnet profile');
  }
  env.VALANTYR_SUPABASE_SECRET_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
  env.SUPABASE_URL = process.env.SUPABASE_URL;
  env.SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
}
const args=mode==='build' ? [] : ['--hostname','127.0.0.1','--port',process.env.PORT || '3000'];
if (mode === 'dev') args.push('--webpack');
console.log('Testnet markets',state.contract,'Homepage archive',archive);
const result=spawnSync(process.execPath,[next,mode,...args],{cwd,env,stdio:'inherit'});
if (result.error) throw result.error;
process.exitCode=result.status ?? 1;
