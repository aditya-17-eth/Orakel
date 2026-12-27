// Disposable testnet pilot: a synthetic P-256 WebAuthn authenticator, a real
// Smart Account Kit wallet, and a P27 delegate with a VUSD spending policy.
import assert from 'node:assert/strict';
import { createECDH, createHash, createHmac, createPrivateKey, sign } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { Address, Asset, Contract, Horizon, Keypair, Networks, Operation, TransactionBuilder, nativeToScVal, rpc, scValToNative, xdr } from '@stellar/stellar-sdk';
import { SmartAccountKit, MemoryStorage, createCallContractContext, createDelegatedSigner, createSpendingLimitParams, KNOWN_AUTH_DIGEST_SCHEMES } from 'smart-account-kit';
import { buildFaucetChallenge, VUSD_ISSUER, VUSD_SAC } from '../../frontend/src/lib/faucet-proof.ts';

const origin='https://soroban-testnet.stellar.org';
const passphrase=Networks.TESTNET;
const wasmHash='c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1';
const verifier='CC7EKIHQP3TN4CARQDND6CEOY2UXLWWC2X5GHTD5NLAT7BG5GPZIOM3F';
const policy='CC3CEYQAP6NPNFIYSWL5MVZRCPJZGWX4XO7WDEJOUVGO2FZX5OONYPA5';
const distributor='GAFPZDWFHQMBZNNEJWJ54RO76KUQ6EMQS5GXMNRCN74XF2FTAI6U3XMD';
const asset=new Asset('VUSD',VUSD_ISSUER);
const horizon=new Horizon.Server('https://horizon-testnet.stellar.org');
const server=new rpc.Server(origin);
const state=fileURLToPath(new URL('../../target/valantyr-smart-account/',import.meta.url));
mkdirSync(state,{recursive:true});
const path=name=>join(state,name+'.json');
const save=(name,value)=>writeFileSync(path(name),JSON.stringify(value,(_,v)=>typeof v==='bigint'?String(v):v,2)+'\n',{flag:'wx',flush:true});
const load=name=>JSON.parse(readFileSync(path(name)));
const hash=bytes=>createHash('sha256').update(bytes).digest();
const seed=Buffer.from(process.env.VALANTYR_SMART_ACCOUNT_PILOT||'','base64');
delete process.env.VALANTYR_SMART_ACCOUNT_PILOT;
assert.equal(seed.length,32,'Use the protected disposable test seed');
const derive=label=>createHmac('sha256',seed).update(`valantyr-smart-account:${label}`).digest();
const payer=Keypair.fromRawEd25519Seed(derive('fee-payer'));
const delegate=Keypair.fromRawEd25519Seed(derive('delegate'));
const credentialId=derive('credential-id').toString('base64url');
const p256=createECDH('prime256v1');
p256.setPrivateKey(derive('software-authenticator'));
const pub=p256.getPublicKey();
const privateKey=createPrivateKey({format:'jwk',key:{kty:'EC',crv:'P-256',x:pub.subarray(1,33).toString('base64url'),
  y:pub.subarray(33,65).toString('base64url'),d:p256.getPrivateKey().toString('base64url')}});
seed.fill(0);
let authCount=0;
const rpId='localhost';
const siteOrigin='http://localhost:3695';
// This is explicitly a software test authenticator, not a user's device.
const webAuthn={
  async startRegistration({optionsJSON}) {
    assert.equal(optionsJSON.rp.id,rpId);
    return {id:credentialId,rawId:credentialId,type:'public-key',clientExtensionResults:{},response:{
      publicKey:pub.toString('base64url'),publicKeyAlgorithm:-7,transports:['internal']}};
  },
  async startAuthentication({optionsJSON}) {
    assert.equal(optionsJSON.rpId,rpId);
    assert(optionsJSON.allowCredentials?.some(item=>item.id===credentialId) ?? true);
    const clientData=Buffer.from(JSON.stringify({type:'webauthn.get',challenge:optionsJSON.challenge,origin:siteOrigin,crossOrigin:false}));
    const counter=Buffer.alloc(4); counter.writeUInt32BE(++authCount);
    const authenticatorData=Buffer.concat([hash(rpId),Buffer.from([0x05]),counter]);
    const signature=sign('sha256',Buffer.concat([authenticatorData,hash(clientData)]),privateKey);
    return {id:credentialId,rawId:credentialId,type:'public-key',clientExtensionResults:{},response:{
      clientDataJSON:clientData.toString('base64url'),authenticatorData:authenticatorData.toString('base64url'),
      signature:signature.toString('base64url')}};
  },
};

