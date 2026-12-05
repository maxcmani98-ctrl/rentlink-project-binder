const root=document.getElementById("root");
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const paths={overview:"M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",rent:"M4 3h16v18l-3-2-3 2-3-2-3 2-4-2z M8 8h8 M8 12h5",receipt:"M6 3h12v18l-3-2-3 2-3-2-3 2z M9 8h6 M9 12h6",maintenance:"M14 6a5 5 0 0 0-6 6l-5 5a2 2 0 0 0 3 3l5-5a5 5 0 0 0 7-6l-3 2-3-3 2-2z",property:"M3 21V8l9-5 9 5v13 M7 11h2 M15 11h2 M7 15h2 M15 15h2 M10 21v-3h4v3",inbox:"M4 5h16l2 11v4H2v-4z M3 15h5l2 3h4l2-3h5",clock:"M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0z M12 7v5l3 2",calendar:"M3 5h18v16H3z M7 3v5 M17 3v5 M3 10h18",plus:"M12 5v14 M5 12h14",menu:"M3 6h18 M3 12h18 M3 18h18",coins:"M4 9h16v11H4z M7 6h10 M10 3h4 M9 14h6",user:"M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0z M4 21a8 8 0 0 1 16 0",check:"m5 12 4 4 10-10",close:"M5 5l14 14 M19 5 5 19",search:"M15 15l6 6 M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0z"};
const icon=(k)=>'<svg viewBox="0 0 24 24" aria-hidden="true" class="ico" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[k]+'"/></svg>';
const usd=n=>(Number(n||0)/100).toLocaleString("en-US",{style:"currency",currency:"USD"});
const dshort=d=>new Date(String(d).includes("T")?d:String(d)+"T12:00:00Z").toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric",timeZone:"America/New_York"});
const initial=name=>name.split(" ").slice(0,2).map(x=>x[0]).join("");
const tradeOptions=["Plumbing","Electrical","General"];
const option=(v,t)=>'<option value="'+esc(v)+'">'+esc(t)+'</option>';
const options=(arr)=>arr.map(x=>option(x,x)).join("");
let data=null, page="overview", focusActor=null, query="", filter="All", flash="", gate=false, menu=false, timer=0;
try{focusActor=JSON.parse(sessionStorage.getItem("rentfolio-view"));}catch{}
const headers=()=>({"Content-Type":"application/json","x-view-role":focusActor?.role||"owner","x-view-id":focusActor?.id||"owner"});
async function call(url,body){
  const res=await fetch(url,{method:body?"POST":"GET",headers:headers(),...(body?{body:JSON.stringify(body)}:{})});
  const result=await res.json();if(!res.ok)throw Error(result.error||"Unable to load this workspace.");return result;
}
const owner=()=>data.actor.role==="owner",renter=()=>data.actor.role==="renter";
const navItems=()=>owner()?[["overview","Overview"],["rent","Rent ledger"],["receipt","Receipts"],["maintenance","Maintenance"],["inbox","Reminders"],["property","Portfolio"]]:renter()?[["overview","My overview"],["rent","My rent"],["receipt","My receipts"],["maintenance","Maintenance"],["inbox","My inbox"]]:[["overview","My overview"],["maintenance","Work orders"]];
const tag=(t)=>'<span class="tag '+({Paid:"green",Completed:"green",Overdue:"coral",Submitted:"gold",Assigned:"blue","In progress":"gold",Partial:"gold"}[t]||"plain")+'">'+esc(t)+'</span>';
function status(i){if(i.balance===0)return "Paid";if(data.day>i.due)return "Overdue";return i.balance<i.rent+i.assessed?"Partial":"Open";}
function badgeName(n){const hue=n.codePointAt(0)%4;return '<span class="person"><span class="avatar tint'+hue+'">'+esc(initial(n))+'</span><b>'+esc(n)+'</b></span>';}
const empty=s=>'<p class="empty">'+esc(s)+'</p>';
const button=(text,act,cls="secondary",id="")=>'<button class="'+cls+'" data-act="'+act+'" data-id="'+esc(id)+'">'+esc(text)+'</button>';
const fact=(label,val)=>'<div><small>'+esc(label)+'</small><strong>'+esc(val)+'</strong></div>';
const index=(arr,id)=>arr.find(a=>a.id===id);
const roleName=r=>({owner:"Owner",renter:"Renter",staff:"Repair staff"}[r]);
const displayAction=()=>{if(page==="maintenance"&&renter())return button("New request","request","primary");if(page==="property")return button("Add lease","lease","primary");if(owner()&&["overview","rent","receipt"].includes(page))return button("Record payment","pay","primary");if(renter()&&["overview","rent"].includes(page)&&(data.demo||data.stripe))return button(data.demo?"Pay demo rent":"Pay rent","pay","primary");if(owner()&&page==="inbox")return button("Run daily check","run","primary");return "";};
function sidebar(){
 const links=navItems().map(([id,n])=>'<button class="navlink '+(page===id?"sel":"")+'" data-nav="'+id+'" '+(page===id?'aria-current="page"':"")+'>'+icon(id)+esc(n)+'</button>').join("");
 return '<aside class="'+(menu?"shown":"")+'"><a class="brand" href="#overview"><img src="/favicon.svg" alt="">Rentfolio</a><div class="sidecaption">Workspace</div><nav>'+links+'</nav><div class="sidefoot"><div class="account">'+icon("user")+'<div><b>'+esc(data.actor.name)+'</b><small>'+roleName(data.actor.role)+' workspace</small></div></div>'+(data.demo?button("Switch demo role","role","switch"):"")+'</div></aside>';
}
const title=()=>({overview:owner()?"Portfolio overview":renter()?"My rental overview":"My work overview",rent:owner()?"Rent ledger":"My rent",receipt:owner()?"Payment receipts":"My receipts",maintenance:owner()||renter()?"Maintenance":"Work orders",property:"Portfolio",inbox:owner()?"Rent reminders":"My inbox"}[page]);
const captions=()=>({overview:owner()?"Rent collection and maintenance across your properties.":renter()?"Your rent, receipts and repair requests in one place.":"The repair requests assigned to your team.",rent:"Review each installment, late fee and remaining balance.",receipt:"The amount and balance recorded at the time of each payment.",maintenance:"Follow repair requests from submission through completion.",property:"Properties, active leases and repair coverage.",inbox:"Daily in-app reminders for balances past the grace period."}[page]);
function selectedInvoices(){
 return [...data.invoices].sort((a,b)=>(a.balance===0)-(b.balance===0)||a.due.localeCompare(b.due)||a.renter.localeCompare(b.renter));
}
function ledger(items,short=false){
 if(!items.length)return empty("No rent installments match this view.");
 return '<div class="tablewrap"><table><thead><tr><th>'+(renter()?"Property":"Renter")+'</th><th>Due date</th>'+(!short?'<th class="num">Rent</th><th class="num">Late fee</th>':'')+'<th class="num">Balance</th><th>Status</th><th></th></tr></thead><tbody>'+items.map(i=>'<tr><td>'+(renter()?'<b>'+esc(i.property)+'</b><small>Unit '+esc(i.unit)+'</small>':badgeName(i.renter)+'<small class="under">'+esc(i.property)+' · '+esc(i.unit)+'</small>')+'</td><td>'+dshort(i.due)+'</td>'+(!short?'<td class="num">'+usd(i.rent)+'</td><td class="num">'+usd(i.assessed)+'</td>':'')+'<td class="num amt">'+usd(i.balance)+'</td><td>'+tag(status(i))+'</td><td>'+button("View","bill","textbtn",i.id)+'</td></tr>').join("")+'</tbody></table></div>';
}
function card(head,content,action=""){return '<section class="panel"><div class="panelhead"><h2>'+esc(head)+'</h2>'+action+'</div>'+content+'</section>';}
function jobs(items,short=false){
 if(!items.length)return empty("No repair requests in this view.");
 return '<div class="jobs">'+items.map(o=>'<button class="job" data-act="work" data-id="'+esc(o.id)+'"><span class="jobicon">'+icon("maintenance")+'</span><span><strong>'+esc(o.title)+'</strong><small>'+esc(o.property)+' · '+esc(o.unit)+(short?"":" · "+esc(o.trade))+'</small></span>'+tag(o.status)+'</button>').join("")+'</div>';
}
function metrics(){
 const inv=data.invoices,received=data.payments.reduce((n,p)=>n+p.amount,0),total=inv.reduce((n,i)=>n+i.rent+i.assessed,0),balance=total-received;
 const overdue=inv.filter(i=>status(i)==="Overdue"),open=data.orders.filter(o=>o.status!=="Completed");
 const percent=total?Math.round(100*received/total):0;
 if(!owner()&&!renter())return '<div class="metrics staff">'+[["Assigned",data.orders.filter(o=>o.status==="Assigned").length],["In progress",data.orders.filter(o=>o.status==="In progress").length],["Completed",data.orders.filter(o=>o.status==="Completed").length]].map(([l,n])=>'<div class="metric"><span>'+l+'</span><strong>'+n+'</strong></div>').join("")+'</div>';
 return '<div class="metrics"><div class="metric lead"><div class="metriclabel">'+icon("coins")+(owner()?"Rent collected":"Payments recorded")+'</div><strong>'+usd(received)+'</strong><div class="progress"><i style="width:'+percent+'%"></i></div><small>'+percent+'% of '+usd(total)+' billed, including fees</small></div><div class="metric"><div class="metriclabel">'+icon("rent")+'Outstanding balance</div><strong>'+usd(balance)+'</strong><small>'+overdue.length+' overdue installment'+(overdue.length===1?"":"s")+'</small></div><div class="metric"><div class="metriclabel">'+icon("maintenance")+'Open requests</div><strong>'+open.length+'</strong><small>'+open.filter(o=>o.status==="Submitted").length+' awaiting assignment</small></div></div>';
}
function overview(){
 let panels=(!owner()&&!renter())?card("Assigned work",jobs(data.orders)):card(owner()?"Rent roll":"Rent installments",ledger(selectedInvoices().slice(0,5),true),button("Full ledger","goto-rent","textbtn"));
 if(owner()||renter())panels+='<div class="twocol">'+card("Maintenance",jobs(data.orders.filter(o=>o.status!=="Completed").slice(0,3),true),button("View all","goto-maintenance","textbtn"))+card("Recent receipts",receiptList(data.payments.slice(0,3)),button("View all","goto-receipt","textbtn"))+'</div>';
 return metrics()+panels;
}
function receiptList(list){return list.length?'<div class="jobs">'+list.map(p=>'<button class="job" data-act="receipt" data-id="'+esc(p.id)+'"><span class="jobicon pale">'+icon("receipt")+'</span><span><strong>'+esc(p.renter)+'</strong><small>'+esc(p.method)+' · '+dshort(p.recorded)+'</small></span><b class="money">'+usd(p.amount)+'</b></button>').join("")+'</div>':empty("Receipts will appear here after a payment.");}
function toolbar(opts,placeholder){
 return '<div class="filters"><label class="find">'+icon("search")+'<input id="query" value="'+esc(query)+'" placeholder="'+esc(placeholder)+'" aria-label="'+esc(placeholder)+'"></label>'+(opts.length?'<select id="filter" aria-label="Filter status">'+opts.map(v=>'<option '+(v===filter?"selected":"")+'>'+esc(v)+'</option>').join("")+'</select>':'')+'</div>';
}
const match=(...values)=>values.join(" ").toLowerCase().includes(query.toLowerCase());
function results(){
 if(page==="rent")return ledger(selectedInvoices().filter(i=>match(i.renter,i.property,i.unit,i.due)&&(filter==="All"||status(i)===filter)));
 if(page==="receipt")return receiptList(data.payments.filter(p=>match(p.renter,p.property,p.method,p.id)));
 if(page==="maintenance")return jobs(data.orders.filter(o=>match(o.title,o.property,o.team,o.trade)&&(filter==="All"||filter===o.status)));
}
function main(){
 if(page==="overview")return overview();
 if(["rent","receipt","maintenance"].includes(page)){
 const opts=page==="rent"?["All","Overdue","Open","Partial","Paid"]:page==="maintenance"?["All","Submitted","Assigned","In progress","Completed"]:[];
 return '<section class="panel">'+toolbar(opts,page==="maintenance"?"Search requests":page==="rent"?"Search rent ledger":"Search receipts")+'<div id="results">'+results()+'</div></section>';
 }
 if(page==="inbox")return card(owner()?"Delivered to renter inboxes":"Delivered reminders",data.notices.length?'<div class="messages">'+data.notices.map(n=>'<article><div class="jobicon">'+icon("inbox")+'</div><div><strong>'+esc(n.renter)+' · Rent reminder</strong><small>'+dshort(n.day)+' · '+esc(n.property)+' · '+esc(n.unit)+'</small><p>Your installment due '+dshort(n.due)+' had an outstanding balance of <b>'+usd(n.balance)+'</b> when this reminder was issued.</p>'+button("View current balance","bill","textbtn",n.invoice_id)+'</div></article>').join("")+'</div>':empty("No overdue reminders have been issued."),'<small>Last check '+dshort(data.check.value)+'</small>');
 return card("Properties",data.properties.length?'<div class="propertygrid">'+data.properties.map(p=>'<article><span class="jobicon">'+icon("property")+'</span><h3>'+esc(p.name)+'</h3><small>'+esc(p.area)+' service area</small><p>'+data.leases.filter(l=>l.property_id===p.id).length+' active leases</p></article>').join("")+'</div>':empty("Add the first property to begin."),button("Add property","property","textbtn"))+
 card("Active leases",data.leases.length?'<div class="tablewrap"><table><thead><tr><th>Renter</th><th>Unit</th><th>Monthly rent</th><th>Fee / grace</th><th>Lease ID</th></tr></thead><tbody>'+data.leases.map(l=>'<tr><td>'+esc(l.renter)+'</td><td>'+esc(l.property)+' · '+esc(l.unit)+'</td><td>'+usd(l.rent)+'</td><td>'+usd(l.fee)+' / '+l.grace+' days</td><td class="ref">'+esc(l.id)+'</td></tr>').join("")+'</tbody></table></div>':empty("No leases yet."))+
 card("Repair teams",data.teams.length?'<div class="tablewrap"><table><thead><tr><th>Team</th><th>Area</th><th>Trade</th><th>Team ID</th></tr></thead><tbody>'+data.teams.map(t=>'<tr><td>'+esc(t.name)+'</td><td>'+esc(t.area)+'</td><td>'+esc(t.trade)+'</td><td class="ref">'+esc(t.id)+'</td></tr>').join("")+'</tbody></table></div>':empty("Add repair coverage for an area."),button("Add team","team","textbtn"));
}
function render(){
 if(!navItems().some(n=>n[0]===page))page="overview";
 root.innerHTML='<div class="shell">'+sidebar()+'<div class="workspace"><header><div><button class="mobilebtn" aria-label="Open navigation" data-act="menu">'+icon("menu")+'</button><span class="context">'+icon("property")+roleName(data.actor.role)+' workspace</span></div><span class="date">'+icon("calendar")+dshort(data.day)+'</span></header><main><div class="pagehead"><div><h1>'+title()+'</h1><p>'+captions()+'</p></div>'+displayAction()+'</div><div id="content">'+main()+'</div></main></div></div><dialog id="dialog"></dialog><div role="status" class="toast '+(flash?"visible":"")+'">'+esc(flash)+'</div>';
}
function toast(s){flash=s;const node=document.querySelector(".toast");if(node){node.textContent=s;node.classList.add("visible");}clearTimeout(timer);timer=setTimeout(()=>{flash="";document.querySelector(".toast")?.classList.remove("visible");},5000);}
async function refresh(){data=await call("/api/state");render();}
function goto(p){page=p;query="";filter="All";menu=false;history.pushState(null,"","#"+p);render();window.scrollTo(0,0);}
function modal(title,body){
 const dlg=document.getElementById("dialog");dlg.innerHTML='<div class="dialoghead"><h2>'+esc(title)+'</h2><button data-act="close" aria-label="Close" class="x">'+icon("close")+'</button></div>'+body+'<p id="form-error" class="error" role="alert"></p>';if(!dlg.open)dlg.showModal();dlg.scrollTop=0;
}
const field=(label,name,el)=>'<label class="field">'+esc(label)+el.replace("NAME",'name="'+name+'"')+'</label>';
const input=(label,name,type="text",attrs="")=>field(label,name,'<input NAME type="'+type+'" required '+attrs+'>');
const select=(label,name,opts)=>field(label,name,'<select NAME required>'+opts+'</select>');
const form=(act,body,submit)=>'<form data-form="'+act+'">'+body+'<div class="formactions">'+button("Cancel","close","secondary")+'<button class="primary" type="submit">'+esc(submit)+'</button></div></form>';
const hidden=(n,v)=>'<input type="hidden" name="'+n+'" value="'+esc(v)+'">';
function payDialog(id){
 let bills=selectedInvoices().filter(i=>i.balance>0);if(id)bills=bills.filter(i=>i.id===id);
 if(!bills.length){modal("Rent payment",empty("There are no open balances to pay."));return;}
 const isDemo=renter()&&data.demo;
 modal(owner()?"Record received payment":isDemo?"Pay demo rent":"Pay rent",form("pay",
   '<p class="hint">'+(owner()?"Record money already received for an installment.":isDemo?"Use the classroom payment option to create a receipt without moving money.":"Complete your payment through the card processor.")+'</p>'+
   select("Installment","invoice",bills.map(i=>option(i.id,i.renter+" · "+dshort(i.due)+" · "+usd(i.balance))).join(""))+
   input("Amount ($)","amount","number",'min="0.01" step="0.01" max="'+(bills[0].balance/100)+'" value="'+(bills[0].balance/100).toFixed(2)+'"')+
   (owner()?select("Payment method","method",options(["Cash received","Check received","Bank transfer received"])):select("Payment method","method",(isDemo?option("Demo payment","Classroom payment"):"")+(data.stripe?option("Card",data.stripe==="test"?"Stripe test card":"Card checkout"):"")))+hidden("key",crypto.randomUUID()),owner()?"Save payment":"Continue payment"));
}
function receiptDialog(p){
 modal("Payment receipt",'<div class="slip"><div class="jobicon">'+icon("check")+'</div><h3>'+usd(p.amount)+'</h3><p>'+esc(p.method)+'</p></div><div class="facts">'+fact("Renter",p.renter)+fact("Property",p.property+" · "+p.unit)+fact("Recorded",dshort(p.recorded))+fact("Installment due",dshort(p.due))+fact("Payment timing",p.late?"After due date":"On time")+fact("Balance after payment",usd(p.balance_after))+'</div><p class="reference">Receipt '+esc(p.id)+'</p>'+button("Print receipt","print","secondary"));
}
function workDialog(id){
 const o=index(data.orders,id);if(!o)return;
 let body=tag(o.status)+'<p>'+esc(o.details)+'</p><div class="facts">'+fact("Property",o.property+" · "+o.unit)+fact("Renter",o.renter)+fact("Area / trade",o.area+" / "+o.trade)+fact("Assigned to",o.team||"Awaiting assignment")+'</div>';
 if(owner()&&["Submitted","Assigned"].includes(o.status)){
 const teams=[...data.teams].sort((a,b)=>Number(b.id===(o.team_id||o.suggested_id))-Number(a.id===(o.team_id||o.suggested_id)));
 body+='<p class="routing"><b>Suggested team</b><br>'+esc(o.suggested||"No coverage match. Choose a team manually.")+'</p>';
 if(teams.length)body+=form("assign",hidden("order",id)+select("Assign repair team","team",teams.map(t=>option(t.id,t.name+" · "+t.area+" / "+t.trade)).join("")),"Confirm assignment");}
 if(data.actor.role==="staff"&&["Assigned","In progress"].includes(o.status))body+=form("progress",hidden("order",id)+hidden("to",o.status==="Assigned"?"In progress":"Completed"),o.status==="Assigned"?"Start work":"Mark completed");
 modal(o.title,body);
}
function dialogAct(act,id){
 if(act==="close"){document.getElementById("dialog").close();return;}
 if(act==="menu"){menu=!menu;render();return;}
 if(act.startsWith("goto-"))return goto(act.slice(5));
 if(act==="print")return window.print();
 if(act==="pay")return payDialog(id);
 if(act==="work")return workDialog(id);
 if(act==="receipt")return receiptDialog(index(data.payments,id));
 if(act==="role")return modal("Switch demo role",form("role",'<p class="hint">Choose whose view to demonstrate. All three roles use the same classroom records.</p>'+select("Workspace","actor",data.actors.map((a,i)=>'<option value="'+i+'" '+(a.id===data.actor.id&&a.role===data.actor.role?"selected":"")+'>'+esc(roleName(a.role)+" · "+a.name)+'</option>').join("")),"Open workspace"));
 if(act==="bill"){const i=index(data.invoices,id);return modal("Installment details",tag(status(i))+'<h3>'+esc(i.renter)+'</h3><p>'+esc(i.property)+' · '+esc(i.unit)+'</p><div class="facts">'+fact("Due date",dshort(i.due))+fact("Grace period",i.grace+" days")+fact("Original rent",usd(i.rent))+fact("Late fee",usd(i.assessed))+fact("Payments",usd(i.rent+i.assessed-i.balance))+fact("Current balance",usd(i.balance))+'</div>'+(i.balance>0&&(owner()||data.demo||data.stripe)?button(owner()?"Record payment":"Pay rent","pay","primary",id):"")+((data.pending||[]).some(c=>c.invoice_id===id)&&renter()?button("Resume card checkout","resume","secondary",id):""));}
 if(act==="request")return modal("New maintenance request",form(act,input("What needs repair?","title","text",'maxlength="100" placeholder="Kitchen sink is leaking"')+select("Service category","trade",options(tradeOptions))+field("Describe the issue","details",'<textarea NAME required maxlength="1600" rows="4"></textarea>'),"Submit request"));
 if(act==="property")return modal("Add property",form(act,input("Property name","name")+input("Service area","area","text",'list="areas"')+areaList(),"Save property"));
 if(act==="team")return modal("Add repair team",form(act,input("Team name","name")+input("Service area","area","text",'list="areas"')+areaList()+select("Trade","trade",options(tradeOptions)),"Save team"));
 if(act==="lease"){if(!data.properties.length)return modal("Add lease",empty("Create a property before adding its first lease.")+button("Add property","property","primary"));
 return modal("Add lease",form(act,select("Property","property",data.properties.map(p=>option(p.id,p.name)).join(""))+input("Unit","unit")+input("Renter name","renter")+input("Monthly rent ($)","rent","number",'min=".01" step=".01"')+input("First due date (day 1–28)","due","date")+input("Grace period (days)","grace","number",'min="0" max="60" value="3"')+input("One-time late fee ($)","fee","number",'min="0" step=".01" value="35.00"'),"Save lease"));}
}
function areaList(){return '<datalist id="areas">'+[...new Set([...data.properties,...data.teams].map(x=>x.area))].map(x=>option(x,x)).join("")+'</datalist>';}
function errorOut(err){const node=document.querySelector("dialog[open] #form-error");if(node)node.textContent=err.message;else toast(err.message);}
async function submitAction(body,success){
 if(gate)return;gate=true;
 try{const r=await call("/api/action",body);
 if(r.url&&["checkout","check"].includes(body.action)){const u=new URL(r.url);if(u.protocol==="https:"&&u.hostname==="checkout.stripe.com"){location.assign(u.href);return;}}
 await refresh();
 if(body.action==="run")toast("Daily check complete. "+r.fees+" new fees and "+r.reminders+" new reminders.");
 else if(body.action==="pay"){const row=index(data.payments,r.id);if(row)receiptDialog(row);toast("Payment recorded. Receipt saved.");}
 else toast(success||"Saved.");
 }catch(e){errorOut(e);}finally{gate=false;}
}
root.addEventListener("click",e=>{const b=e.target.closest("[data-act],[data-nav]");if(!b)return;e.preventDefault();
 if(b.dataset.nav)return goto(b.dataset.nav);const act=b.dataset.act;if(act==="run")return submitAction({action:"run"});
 if(act==="resume")return submitAction({action:"check",invoice:b.dataset.id},"Checkout updated.");
 dialogAct(act,b.dataset.id);});
