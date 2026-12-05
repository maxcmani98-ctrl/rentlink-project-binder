export const TRADES = ["Plumbing", "Electrical", "General"];
export const TEAM_SEEDS = [
  ["north-water","Northline Plumbing","North","Plumbing"],
  ["north-electric","Northline Electric","North","Electrical"],
  ["north-care","North Property Care","North","General"],
  ["west-water","Westside Plumbing","West","Plumbing"],
  ["west-electric","Westside Electric","West","Electrical"],
  ["west-care","West Property Care","West","General"]
];
export class InputError extends Error { constructor(message,status=400){super(message);this.status=status;} }
export function requireValue(value,message,status=400){if(!value)throw new InputError(message,status);}
export function clean(value,max,label){
  requireValue(typeof value==="string" && value.trim().length>0 && value.trim().length<=max,"Enter a valid "+label+".");
  return value.trim();
}
export function integer(value,min,max,label){
  requireValue(Number.isSafeInteger(value)&&value>=min&&value<=max,"Enter a valid "+label+".");return value;
}
export function dayInZone(now=new Date()){
  return new Intl.DateTimeFormat("en-CA",{timeZone:"America/New_York",year:"numeric",month:"2-digit",day:"2-digit"}).format(now);
}
export function dateShift(day,offset){
  const dt=new Date(day+"T12:00:00Z"); dt.setUTCDate(dt.getUTCDate()+offset);return dt.toISOString().slice(0,10);
}
const capDay=d=>d.slice(0,8)+String(Math.min(28,Number(d.slice(8)))).padStart(2,"0");
export const stmt=(db,sql,...values)=>db.prepare(sql).bind(...values);
export const rows=async(db,sql,...values)=>(await stmt(db,sql,...values).all()).results;
export const one=(db,sql,...values)=>stmt(db,sql,...values).first();

export async function seed(db,day){
  if(await one(db,"SELECT id FROM settings WHERE id='initialized'"))return;
  const starts=[capDay(dateShift(day,-7)),capDay(day),capDay(day),capDay(day),capDay(day)];
  const people=[["hazel","maple","1A","Hazel Morgan",120000],["eli","maple","2B","Eli Brooks",135000],
    ["amara","cedar","3A","Amara Lane",145000],["noah","cedar","2C","Noah Park",110000],
    ["june","willow","1B","June Ellis",125000]];
  const tasks=[];
  for(const p of [["maple","Maple Court","North"],["cedar","Cedar House","West"],["willow","Willow Place","North"]])
    tasks.push(stmt(db,"INSERT OR IGNORE INTO properties VALUES(?,?,?)",...p));
  for(const t of TEAM_SEEDS)tasks.push(stmt(db,"INSERT OR IGNORE INTO teams VALUES(?,?,?,?)",...t));
  for(const [i,p] of people.entries()){
    const due=starts[i],inv=p[0]+"@"+due;
    tasks.push(stmt(db,"INSERT OR IGNORE INTO leases VALUES(?,?,?,?,?,?,?,?)",...p,due,3,3500));
    tasks.push(stmt(db,"INSERT OR IGNORE INTO invoices VALUES(?,?,?,?,0)",inv,p[0],due,p[4]));
    if(i>0 && i!==3)tasks.push(stmt(db,"INSERT OR IGNORE INTO payments VALUES(?,?,?,?,?,?,?)","opening-"+p[0],inv,p[4],"Opening receipt",due+"T12:00:00Z",0,0));
  }
  for(const t of [["work-fan","amara","Bathroom fan rattles","The bathroom exhaust fan rattles when switched on.","Electrical","Assigned","west-electric"],["work-door","june","Entry door sticks","The front door catches along the bottom edge.","General","Submitted",null]])
    tasks.push(stmt(db,"INSERT OR IGNORE INTO orders VALUES(?,?,?,?,?,?,?,?,?)",...t,day+"T12:00:00Z",day+"T12:00:00Z"));
  tasks.push(stmt(db,"INSERT OR IGNORE INTO settings VALUES('initialized',?)",day));
  await db.batch(tasks);
}
export const balanceSQL="i.rent+i.assessed-COALESCE((SELECT SUM(x.amount) FROM payments x WHERE x.invoice_id=i.id),0)";
export async function daily(db,day){
  await seed(db,day);
  // Generate every installment from the first due date through the current billing month.
  const recurring=`WITH RECURSIVE schedule(lease_id,due,rent) AS (
    SELECT id,first_due,rent FROM leases WHERE substr(first_due,1,7)<=substr(?,1,7)
    UNION ALL SELECT lease_id,date(due,'+1 month'),rent FROM schedule WHERE substr(due,1,7)<substr(?,1,7))
    INSERT OR IGNORE INTO invoices(id,lease_id,due,rent,assessed) SELECT lease_id||'@'||due, lease_id,due,rent,0 FROM schedule`;
  const overdue="date(i.due,'+'||l.grace||' days')<?";
  const results=await db.batch([
    stmt(db,recurring,day,day),
    stmt(db,`UPDATE invoices AS i SET assessed=(SELECT l.fee FROM leases l WHERE l.id=i.lease_id)
       WHERE assessed=0 AND rent>COALESCE((SELECT sum(p.amount) FROM payments p WHERE p.invoice_id=i.id),0)
       AND EXISTS(SELECT 1 FROM leases l WHERE l.id=i.lease_id AND l.fee>0 AND ${overdue})`,day),
    stmt(db,`INSERT OR IGNORE INTO notices(id,invoice_id,day,balance) SELECT i.id||'/'||?,i.id,?,${balanceSQL}
       FROM invoices i JOIN leases l ON l.id=i.lease_id WHERE ${overdue} AND ${balanceSQL}>0`,day,day,day),
    stmt(db,"INSERT INTO settings VALUES('last_check',?) ON CONFLICT(id) DO UPDATE SET value=excluded.value",day)
  ]);
  return {charges:results[0].meta.changes,fees:results[1].meta.changes,reminders:results[2].meta.changes};
}
export async function postPayment(db,{id,invoice,amount,method,time,day,checkout=null}){
  integer(amount,1,100000000,"payment amount");
  // Capture the balance and receipt together. Re-evaluating at insert time serializes competing writes.
  await stmt(db,`INSERT OR IGNORE INTO payments(id,invoice_id,amount,method,recorded,late,balance_after)
    SELECT ?,i.id,?,?,?,i.due<?,(${balanceSQL})-? FROM invoices i WHERE i.id=? AND ${balanceSQL}>=?
    AND NOT EXISTS(SELECT 1 FROM checkouts c WHERE c.invoice_id=i.id AND c.state='pending' AND c.id!=?)`,
    id,amount,method,time,day,amount,invoice,amount,checkout||"").run();
  const receipt=await one(db,"SELECT * FROM payments WHERE id=?",id);
  requireValue(receipt&&receipt.invoice_id===invoice&&receipt.amount===amount&&receipt.method===method,
    "The balance changed or checkout is in progress. Refresh the ledger and try again.",409);
  return receipt;
}
const invoiceQuery=`SELECT i.*,l.renter,l.unit,l.grace,l.property_id,p.name AS property,
  ${balanceSQL} AS balance FROM invoices i JOIN leases l ON l.id=i.lease_id JOIN properties p ON p.id=l.property_id`;