const storage=new MemoryStorage();
const kit=new SmartAccountKit({rpcUrl:origin,networkPassphrase:passphrase,accountWasmHash:wasmHash,
  webauthnVerifierAddress:verifier,deployerSecret:payer.secret(),rpId,allowedOrigins:[siteOrigin],
  webAuthn,storage,indexerUrl:false,timeoutInSeconds:90,signatureExpirationLedgers:60});

async function account(address) {
  try {return await horizon.loadAccount(address);} catch(error) {if(error.response?.status===404)return null;throw error;}
}
async function fund(key) {
  if(await account(key.publicKey()))return;
  const res=await fetch('https://friendbot.stellar.org/?addr='+key.publicKey(),{signal:AbortSignal.timeout(45000)});
  assert(res.ok,'Friendbot could not fund pilot account');
  assert(await account(key.publicKey()));
}
async function classic(label,operation) {
  if(existsSync(path(label)))return load(label).hash;
  const tx=new TransactionBuilder(await account(payer.publicKey()),{fee:'1000',networkPassphrase:passphrase})
    .addOperation(operation).setTimeout(60).build();
  const hash=Buffer.from(tx.hash()).toString('hex');
  save(label+'-intent',{hash});
  tx.sign(payer);
  const receipt=await horizon.submitTransaction(tx);
  assert.equal(receipt.hash,hash);
  save(label,{hash,ledger:receipt.ledger});
  return hash;
}
async function confirm(txHash) {
  assert(/^[a-f0-9]{64}$/.test(txHash));
  for(let i=0;i<20;i++) {
    const res=await fetch(`https://horizon-testnet.stellar.org/transactions/${txHash}`,{signal:AbortSignal.timeout(15000)});
    if(res.ok) {
      const value=await res.json();
      assert(value.successful && Number.isSafeInteger(value.ledger));return value;
    }
    assert.equal(res.status,404);await delay(1500);
  }
  throw Error(`Confirmation pending for ${txHash}`);
}
const addr=a=>Address.fromString(a).toScVal();
const token=new Contract(VUSD_SAC);
async function balance(address) {
  const tx=new TransactionBuilder(await server.getAccount(payer.publicKey()),{fee:'1000',networkPassphrase:passphrase})
    .addOperation(token.call('balance',addr(address))).setTimeout(60).build();
  const simulation=await server.simulateTransaction(tx);
  assert(!rpc.Api.isSimulationError(simulation),'Balance read failed');
  return BigInt(scValToNative(simulation.result.retval));
}
async function transferFromPayer(to,amount) {
  const current=await server.getAccount(payer.publicKey());
  const raw=new TransactionBuilder(current,{fee:'1000',networkPassphrase:passphrase})
    .addOperation(token.call('transfer',addr(payer.publicKey()),addr(to),nativeToScVal(amount,{type:'i128'}))).setTimeout(60).build();
  const sim=await server.simulateTransaction(raw);
  assert(!rpc.Api.isSimulationError(sim),sim.error||'Token transfer simulation failed');
  const tx=rpc.assembleTransaction(raw,sim).build();
  assert(BigInt(tx.fee)<=150000000n);
  const hash=Buffer.from(tx.hash()).toString('hex');
  save('wallet-fund-intent',{hash,to,amount});
  tx.sign(payer);
  const receipt=await server.sendTransaction(tx);
  assert(['PENDING','DUPLICATE'].includes(receipt.status)&&receipt.hash===hash,'Funding transaction rejected');
  const result=await confirm(hash);
  save('wallet-fund',{hash,ledger:result.ledger});
}

