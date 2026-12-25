import { test } from "node:test";
import assert from "node:assert/strict";
import { activityUnits, estimateBasis, indexedFlow } from "../src/lib/events.ts";

test("LP burn units cannot inflate collateral flow", () => {
  const items = [
    ["liq_add","50000000"],["liq_rem","10000000"],["buy",[true,"30000000","57600000"]],
    ["sell",[false,"15000000","7400000"]],["claim","40000000"],["claim_lp","38000000"]
  ].map(([name, data], ts) => ({name, ts, ...activityUnits(name,data)}));
  assert.deepEqual(items[1],{name:"liq_rem", ts:1, amount:null, shares:1, side:null});
  assert.deepEqual(items[3],{name:"sell", ts:3, amount:0.74, shares:1.5, side:"no"});
  assert.deepEqual(indexedFlow([...items].reverse()).map(p=>p.cum), [-5,-8,-7.26,-3.26,0.54]);
  assert.equal(indexedFlow([{ts:1,name:"liq_rem",amount:100}]).length,0);
});

test("one raw unit stays distinguishable and unrelated events do not become payments", () => {
  assert.equal(activityUnits("claim_lp","1").amount,0.0000001);
  assert.equal(activityUnits("liq_rem","1").shares,0.0000001);
  assert.equal(activityUnits("evidence","12").amount,null);
});

test("a partial sale reduces only the sold side's average cost, even in one ledger", () => {
  const buyYes = { name:"buy", amount:4, shares:10, side:"yes" };
  const buyNo = { name:"buy", amount:6, shares:10, side:"no" };
  const buyMore = { name:"buy", amount:6, shares:10, side:"yes" };
  const sale = { name:"sell", amount:4.75, shares:5, side:"yes" };
  const position = { yes:150000000n, no:100000000n, spent:16 };
  const rows = [sale,buyMore,buyNo,buyYes];
  assert.equal(estimateBasis(position,rows),13.5);
  assert.equal(estimateBasis({...position,spent:17},rows),null);
  assert.equal(estimateBasis({...position,yes:1n},rows),null);
  assert.equal(estimateBasis(position,rows.slice(1)),null);
  assert.equal(estimateBasis(position,[]),null);
  for (const name of ["liq_add","liq_rem"]) {
    assert.equal(estimateBasis(position,[{ name }, ...rows]),null);
  }
});

test("a full exit clears that lot before a later buy", () => {
  const rows = [
    {name:"buy",amount:1.25,shares:4,side:"no"},
    {name:"sell",amount:1.5,shares:2,side:"no"},
    {name:"buy",amount:1,shares:2,side:"no"},
  ];
  assert.equal(estimateBasis({ yes:0n,no:40000000n,spent:2.25 },rows),1.25);
});

test("wallet activity uses the event order to break same-second ties", () => {
  const rows = [{ts:1,name:"claim",amount:3},{ts:1,name:"buy",amount:2}];
  assert.deepEqual(indexedFlow(rows).map(p=>p.cum),[-2,1]);
});
