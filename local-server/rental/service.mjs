import {InputError,requireValue,one,stmt,rows,dayInZone,seed,daily,view,mutate} from "./ledger.mjs";
import {checkout,processor,reconcile} from "./checkout.mjs";

export async function initialize(db,day,demo){
  const mode=demo?"demo":"accounts";
  await stmt(db,"INSERT OR IGNORE INTO settings VALUES('mode',?)",mode).run();
  const configured=await one(db,"SELECT value FROM settings WHERE id='mode'");
  requireValue(configured.value===mode,"Use a separate database when changing workspace mode.",409);
  if(demo)await seed(db,day);
  else await stmt(db,"INSERT OR IGNORE INTO settings VALUES('initialized',?)",day).run();
}
export async function runClock(db,env,origin){
  const demo=env.RENTFOLIO_MODE!=="accounts",day=dayInZone();
  await initialize(db,day,demo);
  const processing=processor(env,demo)?await reconcile(db,env,origin):{reviewed:0,errors:0};
  return {...await daily(db,day),...processing};
}
async function actors(db){
  const [leases,teams]=await Promise.all([rows(db,"SELECT id,renter FROM leases ORDER BY renter"),rows(db,"SELECT id,name FROM teams ORDER BY name")]);
  return [{role:"owner",id:"owner",name:"Property owner"},...leases.map(l=>({role:"renter",id:l.id,name:l.renter})),...teams.map(t=>({role:"staff",id:t.id,name:t.name}))];
}
async function account(db,entry){
  requireValue(entry,"This identity has no workspace assignment.",403);
  if(entry.role==="owner")return {role:"owner",id:"owner",name:"Property owner"};
  const renter=entry.role==="renter";requireValue(renter||entry.role==="staff","Invalid workspace assignment.",403);
  const row=await one(db,renter?"SELECT id,renter AS name FROM leases WHERE id=?":"SELECT id,name FROM teams WHERE id=?",String(entry.id));
  requireValue(row,"The assigned lease or team is unavailable.",403);return {...row,role:entry.role};
}
const json=(value,status=200)=>Response.json(value,{status,headers:{"Cache-Control":"no-store"}});
export async function api(req,env,identity){
  try{
    const db=env.DB,url=new URL(req.url),origin=env.RENTFOLIO_ORIGIN||url.origin;
    const demo=env.RENTFOLIO_MODE!=="accounts",day=dayInZone();
    requireValue(req.method==="GET"||req.method==="POST","Method unavailable.",405);
    if(req.method==="POST"){
      requireValue(req.headers.get("content-type")?.split(";")[0]==="application/json","JSON is required.",415);
      const requestOrigin=req.headers.get("origin");
      requireValue(!requestOrigin||requestOrigin===url.origin||requestOrigin===origin,"Open this action from Rentfolio.",403);
    }
    if(url.pathname==="/api/daily"){
      requireValue(req.method==="POST"&&identity.service,"A private scheduler credential is required.",403);
      return json(await runClock(db,env,origin));
    }
    requireValue(identity.viewer,"Sign in to this private workspace.",401);
    let entry=null;
    if(!demo)entry=JSON.parse(env.RENTFOLIO_ACCOUNTS||"{}")[identity.viewer.toLowerCase()];
    if(!demo)requireValue(entry,"No role is assigned to this account.",403);
    await initialize(db,day,demo);
    const check=await one(db,"SELECT value FROM settings WHERE id='last_check'");
    if(check?.value!==day)await runClock(db,env,origin);
    const list=demo?await actors(db):[];
    const actor=demo?(list.find(a=>a.role===(req.headers.get("x-view-role")||"owner")&&a.id===(req.headers.get("x-view-id")||"owner"))):await account(db,entry);
    requireValue(actor,"Select a valid workspace.",403);
    const payMode=processor(env,demo);
    if(url.pathname==="/api/state"&&req.method==="GET")return json({...await view(db,actor,day,payMode),demo,actors:list});
    requireValue(url.pathname==="/api/action"&&req.method==="POST","Page unavailable.",404);
    const b=await req.json();requireValue(b&&typeof b==="object","Enter an action.");
    if(["checkout","check"].includes(b.action)){
      requireValue(payMode,"Card checkout has not been configured.",409);
      return json(await checkout(db,env,actor,b,origin));
    }
    if(b.action==="pay"&&!demo)requireValue(actor.role==="owner"&&["Cash received","Check received","Bank transfer received"].includes(b.method),"Record a received payment in the owner workspace.",403);
    if(b.action==="run"){requireValue(actor.role==="owner","Owner access required.",403);return json(await runClock(db,env,origin));}
    return json(await mutate(db,actor,b,new Date().toISOString(),day));
  }catch(e){
    if(e instanceof InputError)return json({error:e.message},e.status);
    if(e instanceof SyntaxError)return json({error:"Invalid request or account configuration."},400);
    if(/UNIQUE constraint/.test(String(e)))return json({error:"That record already exists. Check the name, unit, or service area."},409);
    console.error("Rentfolio request failed",e instanceof Error?e.message:"unknown");
    return json({error:"The workspace could not complete the request. Please retry."},500);
  }
}