async function getVusd() {
  const source=await account(payer.publicKey());
  if(!source.balances.some(b=>b.asset_code==='VUSD'&&b.asset_issuer===VUSD_ISSUER)) {
    await classic('trustline',Operation.changeTrust({asset,limit:'25'}));
  }
  if(existsSync(path('claim')))return;
  assert.equal(await balance(payer.publicKey()),0n);
  const issuedAt=Date.now();
  const challenge=TransactionBuilder.fromXDR(buildFaucetChallenge(payer.publicKey(),issuedAt),passphrase);
  challenge.sign(payer);
  save('claim-intent',{address:payer.publicKey(),issuedAt});
  const response=await fetch('https://orakel-one.vercel.app/api/faucet',{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({address:payer.publicKey(),issuedAt,signedXdr:challenge.toXDR()}),signal:AbortSignal.timeout(45000)});
  const value=await response.json();
  assert(response.ok&&value.ok&&value.amount==='25',value.error||'Unable to fund pilot VUSD');
  save('claim',{hash:value.hash});
  assert.equal(await balance(payer.publicKey()),250000000n);
}

function success(result,label) {
  assert(result?.success,`${label}: ${result?.error?.message||'transaction failed'}`);
  assert(/^[a-f0-9]{64}$/.test(result.hash));
  return result.hash;
}

