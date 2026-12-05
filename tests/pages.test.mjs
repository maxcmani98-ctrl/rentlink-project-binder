import test from "node:test";
import assert from "node:assert/strict";
import {actors, billingDay, daily, mutate, seed, view} from "../docs/assets/ledger.js";

const day = "2026-12-04";
const now = new Date(day + "T17:00:00Z");
function fixture() {
  const db = seed(day);
  daily(db, day);
  const list = actors(db);
  const pick = id => list.find(a => a.id === id);
  return {db, owner: pick("owner"), hazel: pick("hazel"), north: pick("north-water"), west: pick("west-water")};
}

test("partial payments, immutable receipts, full payoff and dated reminders", () => {
  const {db, hazel} = fixture();
  const ledger = () => view(db, hazel, day);
  const bill = ledger().invoices.find(i => i.assessed === 3500);
  assert.equal(bill.balance, 123500);
  const payment = {action: "pay", key: "case1", invoice: bill.id, amount: 40000};
  const first = mutate(db, hazel, payment, now, day);
  assert.equal(first.balance_after, 83500);
  assert.equal(mutate(db, hazel, payment, now, day).id, first.id);
  assert.equal(ledger().payments.length, 1);
  assert.equal(ledger().notices[0].balance, 123500);
  assert.deepEqual(daily(db, day), {charges: 0, fees: 0, reminders: 0});
  const next = "2026-12-05";
  assert.equal(daily(db, next).reminders, 1);
  assert.equal(ledger().notices[0].balance, 83500);
  assert.throws(() => mutate(db, hazel, {...payment, key: "over", amount: 83501}, now, next));
  assert.equal(mutate(db, hazel, {...payment, key: "payoff", amount: 83500}, now, next).balance_after, 0);
  assert.equal(ledger().payments.find(p => p.id === first.id).balance_after, 83500);
  assert.equal(daily(db, "2026-12-06").reminders, 0);
});

test("repair suggestions, role filtering, valid transitions and renter visibility", () => {
  const {db, owner, hazel, north, west} = fixture();
  const order = mutate(db, hazel, {action: "request", title: "Sink leak", details: "Drips below the drain", trade: "Plumbing"}, now, day).id;
  assert.equal(view(db, owner, day).orders.find(o => o.id === order).suggested_id, north.id);
  assert.throws(() => mutate(db, hazel, {action: "assign", order, team: north.id}, now, day));
  mutate(db, owner, {action: "assign", order, team: north.id}, now, day);
  assert.equal(view(db, west, day).orders.some(o => o.id === order), false);
  assert.equal(view(db, north, day).invoices.length, 0);
  const progress = (actor, to) => mutate(db, actor, {action: "progress", order, to}, now, day);
  assert.throws(() => progress(west, "In progress"));
  assert.throws(() => progress(north, "Completed"));
  progress(north, "In progress");
  progress(north, "Completed");
  assert.equal(view(db, hazel, day).orders.find(o => o.id === order).status, "Completed");
});

test("new leases accrue monthly installments and observe grace days", () => {
  const {db, owner} = fixture();
  const save = b => mutate(db, owner, b, now, day).id;
  const property = save({action: "property", name: "Lakeside", area: "East"});
  const lease = save({action: "lease", renter: "Case Renter", unit: "1", rent: 10000, property, due: "2026-12-03", fee: 500, grace: 2});
  const oldest = db.invoices.find(i => i.lease_id === lease);
  assert.equal(oldest.assessed, 0);
  daily(db, "2026-12-05");
  assert.equal(oldest.assessed, 0);
  daily(db, "2026-12-06");
  assert.equal(oldest.assessed, 500);
  daily(db, "2027-02-01");
  assert.equal(db.invoices.filter(i => i.lease_id === lease).length, 3);
  assert.equal(oldest.assessed, 500);
  assert.equal(billingDay(new Date("2026-12-05T03:00:00Z")), "2026-12-04");
});
