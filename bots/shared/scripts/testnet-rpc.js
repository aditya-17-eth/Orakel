// Deliberately independent of dotenv, application credentials and all mainnet settings.
import { Account, Address, SorobanDataBuilder, Contract, Networks, Operation, StrKey, TransactionBuilder, rpc, scValToNative, xdr } from '@stellar/stellar-sdk';
import { setTimeout as sleep } from 'node:timers/promises';
import { digest } from '../settlement.js';

export const passphrase = Networks.TESTNET;
export const server = new rpc.Server('https://soroban-testnet.stellar.org');
export const call = (id, method, args = []) => new Contract(id).call(method, ...args);
const reader = new Account(StrKey.encodeEd25519PublicKey(Buffer.alloc(32)), '0');

export async function checkNetwork() {
  const network = await server.getNetwork();
  if (network.passphrase !== passphrase) throw new Error('Expected Stellar testnet');
  return network.protocolVersion;
}

export async function fund(publicKey) {
  const result = await fetch('https://friendbot.stellar.org/?addr=' + publicKey,
    { signal: AbortSignal.timeout(60000) });
  if (!result.ok) throw new Error('Friendbot HTTP ' + result.status + ': ' + (await result.text()).slice(0,200));
}

function transaction(account, ops, sorobanData) {
  const builder = new TransactionBuilder(account, { fee: '1000', networkPassphrase: passphrase, sorobanData });
  for (const op of ops) builder.addOperation(op);
  return builder.setTimeout(100).build();
}

export async function preview(op, signer) {
  const tx = transaction(signer ? await server.getAccount(signer.publicKey()) : reader,
    [op.ttlKeys ? Operation.extendFootprintTtl({ extendTo: op.extendTo }) : op],
    op.ttlKeys ? new SorobanDataBuilder().setReadOnly(op.ttlKeys).build() : undefined);
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new Error('Simulation failed: ' + sim.error.slice(0, 1000));
  const resources = sim.transactionData.build().resources();
  const stats = {
    instructions: resources.instructions(), readBytes: resources.diskReadBytes(),
    writeBytes: resources.writeBytes(), readOnlyKeys: resources.footprint().readOnly().length,
    writeKeys: resources.footprint().readWrite().length, minResourceFee: sim.minResourceFee,
  };
  return { tx, sim, stats, value: sim.result?.retval ? scValToNative(sim.result.retval) : undefined };
}

export async function read(id, method, args) {
  return (await preview(call(id, method, args))).value;
}

// Use raw confirmation to remain independent of SDK transaction-meta decoding
// when a protocol upgrade adds a new ledger entry type.
async function confirmed(hash) {
  for (let attempt = 0; attempt < 44; attempt++) {
    await sleep(1600);
    const response = await fetch('https://soroban-testnet.stellar.org', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getTransaction', params: { hash } }),
      signal: AbortSignal.timeout(15000)
    });
    if (!response.ok) continue;
    const { result, error } = await response.json();
    if (error) throw new Error(JSON.stringify(error));
    if (result.status === 'NOT_FOUND') continue;
    if (result.status !== 'SUCCESS') throw new Error('Rejected on testnet ' + hash + ' ' + result.resultXdr);
    return { hash, ledger: result.ledger, closedAt: new Date(result.createdAt * 1000).toISOString(),
      chargedStroops: xdr.TransactionResult.fromXDR(result.resultXdr, 'base64').feeCharged().toString() };
  }
  throw new Error('Confirmation uncertain. Check hash before retrying: ' + hash);
}

export async function send(step, signers, op, record) {
  const [source] = signers;
  let tx, stats, value;
  if (Array.isArray(op)) {
    tx = transaction(await server.getAccount(source.publicKey()), op);
  } else {
    const p = await preview(op, source);
    if (BigInt(p.stats.minResourceFee) + 1000n > 0xffffffffn) {
      // CAP-66: large refundable rent fits in the outer int64 fee. The
      // signed inner envelope carries the full Soroban data and auth.
      const envelope = p.tx.toEnvelope();
      const inner = envelope.v1().tx();
      inner.ext(new xdr.TransactionExt(1, p.sim.transactionData.build()));
      if (p.sim.result?.auth) inner.operations()[0].body().invokeHostFunctionOp().auth(p.sim.result.auth);
      const signed = TransactionBuilder.fromXDR(envelope, passphrase);
      signed.sign(...signers);
      tx = TransactionBuilder.buildFeeBumpTransaction(source.publicKey(), '1000', signed, passphrase);
    } else {
      tx = rpc.assembleTransaction(p.tx, p.sim).build();
    }
    stats = p.stats;
    value = p.value;
  }
  tx.sign(...signers);
  const sent = await server.sendTransaction(tx);
  if (!['PENDING','DUPLICATE'].includes(sent.status)) {
    throw new Error(step + ' ' + sent.status + ' ' + (sent.errorResult?.result().switch().name ?? '') +
      ' fee=' + tx.fee + ' ' + (sent.errorResult?.toXDR('base64') ?? ''));
  }
  console.log(step, sent.hash);
  const receipt = await confirmed(sent.hash);
  await record(step, { ...receipt, stats });
  return value;
}

export async function deploy(wasm, signer, record) {
  const wasmHash = Buffer.from(digest(wasm), 'hex');
  await send('upload', [signer], Operation.uploadContractWasm({ wasm }), record);
  const id = await send('deploy', [signer], Operation.createCustomContract({
    address: new Address(signer.publicKey()), wasmHash
  }), record);
  if (!/^C[A-Z2-7]{55}$/.test(id)) throw new Error('Deployment did not yield a contract address');
  return id;
}