root.addEventListener("submit",async e=>{const f=e.target.closest("form[data-form]");if(!f)return;e.preventDefault();
 const b=Object.fromEntries(new FormData(f));let a=f.dataset.form;
 if(a==="role"){focusActor=data.actors[Number(b.actor)];sessionStorage.setItem("rentfolio-view",JSON.stringify(focusActor));page="overview";query="";filter="All";menu=false;history.replaceState(null,"","#overview");try{await refresh();}catch(e){errorOut(e);}return;}
 for(const k of ["amount","fee","rent"])if(k in b)b[k]=Math.round(Number(b[k])*100);
 if("grace" in b)b.grace=Number(b.grace);
 if(a==="pay"&&b.method==="Card")a="checkout";
 await submitAction({...b,action:a},({request:"Request submitted.",assign:"Repair team assigned.",progress:"Work order updated.",lease:"Lease saved.",property:"Property saved.",team:"Repair coverage saved."}[a]));
});
root.addEventListener("input",e=>{if(e.target.id==="query"){query=e.target.value;document.getElementById("results").innerHTML=results();}});
root.addEventListener("change",e=>{if(e.target.id==="filter"){filter=e.target.value;document.getElementById("results").innerHTML=results();}
 if(e.target.name==="invoice"){const i=index(data.invoices,e.target.value),a=e.target.form.elements.amount;a.max=i.balance/100;a.value=(i.balance/100).toFixed(2);}});
window.addEventListener("hashchange",()=>{if(data){page=location.hash.slice(1)||"overview";query="";filter="All";menu=false;render();}});
async function start(){try{
 page=window.location.hash.slice(1)||"overview";await refresh();
 if(location.search.includes("checkout=return")&&renter()){
   for(const c of data.pending)await call("/api/action",{action:"check",invoice:c.invoice_id});
   history.replaceState(null,"","/#receipt");page="receipt";await refresh();toast("Checkout status refreshed.");
 }
 }catch(e){root.innerHTML='<main class="loaderr"><h1>Rentfolio</h1><p>'+esc(e.message)+'</p><button class="primary" id="retry">Retry workspace</button></main>';document.getElementById("retry").onclick=()=>{focusActor=null;sessionStorage.removeItem("rentfolio-view");start();};}}
start();
