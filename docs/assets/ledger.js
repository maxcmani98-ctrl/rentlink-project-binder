// All amounts are integer USD cents. Billing dates use the property's demo time zone.
export const trades = ["Plumbing", "Electrical", "General"];
const owner = {role: "owner", id: "owner", name: "Property owner"};
const dateFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit"
});
export function billingDay(now = new Date()) {
  const parts = Object.fromEntries(dateFormat.formatToParts(now).map(p => [p.type, p.value]));
  return [parts.year, parts.month, parts.day].join("-");
}
function shiftDate(day, days, months = 0) {
  const d = new Date(day + "T12:00:00Z");
  d.setUTCMonth(d.getUTCMonth() + months);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
function firstDue(day) {
  return day.slice(0, 8) + String(Math.min(28, Number(day.slice(8)))).padStart(2, "0");
}
function ensure(ok, message) { if (!ok) throw new Error(message); }
function textField(value, limit, label) {
  ensure(typeof value === "string" && value.trim() && value.trim().length <= limit, "Enter a valid " + label + ".");
  return value.trim();
}
function numberField(value, min, max, label) {
  ensure(Number.isSafeInteger(value) && value >= min && value <= max, "Enter a valid " + label + ".");
  return value;
}
const id = () => crypto.randomUUID();
const lookup = (list, key) => list.find(item => item.id === key);
const byName = (a, b) => a.name.localeCompare(b.name);
const latest = (a, b) => b.localeCompare(a);

export function seed(day) {
  const db = {properties: [], leases: [], teams: [], invoices: [], payments: [], notices: [], orders: [], lastCheck: null};
  for (const [id, name, area] of [["maple","Maple Court","North"],["cedar","Cedar House","West"],["willow","Willow Place","North"]]) {
    db.properties.push({id, name, area});
  }
  for (const [id, name, area, trade] of [
    ["north-water","Northline Plumbing","North","Plumbing"], ["north-electric","Northline Electric","North","Electrical"],
    ["north-care","North Property Care","North","General"], ["west-water","Westside Plumbing","West","Plumbing"],
    ["west-electric","Westside Electric","West","Electrical"], ["west-care","West Property Care","West","General"]
  ]) db.teams.push({id, name, area, trade});
  for (const [id, property_id, unit, renter, rent, paid] of [
    ["hazel","maple","1A","Hazel Morgan",120000,false], ["eli","maple","2B","Eli Brooks",135000,true],
    ["amara","cedar","3A","Amara Lane",145000,true], ["noah","cedar","2C","Noah Park",110000,false],
    ["june","willow","1B","June Ellis",125000,true]
  ]) {
    const due = firstDue(id === "hazel" ? shiftDate(day, -7) : day);
    const invoice = id + "@" + due;
    db.leases.push({id, property_id, unit, renter, rent, first_due: due, grace: 3, fee: 3500});
    db.invoices.push({id: invoice, lease_id: id, due, rent, assessed: 0});
    if (paid) db.payments.push({
      id: "opening-" + id, invoice_id: invoice, amount: rent, method: "Opening receipt",
      recorded: due + "T12:00:00Z", late: false, balance_after: 0
    });
  }
  const timestamp = day + "T12:00:00Z";
  for (const [id, lease_id, title, details, trade, status, team_id] of [
    ["work-fan","amara","Bathroom fan rattles","The bathroom exhaust fan rattles when switched on.","Electrical","Assigned","west-electric"],
    ["work-door","june","Entry door sticks","The front door catches along the bottom edge.","General","Submitted",null]
  ]) db.orders.push({id, lease_id, title, details, trade, status, team_id, created: timestamp, updated: timestamp});
  return db;
}

function paymentTotals(db) {
  const totals = new Map();
  for (const p of db.payments) totals.set(p.invoice_id, (totals.get(p.invoice_id) || 0) + p.amount);
  return totals;
}
const balance = (invoice, totals) => invoice.rent + invoice.assessed - (totals.get(invoice.id) || 0);

export function daily(db, day) {
  const result = {charges: 0, fees: 0, reminders: 0};
  const periods = new Set(db.invoices.map(i => i.id));
  const notices = new Set(db.notices.map(n => n.id));
  const totals = paymentTotals(db);
  for (const lease of db.leases) {
    for (let due = lease.first_due; due.slice(0,7) <= day.slice(0,7); due = shiftDate(due, 0, 1)) {
      const invoiceId = lease.id + "@" + due;
      if (periods.has(invoiceId)) continue;
      db.invoices.push({id: invoiceId, lease_id: lease.id, due, rent: lease.rent, assessed: 0});
      periods.add(invoiceId);
      result.charges++;
    }
  }
  const leases = new Map(db.leases.map(l => [l.id, l]));
  for (const invoice of db.invoices) {
    const lease = leases.get(invoice.lease_id);
    if (day <= shiftDate(invoice.due, lease.grace) || balance(invoice, totals) <= 0) continue;
    if (!invoice.assessed && lease.fee > 0 && invoice.rent > (totals.get(invoice.id) || 0)) {
      invoice.assessed = lease.fee;
      result.fees++;
    }
    const noticeId = invoice.id + "/" + day;
    if (!notices.has(noticeId)) {
      db.notices.push({id: noticeId, invoice_id: invoice.id, day, balance: balance(invoice, totals)});
      notices.add(noticeId);
      result.reminders++;
    }
  }
  db.lastCheck = day;
  return result;
}

export function actors(db) {
  const renters = db.leases.map(l => ({role: "renter", id: l.id, name: l.renter})).sort(byName);
  const staff = db.teams.map(t => ({role: "staff", id: t.id, name: t.name})).sort(byName);
  return [owner, ...renters, ...staff];
}

export function view(db, actor, day) {
  const isOwner = actor.role === "owner";
  const isRenter = actor.role === "renter";
  const visibleLease = leaseId => isOwner || (isRenter && actor.id === leaseId);
  const leases = new Map(db.leases.map(l => [l.id, l]));
  const properties = new Map(db.properties.map(p => [p.id, p]));
  const totals = paymentTotals(db);
  const invoices = db.invoices.filter(i => visibleLease(i.lease_id)).map(i => {
    const lease = leases.get(i.lease_id);
    return {...i, renter: lease.renter, unit: lease.unit, grace: lease.grace, property_id: lease.property_id,
      property: properties.get(lease.property_id).name, balance: balance(i, totals)};
  });
  const visibleInvoices = new Map(invoices.map(i => [i.id, i]));
  function ledgerRows(records) {
    return records.filter(r => visibleInvoices.has(r.invoice_id)).map(r => {
      const {property, unit, renter, due} = visibleInvoices.get(r.invoice_id);
      return {...r, property, unit, renter, due};
    }).reverse();
  }
  const orders = db.orders.filter(o => visibleLease(o.lease_id) || (actor.role === "staff" && o.team_id === actor.id)).map(o => {
    const lease = leases.get(o.lease_id);
    const property = properties.get(lease.property_id);
    const suggestion = db.teams.find(t => t.area.toLowerCase() === property.area.toLowerCase() && t.trade === o.trade);
    return {...o, renter: lease.renter, unit: lease.unit, property: property.name, area: property.area,
      team: lookup(db.teams, o.team_id)?.name, suggested: suggestion?.name, suggested_id: suggestion?.id};
  }).reverse().sort((a,b) => latest(a.updated, b.updated));
  return {
    day, actor, actors: actors(db), check: {value: db.lastCheck}, invoices, orders,
    payments: ledgerRows(db.payments).sort((a,b) => latest(a.recorded, b.recorded)),
    notices: ledgerRows(db.notices).sort((a,b) => latest(a.day, b.day)),
    properties: isOwner ? [...db.properties].sort(byName) : [],
    teams: isOwner ? [...db.teams].sort(byName) : [],
    leases: isOwner ? db.leases.map(l => ({...l, property: properties.get(l.property_id).name})).sort((a,b) => a.renter.localeCompare(b.renter)) : []
  };
}

export function mutate(db, actor, b, now, day) {
  const allow = ok => ensure(ok, "This action belongs to another workspace.");
  const asOwner = () => allow(actor.role === "owner");
  const time = now.toISOString();
  switch (b.action) {
    case "run":
      asOwner();
      return daily(db, day);
    case "pay": {
      const invoice = lookup(db.invoices, b.invoice);
      allow(invoice && (actor.role === "owner" || (actor.role === "renter" && invoice.lease_id === actor.id)));
      const receiptId = "rc-" + textField(b.key, 100, "payment reference");
      const amount = numberField(b.amount, 1, 100000000, "payment amount");
      const method = actor.role === "renter" ? "Demo payment" : b.method;
      ensure(["Demo payment","Cash received","Check received","Bank transfer received"].includes(method), "Choose a payment method.");
      const previous = lookup(db.payments, receiptId);
      if (previous) {
        ensure(previous.invoice_id === invoice.id && previous.amount === amount && previous.method === method, "This receipt reference is already in use.");
        return previous;
      }
      const open = balance(invoice, paymentTotals(db));
      ensure(amount <= open, "Payment exceeds the current balance. Reopen the installment to see the amount due.");
      const receipt = {id: receiptId, invoice_id: invoice.id, amount, method, recorded: time, late: day > invoice.due, balance_after: open - amount};
      db.payments.push(receipt);
      return receipt;
    }
    case "request": {
      allow(actor.role === "renter");
      ensure(trades.includes(b.trade), "Choose a service category.");
      const order = {id: id(), lease_id: actor.id, title: textField(b.title, 100, "request title"), details: textField(b.details, 1600, "description"),
        trade: b.trade, status: "Submitted", team_id: null, created: time, updated: time};
      db.orders.push(order);
      return {id: order.id};
    }
    case "assign": {
      asOwner();
      const order = lookup(db.orders, b.order);
      ensure(lookup(db.teams, b.team), "Choose an available team.");
      ensure(order && ["Submitted", "Assigned"].includes(order.status), "This request has changed. Reopen the request and try again.");
      Object.assign(order, {team_id: b.team, updated: time, status: "Assigned"});
      return {};
    }
    case "progress": {
      allow(actor.role === "staff");
      const order = lookup(db.orders, b.order);
      const next = {Assigned: "In progress", "In progress": "Completed"};
      ensure(order && order.team_id === actor.id && next[order.status] && b.to === next[order.status], "This job is unavailable or its status changed.");
      Object.assign(order, {status: b.to, updated: time});
      return {};
    }
    case "property": {
      asOwner();
      const name = textField(b.name, 70, "property name"), area = textField(b.area, 50, "service area");
      ensure(!db.properties.some(p => p.name.toLowerCase() === name.toLowerCase()), "That property name already exists.");
      const record = {id: id(), name, area};
      db.properties.push(record);
      return {id: record.id};
    }
    case "team": {
      asOwner();
      const name = textField(b.name, 70, "team name"), area = textField(b.area, 50, "service area");
      ensure(trades.includes(b.trade), "Choose a trade.");
      ensure(!db.teams.some(t => t.area.toLowerCase() === area.toLowerCase() && t.trade === b.trade), "A team already covers this area and trade.");
      const record = {id: id(), name, area, trade: b.trade};
      db.teams.push(record);
      return {id: record.id};
    }
    case "lease": {
      asOwner();
      ensure(lookup(db.properties, b.property), "Choose a property.");
      const unit = textField(b.unit, 30, "unit").toUpperCase();
      ensure(!db.leases.some(l => l.property_id === b.property && l.unit === unit), "That unit already has a lease.");
      const due = textField(b.due, 10, "first due date"), dt = new Date(due + "T12:00:00Z");
      ensure(/^\d{4}-\d{2}-(0[1-9]|1\d|2[0-8])$/.test(due) && Number.isFinite(dt.getTime()) &&
        dt.toISOString().startsWith(due) && Math.abs(Number(due.slice(0,4)) - Number(day.slice(0,4))) <= 2,
        "Use a first due date from the 1st through the 28th, within two calendar years.");
      const record = {id: id(), property_id: b.property, unit, first_due: due, renter: textField(b.renter, 80, "renter name"),
        rent: numberField(b.rent, 1, 100000000, "monthly rent"), fee: numberField(b.fee, 0, 10000000, "late fee"),
        grace: numberField(b.grace, 0, 60, "grace period")};
      db.leases.push(record);
      daily(db, day);
      return {id: record.id};
    }
    default: throw new Error("Unknown demo action.");
  }
}
