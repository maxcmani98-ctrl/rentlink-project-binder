import {stmt,one,rows,balanceSQL,requireValue,integer,InputError,postPayment,dayInZone} from "./ledger.mjs";

export function processor(env,demo){
  const key=env.STRIPE_SECRET_KEY||"";
  if(key.startsWith("sk_test_"))return "test";
  if(!demo && key.startsWith("sk_live_"))return "live";
  return "";
}
async function stripe(env,path,options={}){
  const response=await fetch("https://api.stripe.com/v1/"+path,{
    method:options.form?"POST":"GET",
    headers:{Authorization:"Bearer "+env.STRIPE_SECRET_KEY,...(options.id?{"Idempotency-Key":options.id}:{})},
    ...(options.form?{body:options.form}:{})
  });
  if(!response.ok)throw new InputError("The payment provider could not confirm checkout. Retry the existing checkout.",503);
  return response.json();
}
async function sessionFor(db,env,attempt,origin){
  if(attempt.session)return stripe(env,"checkout/sessions/"+encodeURIComponent(attempt.session)+"?expand[]=payment_intent.latest_charge");
  // Never create another provider session after its idempotency retention window.
  requireValue(Date.now()-Date.parse(attempt.created)<23*3600000,"This pending checkout needs owner review with the payment provider.",409);
  const form=new URLSearchParams({
    mode:"payment","payment_method_types[0]":"card","line_items[0][price_data][currency]":"usd",
    "line_items[0][price_data][unit_amount]":String(attempt.amount),"line_items[0][quantity]":"1",
    "line_items[0][price_data][product_data][name]":"Rent payment",
    "metadata[attempt]":attempt.id,"client_reference_id":attempt.id,
    success_url:origin+"/?checkout=return",cancel_url:origin+"/?checkout=return"
  });
  const session=await stripe(env,"checkout/sessions",{form,id:attempt.id});
  await stmt(db,"UPDATE checkouts SET session=? WHERE id=?",session.id,attempt.id).run();
  return session;
}
export async function checkAttempt(db,env,attempt,origin){
  const session=await sessionFor(db,env,attempt,origin);
  if(session.status==="expired"){
    await stmt(db,"UPDATE checkouts SET state='expired' WHERE id=? AND state='pending'",attempt.id).run();
    return {state:"expired"};
  }
  if(session.payment_status==="paid"){
    requireValue(session.client_reference_id===attempt.id && session.metadata?.attempt===attempt.id &&
      session.amount_total===attempt.amount && session.currency==="usd" && session.mode==="payment" &&
      session.livemode===env.STRIPE_SECRET_KEY.startsWith("sk_live_"),"The checkout does not match this invoice.",409);
    const paidAt=session.payment_intent?.latest_charge?.created;
    const now=paidAt?new Date(paidAt*1000):new Date();
    const receipt=await postPayment(db,{id:"stripe-"+attempt.id,invoice:attempt.invoice_id,amount:attempt.amount,
      method:session.livemode?"Stripe card":"Stripe test card",time:now.toISOString(),day:dayInZone(now),checkout:attempt.id});
    await stmt(db,"UPDATE checkouts SET state='paid' WHERE id=?",attempt.id).run();
    return {state:"paid",receipt};
  }
  return {state:"pending",url:session.url||null};
}
export async function checkout(db,env,actor,b,origin){
  requireValue(actor.role==="renter","Only a renter can open checkout.",403);
  const invoice=await one(db,"SELECT id FROM invoices WHERE id=? AND lease_id=?",String(b.invoice),actor.id);
  requireValue(invoice,"Choose an invoice from your account.",403);
  let attempt=await one(db,"SELECT * FROM checkouts WHERE invoice_id=? AND state='pending'",invoice.id);
  if(!attempt){
    requireValue(b.action==="checkout","There is no pending checkout.",409);
    integer(b.amount,1,100000000,"amount");
    const id=crypto.randomUUID();
    await stmt(db,`INSERT INTO checkouts(id,invoice_id,amount,session,state,created) SELECT ?,i.id,?,NULL,'pending',?
      FROM invoices i WHERE i.id=? AND ${balanceSQL}>=? AND NOT EXISTS
      (SELECT 1 FROM checkouts c WHERE c.invoice_id=i.id AND c.state='pending')`,id,b.amount,new Date().toISOString(),invoice.id,b.amount).run();
    attempt=await one(db,"SELECT * FROM checkouts WHERE invoice_id=? AND state='pending'",invoice.id);
    requireValue(attempt,"The amount exceeds the open balance.",409);
  }
  return checkAttempt(db,env,attempt,origin);
}
export async function reconcile(db,env,origin){
  const pending=await rows(db,"SELECT * FROM checkouts WHERE state='pending' ORDER BY created");
  let reviewed=0,errors=0;
  for(const attempt of pending){
    try{await checkAttempt(db,env,attempt,origin);reviewed++;}catch{errors++;}
  }
  return {reviewed,errors};
}
