import http from "node:http";
import {DatabaseSync} from "node:sqlite";
import {readFileSync,readdirSync,mkdirSync} from "node:fs";
import {resolve,dirname,join} from "node:path";
import {fileURLToPath} from "node:url";
import {createHash,timingSafeEqual} from "node:crypto";
import {api,runClock} from "../rental/service.mjs";

export function openDatabase(file,base){
  if(file!==":memory:")mkdirSync(dirname(file),{recursive:true});
  const conn=new DatabaseSync(file);
  conn.exec("PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS migrations(name TEXT PRIMARY KEY);");
  const migrationDir=join(base,"drizzle");
  for(const name of readdirSync(migrationDir).filter(n=>n.endsWith(".sql")).sort()){
    if(conn.prepare("SELECT 1 FROM migrations WHERE name=?").get(name))continue;
    conn.exec("BEGIN IMMEDIATE");
    try{conn.exec(readFileSync(join(migrationDir,name),"utf8"));conn.prepare("INSERT INTO migrations VALUES(?)").run(name);conn.exec("COMMIT");}
    catch(e){conn.exec("ROLLBACK");throw e;}
  }
  function prepare(sql){
    const st=conn.prepare(sql);return {bind(...v){return {
      first:()=>st.get(...v)||null,all:()=>({results:st.all(...v)}),
      run:()=>({meta:{changes:Number(st.run(...v).changes)}})
    };}};
  }
  return {prepare,batch(statements){
    conn.exec("BEGIN IMMEDIATE");try{const out=statements.map(s=>s.run());conn.exec("COMMIT");return out;}catch(e){conn.exec("ROLLBACK");throw e;}
  },close:()=>conn.close()};
}
const digest=v=>createHash("sha256").update(v).digest();
function credential(req,env){
  if(env.RENTFOLIO_MODE!=="accounts")return "local-demo";
  const encoded=req.headers.authorization||"";
  if(!encoded.startsWith("Basic "))return null;
  const raw=Buffer.from(encoded.slice(6),"base64").toString(),i=raw.indexOf(":");
  if(i<1)return null;
  const user=raw.slice(0,i).toLowerCase(),pass=raw.slice(i+1);
  const saved=JSON.parse(env.RENTFOLIO_ACCOUNTS||"{}")[user]?.password;
  return typeof saved==="string"&&saved.length>=12&&timingSafeEqual(digest(pass),digest(saved))?user:null;
}
export function makeServer(base,env){
  const files={"/":["rental/index.html","text/html"],"/rentfolio/ui.js":["public/rentfolio/ui.js","text/javascript"],"/rentfolio/style.css":["public/rentfolio/style.css","text/css"],"/favicon.svg":["public/favicon.svg","image/svg+xml"]};
  return http.createServer(async(req,res)=>{
    try{
      const url=new URL(req.url,env.RENTFOLIO_ORIGIN);
      const validHosts=new Set([new URL(env.RENTFOLIO_ORIGIN).host,"127.0.0.1:"+res.socket.localPort,"localhost:"+res.socket.localPort]);
      if(!validHosts.has(req.headers.host)){res.writeHead(403).end("Unrecognized host");return;}
      const viewer=credential(req,env);
      if(!viewer){res.writeHead(401,{"WWW-Authenticate":'Basic realm="Rentfolio"'}).end("Sign in to Rentfolio.");return;}
      if(url.pathname.startsWith("/api/")){
        let bytes=0,chunks=[];for await(const chunk of req){bytes+=chunk.length;if(bytes>20000){res.writeHead(413).end();return;}chunks.push(chunk);}
        const request=new Request(url,{method:req.method,headers:req.headers,...(req.method==="POST"?{body:Buffer.concat(chunks)}:{})});
        const out=await api(request,env,{viewer,service:false});
        res.writeHead(out.status,Object.fromEntries(out.headers));res.end(await out.text());return;
      }
      const f=files[url.pathname];if(!f||req.method!=="GET"){res.writeHead(404).end();return;}
      res.writeHead(200,{"Content-Type":f[1]+"; charset=utf-8","Cache-Control":"no-cache","X-Content-Type-Options":"nosniff"});res.end(readFileSync(join(base,f[0])));
    }catch(e){console.error("Local request failed:",e.message);if(!res.headersSent)res.writeHead(500);res.end("Request failed");}
  });
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const base=resolve(dirname(fileURLToPath(import.meta.url)),"..");
  const port=Number(process.env.PORT||7376),accounts=process.env.RENTFOLIO_MODE==="accounts";
  const origin=process.env.RENTFOLIO_ORIGIN||("http://127.0.0.1:"+port);
  if(accounts&&!Object.values(JSON.parse(process.env.RENTFOLIO_ACCOUNTS||"{}")).some(a=>a.role==="owner"&&a.password?.length>=12))throw Error("Configure an owner account with a password of at least 12 characters.");
  const file=resolve(process.env.RENTFOLIO_DB||join(base,"data",accounts?"accounts.sqlite":"classroom.sqlite"));
  const env={...process.env,RENTFOLIO_ORIGIN:origin,DB:openDatabase(file,base)};
  await runClock(env.DB,env,origin);
  if(process.argv.includes("--daily")){console.log("Daily billing and reminder check complete.");env.DB.close();}else{
    const server=makeServer(base,env);server.listen(port,"127.0.0.1",()=>console.log("Rentfolio is running at "+origin));
    let busy=false;
    setInterval(async()=>{if(busy)return;busy=true;try{await runClock(env.DB,env,origin);}catch(e){console.error("Daily check failed:",e.message);}finally{busy=false;}},60000).unref();
    process.on("SIGINT",()=>server.close(()=>{env.DB.close();process.exit(0);}));
  }
}
