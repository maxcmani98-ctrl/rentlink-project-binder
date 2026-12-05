import test from "node:test";
import assert from "node:assert/strict";
import {tmpdir} from "node:os";
import {mkdtempSync,rmSync} from "node:fs";
import {join,resolve,dirname} from "node:path";
import {fileURLToPath} from "node:url";
import {openDatabase,makeServer} from "./server.mjs";
import {seed,daily,one,rows,dayInZone,postPayment,view,mutate} from "../rental/ledger.mjs";
import {api,initialize} from "../rental/service.mjs";
import {checkout,processor} from "../rental/checkout.mjs";
const base=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const owner={role:"owner",id:"owner"},hazel={role:"renter",id:"hazel"},north={role:"staff",id:"north-water"};
const day="2026-12-15",time=day+"T16:00:00Z",invoice="hazel@2026-12-08";
async function fixture(t){const db=openDatabase(":memory:",base);t.after(()=>db.close());await daily(db,day);return db;}
const pay=(db,amount,id,d=day)=>postPayment(db,{id,invoice,amount,day:d,time:d+"T16:00:00Z",method:"Demo payment"});
test("partial payment, immutable receipt, next-day notice, payoff and reminder stop",async t=>{
 const db=await fixture(t);
 assert.equal((await one(db,"SELECT assessed FROM invoices WHERE id=?",invoice)).assessed,3500);
 const p=await pay(db,40000,"partial");assert.equal(p.balance_after,83500);assert.equal(p.late,1);
 assert.deepEqual(await pay(db,40000,"partial"),p);
 assert.equal((await daily(db,day)).reminders,0);
 await daily(db,"2026-12-16");
 assert.deepEqual((await rows(db,"SELECT balance FROM notices WHERE invoice_id=? ORDER BY day",invoice)).map(r=>r.balance),[123500,83500]);
 await assert.rejects(pay(db,90000,"excess"),/balance changed/);
 await pay(db,83500,"final","2026-12-16");await daily(db,"2026-12-17");
 assert.equal((await rows(db,"SELECT id FROM notices WHERE invoice_id=?",invoice)).length,2);
 assert.equal((await view(db,hazel,day,false)).invoices.find(i=>i.id===invoice).balance,0);
});
test("grace cutoff, payment during grace, one fee and month rollover",async t=>{
 const db=await fixture(t), noah="noah@"+day;
 await daily(db,"2026-12-18");assert.equal((await one(db,"SELECT assessed FROM invoices WHERE id=?",noah)).assessed,0);
 await daily(db,"2026-12-19");assert.equal((await one(db,"SELECT assessed FROM invoices WHERE id=?",noah)).assessed,3500);
 await daily(db,"2027-01-01");await daily(db,"2027-01-01");
 assert.equal((await rows(db,"SELECT id FROM invoices WHERE due LIKE '2027-01%'")).length,5);
 assert.equal((await one(db,"SELECT assessed FROM invoices WHERE id=?","eli@"+day)).assessed,0);
});
test("two competing payments cannot exceed balance",async t=>{
 const db=await fixture(t);const res=await Promise.allSettled([pay(db,100000,"a"),pay(db,100000,"b")]);assert.equal(res.filter(r=>r.status==="fulfilled").length,1);
});
test("area and trade routing, assignment, staff visibility, transitions and renter readback",async t=>{
 const db=await fixture(t),other={role:"staff",id:"west-water"};
 const {id}=await mutate(db,hazel,{action:"request",title:"Kitchen sink is leaking",details:"Water under sink",trade:"Plumbing"},time,day);
 const find=async actor=>(await view(db,actor,day,false)).orders.find(o=>o.id===id);
 assert.equal((await find(owner)).suggested_id,north.id);assert.equal(await find(north),undefined);
 await mutate(db,owner,{action:"assign",order:id,team:north.id},time,day);
 assert.equal(await find(other),undefined);await assert.rejects(mutate(db,other,{action:"progress",order:id,to:"In progress"},time,day));
 await assert.rejects(mutate(db,north,{action:"progress",order:id,to:"Completed"},time,day));
 for(const to of ["In progress","Completed"])await mutate(db,north,{action:"progress",order:id,to},time,day);
 assert.equal((await find(hazel)).status,"Completed");assert.deepEqual((await view(db,north,day,false)).invoices,[]);
});
test("portfolio creation, a missing coverage match, and duplicate unit guard",async t=>{
 const db=await fixture(t);const property=(await mutate(db,owner,{action:"property",name:"Elm",area:"East"},time,day)).id;
 const lease={action:"lease",property,unit:"A",renter:"River Hale",rent:100000,fee:0,grace:0,due:day};
 const {id}=await mutate(db,owner,lease,time,day);await assert.rejects(mutate(db,owner,lease,time,day));
 const actor={role:"renter",id};await mutate(db,actor,{action:"request",title:"Lamp",details:"Flickers",trade:"Electrical"},time,day);
 assert.equal((await view(db,actor,day,false)).orders[0].suggested,null);
 await mutate(db,owner,{action:"team",name:"Elm Electric",area:"East",trade:"Electrical"},time,day);
 assert.equal((await view(db,actor,day,false)).orders[0].suggested,"Elm Electric");
});
test("records persist after reopening SQLite",async()=>{
 const folder=mkdtempSync(join(tmpdir(),"rentfolio-")),path=join(folder,"test.sqlite");try{
 let db=openDatabase(path,base);await daily(db,day);await pay(db,40000,"restore");db.close();db=openDatabase(path,base);
 assert.equal((await one(db,"SELECT balance_after FROM payments WHERE id='restore'")).balance_after,83500);db.close();
 }finally{rmSync(folder,{recursive:true,force:true});}
});
test("HTTP entry point serves UI, API, scoped payment and updated receipt",async t=>{
 const db=openDatabase(":memory:",base);const env={DB:db,RENTFOLIO_ORIGIN:"http://127.0.0.1"};const server=makeServer(base,env);
 await new Promise(r=>server.listen(0,"127.0.0.1",r));const url="http://127.0.0.1:"+server.address().port;env.RENTFOLIO_ORIGIN=url;
 t.after(async()=>{await new Promise(r=>server.close(r));db.close();});
 assert.match(await (await fetch(url)).text(),/ui.js/);
 const headers={"x-view-role":"renter","x-view-id":"hazel","Content-Type":"application/json"};
 const state=async()=>(await fetch(url+"/api/state",{headers})).json();
 const s=await state(),i=s.invoices.find(i=>i.assessed===3500);assert.ok(s.invoices.every(i=>i.lease_id==="hazel"));
 const res=await fetch(url+"/api/action",{method:"POST",headers,body:JSON.stringify({action:"pay",key:"http-test",invoice:i.id,amount:40000})});
 assert.equal(res.status,200);assert.equal((await state()).payments[0].balance_after,83500);
});
test("fixed-account mode ignores presenter role and enforces assigned lease",async t=>{
 const db=openDatabase(":memory:",base);t.after(()=>db.close());const d=dayInZone();
 await initialize(db,d,false);assert.equal((await rows(db,"SELECT * FROM leases")).length,0);
 const p=await mutate(db,owner,{action:"property",name:"Home",area:"North"},time,d);
 const l=await mutate(db,owner,{action:"lease",property:p.id,unit:"2",renter:"A",rent:100000,fee:0,grace:2,due:d.slice(0,8)+"01"},time,d);
 const env={DB:db,RENTFOLIO_MODE:"accounts",RENTFOLIO_ACCOUNTS:JSON.stringify({a:{role:"renter",id:l.id}})};
 const who={viewer:"a"},req=new Request("https://example.test/api/state",{headers:{"x-view-role":"owner"}});
 const response=await api(req,env,who);assert.equal(response.status,200);const state=await response.json();assert.equal(state.actor.role,"renter");assert.equal(state.demo,false);
 const post=new Request("https://example.test/api/action",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action:"pay",amount:50,invoice:state.invoices[0].id,key:"bad"})});
 assert.equal((await api(post,env,who)).status,403);
 await assert.rejects(initialize(db,d,true),/separate database/);
});
test("provider double verifies paid amount and posts once on retry",async t=>{
 const db=await fixture(t);const env={STRIPE_SECRET_KEY:"sk_test_placeholder"};let token="",paid=false,mismatch=false;
 t.mock.method(globalThis,"fetch",async(_,opts)=>{
   if(opts.body)token=opts.body.get("client_reference_id");
   return Response.json({id:"cs_test_example",url:"https://checkout.stripe.com/test",status:paid?"complete":"open",payment_status:paid?"paid":"unpaid",client_reference_id:token,metadata:{attempt:token},currency:"usd",mode:"payment",livemode:false,amount_total:mismatch?1:40000});
 });
 const b={action:"checkout",invoice,amount:40000};assert.equal((await checkout(db,env,hazel,b,"https://example.test")).state,"pending");
 await assert.rejects(pay(db,100,"blocked"),/checkout/);paid=true;mismatch=true;
 await assert.rejects(checkout(db,env,hazel,{...b,action:"check"},"https://example.test"),/match/);mismatch=false;
 assert.equal((await checkout(db,env,hazel,{...b,action:"check"},"https://example.test")).receipt.balance_after,83500);
 assert.equal((await rows(db,"SELECT * FROM payments WHERE invoice_id=?",invoice)).length,1);
 assert.equal(processor({STRIPE_SECRET_KEY:"sk_live_placeholder"},true),"");
});