async function run() {
  assert.equal((await server.getNetwork()).passphrase,passphrase);
  assert.equal(KNOWN_AUTH_DIGEST_SCHEMES[wasmHash],'preimage-v1');
  await fund(payer);await fund(delegate);
  let wallet;
  if(existsSync(path('wallet'))) {
    const saved=load('wallet');
    wallet=saved.contractId;
    const receipt=await confirm(saved.hash);
    assert.equal(receipt.ledger,saved.ledger);
    const envelope=TransactionBuilder.fromXdr(receipt.envelope_xdr,passphrase);
    const tx=envelope.innerTransaction ?? envelope;
    assert.equal(tx.operations.length,1);
    const create=tx.operations[0].func.createContractV2;
    assert.equal(Buffer.from(create.executable.wasmHash.toBytes()).toString('hex'),wasmHash);
    // Restore the local provenance record. Kit rechecks the transaction,
    // constructor, signer and fresh assertion when connecting.
    await storage.save({credentialId,publicKey:pub,contractId:wallet,createdAt:Date.parse(receipt.created_at),
      isPrimary:true,deploymentStatus:'deployed',birthWasmHash:wasmHash,creationTransactionHash:saved.hash,
      creationLedger:receipt.ledger,birthConstructorArgsHash:hash(xdr.ScVal.scvVec(create.constructorArgs).toXdr()).toString('hex')});
    const restored=await kit.connectWallet({credentialId,contractId:wallet,fresh:true});
    assert.equal(restored?.contractId,wallet);
  } else {
    const created=await kit.createWallet('Valantyr test pilot','Software WebAuthn',{autoSubmit:true,forceMethod:'rpc'});
    wallet=created.contractId;
    const txHash=success(created.submitResult,'Create smart account');
    const receipt=await confirm(txHash);
    save('wallet',{contractId:wallet,hash:txHash,ledger:receipt.ledger,wasmHash,payer:payer.publicKey(),delegate:delegate.publicKey()});
    console.log('Smart Account Kit deployed:',wallet,txHash);
  }
  const {result:owner}=await kit.rules.get(0);
  assert(owner.signers.some(signer=>signer.tag==='External'));
  const delegateSigner=createDelegatedSigner(delegate.publicKey());
  kit.externalSigners.addFromSecret(delegate.secret());
  if(!existsSync(path('rule'))) {
    const expiry=(await server.getLatestLedger()).sequence+720;
    const parameters=kit.convertPolicyParams('spending_limit',createSpendingLimitParams(100000n,720));
    const tx=await kit.rules.add(createCallContractContext(VUSD_SAC),'VUSD delegate',[delegateSigner],new Map([[policy,parameters]]),expiry);
    const txHash=success(await kit.signAndSubmitAdmin(tx,{forceMethod:'rpc'}),'Install scoped delegate');
    const receipt=await confirm(txHash);
    save('rule',{id:1,hash:txHash,ledger:receipt.ledger,expiry,token:VUSD_SAC,limitRaw:'100000',periodLedgers:720});
    console.log('Installed P27 delegated VUSD rule:',txHash);
  }
  const {result:rule}=await kit.rules.get(1);
  assert(rule.signers.some(signer=>signer.tag==='Delegated'&&String(signer.values[0])===delegate.publicKey()));
  await getVusd();
  if(!existsSync(path('wallet-fund'))) {
    assert.equal(await balance(wallet),0n);
    await transferFromPayer(wallet,300000n);
    assert.equal(await balance(wallet),300000n);
  }
  const selected=[{type:'wallet',walletAddress:delegate.publicKey(),signer:delegateSigner}];
  const options={forceMethod:'rpc',resolveContextRuleIds:()=>[1]};
  if(!existsSync(path('delegate-transfer'))) {
    if(!existsSync(path('over-cap'))) {
      const rejected=await kit.multiSigners.transfer(VUSD_SAC,distributor,0.02,selected,options);
      assert(!rejected.success && /Auth, InvalidAction/.test(rejected.error?.message ?? ''), 'Expected on-chain authorization rejection above the limit');
      assert.equal(await balance(wallet),300000n);
      save('over-cap',{rejected:true,reason:rejected.error.message});
      console.log('P27 delegate rejected above 0.01 VUSD allowance');
    }
    const txHash=success(await kit.multiSigners.transfer(VUSD_SAC,distributor,0.01,selected,options),'Delegate transfer');
    const receipt=await confirm(txHash);
    const tx=TransactionBuilder.fromXdr(receipt.envelope_xdr,passphrase);
    const auth=tx.operations[0].auth||[];
    const entries=auth.map(entry=>({credentialType:entry.credentials.type,function:entry.rootInvocation.function.contractFn?.functionName.toString()}));
    assert(entries.some(entry=>entry.function==='__check_auth'),'Expected delegated authentication invocation');
    assert.equal(await balance(wallet),200000n);
    save('delegate-transfer',{hash:txHash,ledger:receipt.ledger,amount:'0.01',entries});
    console.log('Delegated 0.01 VUSD transfer confirmed:',txHash);
  }
  if(!existsSync(path('cumulative-cap'))) {
    const second=await kit.multiSigners.transfer(VUSD_SAC,distributor,0.01,selected,options);
    assert(!second.success && /Auth, InvalidAction/.test(second.error?.message ?? ''), 'Expected on-chain authorization rejection after consuming the allowance');
    assert.equal(await balance(wallet),200000n);
    save('cumulative-cap',{rejected:true,reason:second.error.message});
  }
  if(!existsSync(path('passkey-transfer'))) {
    const txHash=success(await kit.transfer(VUSD_SAC,distributor,0.02,{forceMethod:'rpc',resolveContextRuleIds:()=>[0]}),'WebAuthn recovery transfer');
    const receipt=await confirm(txHash);
    assert.equal(await balance(wallet),0n);
    save('passkey-transfer',{hash:txHash,ledger:receipt.ledger,amount:'0.02'});
  }
  if(!existsSync(path('return'))) {
    assert.equal(await balance(payer.publicKey()),249700000n);
    await classic('return',Operation.payment({asset,destination:distributor,amount:'24.97'}));
    assert.equal(await balance(payer.publicKey()),0n);
  }
  console.log('Pilot complete:',{wallet,rule:load('rule'),delegated:load('delegate-transfer'),passkey:load('passkey-transfer'),softwareAuthAssertions:authCount});
}

run().catch(error=>{console.error('Smart account pilot stopped:',error?.message||'unknown');process.exitCode=1;});