export async function view(db,actor,day,stripe){
  const own=actor.role==="owner", renter=actor.role==="renter";
  const scoped=renter?" WHERE l.id=?":"",args=renter?[actor.id]:[];
  const results=await Promise.all([
    own||renter?rows(db,invoiceQuery+scoped+" ORDER BY i.due DESC,l.renter",...args):[],
    own||renter?rows(db,`SELECT x.*,l.renter,l.unit,p.name AS property,i.due FROM payments x JOIN invoices i ON i.id=x.invoice_id
      JOIN leases l ON l.id=i.lease_id JOIN properties p ON p.id=l.property_id`+scoped+" ORDER BY recorded DESC,x.rowid DESC",...args):[],
    own||renter?rows(db,`SELECT n.*,l.renter,l.unit,p.name AS property,i.due FROM notices n JOIN invoices i ON i.id=n.invoice_id
      JOIN leases l ON l.id=i.lease_id JOIN properties p ON p.id=l.property_id`+scoped+" ORDER BY n.day DESC,n.id",...args):[],
    rows(db,`SELECT o.*,p.name AS property,p.area,l.unit,l.renter,t.name AS team,s.id AS suggested_id,s.name AS suggested
      FROM orders o JOIN leases l ON l.id=o.lease_id JOIN properties p ON p.id=l.property_id
      LEFT JOIN teams t ON t.id=o.team_id LEFT JOIN teams s ON s.area=p.area AND s.trade=o.trade`+
      (own?"":renter?" WHERE l.id=?":" WHERE o.team_id=?")+" ORDER BY o.updated DESC,o.rowid DESC",...(own?[]:[actor.id])),
    own?rows(db,"SELECT * FROM properties ORDER BY name"):[],
    own?rows(db,"SELECT l.*,p.name AS property FROM leases l JOIN properties p ON p.id=l.property_id ORDER BY renter"):[],
    own?rows(db,"SELECT * FROM teams ORDER BY area,trade"):[],
    one(db,"SELECT value FROM settings WHERE id='last_check'"),
    own||renter?rows(db,"SELECT c.id,c.invoice_id FROM checkouts c JOIN invoices i ON c.invoice_id=i.id JOIN leases l ON i.lease_id=l.id"+(renter?" WHERE l.id=? AND":" WHERE")+" c.state='pending'",...args):[]
  ]);
  return Object.fromEntries([["day",day],["actor",actor],["stripe",stripe],...["invoices","payments","notices","orders","properties","leases","teams","check","pending"].map((k,i)=>[k,results[i]])]);
}
export async function mutate(db,actor,b,time,day){
  const owner=actor.role==="owner",renter=actor.role==="renter";
  const allow=(ok)=>requireValue(ok,"This action belongs to another workspace.",403);
  const restrictInvoice=async()=>{allow(owner||renter);const i=await one(db,"SELECT * FROM invoices WHERE id=?",String(b.invoice));allow(i&&(owner||i.lease_id===actor.id));return i;};
  switch(b.action){
    case "run":allow(owner);return daily(db,day);
    case "pay":{
      await restrictInvoice();
      const method=owner?b.method:"Demo payment";
      requireValue(["Demo payment","Cash received","Check received","Bank transfer received"].includes(method),"Choose a payment method.");
      const key=clean(b.key,100,"payment reference");
      return postPayment(db,{id:"rc-"+key,invoice:b.invoice,amount:b.amount,method,time,day});
    }
    case "request":{
      allow(renter);requireValue(TRADES.includes(b.trade),"Choose a service category.");
      const id=crypto.randomUUID();await stmt(db,"INSERT INTO orders VALUES(?,?,?,?,?,'Submitted',NULL,?,?)",id,actor.id,clean(b.title,100,"request title"),clean(b.details,1600,"description"),b.trade,time,time).run();return {id};
    }
    case "assign":{
      allow(owner);const team=await one(db,"SELECT id FROM teams WHERE id=?",String(b.team));requireValue(team,"Choose an available team.");
      const result=await stmt(db,"UPDATE orders SET team_id=?,status='Assigned',updated=? WHERE id=? AND status IN ('Submitted','Assigned')",b.team,time,String(b.order)).run();
      requireValue(result.meta.changes,"This request has changed. Refresh and try again.",409);return {};
    }
    case "progress":{
      allow(actor.role==="staff");const from=b.to==="In progress"?"Assigned":b.to==="Completed"?"In progress":"";
      requireValue(from,"Choose a valid next status.");
      const result=await stmt(db,"UPDATE orders SET status=?,updated=? WHERE id=? AND team_id=? AND status=?",b.to,time,String(b.order),actor.id,from).run();
      requireValue(result.meta.changes,"This job is unavailable or its status changed.",409);return {};
    }
    case "lease":{
      allow(owner);const property=await one(db,"SELECT id FROM properties WHERE id=?",String(b.property));requireValue(property,"Select a property.");
      const due=clean(b.due,10,"first due date");
      requireValue(/^\d{4}-\d{2}-(0[1-9]|1\d|2[0-8])$/.test(due)&&!Number.isNaN(Date.parse(due))&&new Date(due+"T12:00:00Z").toISOString().startsWith(due)&&due.slice(0,4)>=String(Number(day.slice(0,4))-2)&&due.slice(0,4)<=String(Number(day.slice(0,4))+2),"Use a first due date from the 1st through the 28th, within two calendar years.");
      const id=crypto.randomUUID();await stmt(db,"INSERT INTO leases VALUES(?,?,?,?,?,?,?,?)",id,b.property,clean(b.unit,30,"unit").toUpperCase(),clean(b.renter,80,"renter name"),integer(b.rent,1,100000000,"monthly rent"),due,integer(b.grace,0,60,"grace period"),integer(b.fee,0,10000000,"late fee")).run();
      await daily(db,day);return {id};
    }
    case "property":{
      allow(owner);const id=crypto.randomUUID();await stmt(db,"INSERT INTO properties VALUES(?,?,?)",id,clean(b.name,70,"property name"),clean(b.area,50,"service area")).run();return {id};
    }
    case "team":{
      allow(owner);const id=crypto.randomUUID();requireValue(TRADES.includes(b.trade),"Choose a trade.");await stmt(db,"INSERT INTO teams VALUES(?,?,?,?)",id,clean(b.name,70,"team name"),clean(b.area,50,"service area"),b.trade).run();return {id};
    }
    default:throw new InputError("Unknown action.",404);
  }
}
