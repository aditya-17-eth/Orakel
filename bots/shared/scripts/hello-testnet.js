import { Keypair } from '@stellar/stellar-sdk';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { str } from '../scval.js';
import { checkNetwork, deploy, fund, read } from './testnet-rpc.js';
import { digest } from '../settlement.js';
import { publicRoot } from '../evidence-files.js';

const wasm = await readFile(process.argv[2]);
const user = Keypair.random();
const output = { network:'testnet', protocol: await checkNetwork(), wasmHash: digest(wasm) };
await fund(user.publicKey());
output.contract = await deploy(wasm, user, (step, receipt) => { output[step] = receipt; });
output.hello = await read(output.contract, 'hello', [str('Valantyr')]);
if (output.hello.join(' ') !== 'Hello Valantyr') throw new Error('Hello check failed');
console.log(output);
await writeFile(join(publicRoot, 'hello-' + output.contract + '.json'), JSON.stringify(output, null, 2) + '\n', {flag:'wx'});
