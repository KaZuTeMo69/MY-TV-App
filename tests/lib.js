/* Shared test helpers: a tiny static server for the app, a browser page with every outside
   service (TMDB, TVmaze, images, fonts) faked, and a pass/fail reporter. Not loaded by the app. */
const http=require('http'),fs=require('fs'),path=require('path'),{execSync}=require('child_process');
const ROOT=path.resolve(__dirname,'..');

// Playwright: a local install (npm i playwright) or a global one
function playwright(){
  try{return require('playwright')}
  catch(e){return require(path.join(execSync('npm root -g').toString().trim(),'playwright'))}
}

// Serves the repo folder. opts.delay['/index.html']=ms slows a file down; opts.version makes the
// update check (index.html?check=…) report that version, as if a newer release were on GitHub.
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8',
  '.png':'image/png','.webmanifest':'application/manifest+json','.json':'application/json'};
function serve(){
  const opts={delay:{},version:null};
  const srv=http.createServer((req,res)=>{
    const u=new URL(req.url,'http://x');
    let p=decodeURIComponent(u.pathname);if(p.endsWith('/'))p+='index.html';
    const f=path.join(ROOT,p);
    if(!f.startsWith(ROOT)){res.writeHead(403);return res.end()}
    fs.readFile(f,(err,buf)=>{
      if(err){res.writeHead(404);return res.end('not found')}
      let body=buf;
      if(p==='/index.html'&&u.searchParams.has('check')&&opts.version)
        body=Buffer.from(buf.toString().replace(/APP_VERSION='v[\d.]+'/,`APP_VERSION='${opts.version}'`));
      setTimeout(()=>{
        if(res.destroyed)return;
        res.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream','cache-control':'no-cache'});
        res.end(body);
      },opts.delay[p]||0);
    });
  });
  return new Promise(r=>srv.listen(0,()=>r({url:`http://localhost:${srv.address().port}/`,opts,
    close:()=>{srv.closeAllConnections?.();srv.close()}})));
}

const PNG=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=','base64');
const CORS={'access-control-allow-origin':'*'};
// rules: [[regex on path+query, body | (url)=>body]]. A body {__status:401,__body:{…}} sets the status.
function apiRoute(rules,fallback){
  return async r=>{
    const u=new URL(r.request().url());
    let x=fallback;
    for(const [re,h] of rules)if(re.test(u.pathname+u.search)){x=typeof h==='function'?h(u):h;break}
    const status=x&&x.__status||200,body=x&&x.__status?x.__body:x;
    if(status===599)return r.abort();
    return r.fulfill({status,headers:CORS,contentType:'application/json',body:JSON.stringify(body??{})});
  };
}

// Opens the app in a fresh browser context. Dialogs (confirm) answer from log.answers, else OK.
async function openApp(browser,server,{tmdb=[],tvm=[],sw=false,hasTouch=false,init=null,hash=''}={}){
  const ctx=await browser.newContext({serviceWorkers:sw?'allow':'block',hasTouch,acceptDownloads:true});
  const log={errors:[],dialogs:[],answers:[],tmdb:[],tvm:[]};
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/,r=>r.fulfill({status:200,headers:CORS,contentType:'text/css',body:''}));
  await ctx.route(/image\.tmdb\.org|static\.tvmaze\.com/,r=>r.fulfill({status:200,headers:CORS,contentType:'image/png',body:PNG}));
  await ctx.route(/api\.themoviedb\.org/,(r,q)=>{log.tmdb.push(new URL(r.request().url()).pathname);return apiRoute(tmdb,{results:[],tv_results:[]})(r,q)});
  await ctx.route(/api\.tvmaze\.com/,(r,q)=>{log.tvm.push(new URL(r.request().url()).pathname);return apiRoute(tvm,{__status:404,__body:{}})(r,q)});
  const page=await ctx.newPage();
  await page.addInitScript(()=>document.addEventListener('securitypolicyviolation',
    e=>{(window.__csp=window.__csp||[]).push(e.violatedDirective+' '+e.blockedURI)}));
  if(init)await page.addInitScript(init);
  page.on('pageerror',e=>log.errors.push(e.message));
  page.on('dialog',d=>{log.dialogs.push(d.message());const a=log.answers.length?log.answers.shift():true;a?d.accept():d.dismiss()});
  await page.goto(server.url+(hash||''));
  await page.waitForFunction(()=>typeof S!=='undefined'&&typeof DB!=='undefined'&&!!DB.db,null,{timeout:10000}).catch(()=>{});
  return {ctx,page,log};
}

// put a library into the app (and IndexedDB) without going through the network
const seed=(page,data)=>page.evaluate(async d=>{Object.assign(S,d);S.loaded=true;await save()},data);
const nav=async(page,hash,ms=350)=>{await page.evaluate(h=>{location.hash=h},hash);await page.waitForTimeout(ms)};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));

// dates relative to today, in the app's YYYY-MM-DD form
const day=n=>{const d=new Date();d.setDate(d.getDate()+n);return d.toISOString().slice(0,10)};
const ep=(s,e,air,name)=>({s,e,name:name||`Episode ${e}`,air,img:''});
// a TVmaze cache entry that triggers no extra fetches
const tvmEntry=(mid,eps,extra={})=>({mid,img:'https://static.tvmaze.com/p/'+mid+'.jpg',imgBig:'',status:'Running',premiered:'2020',
  genres:['Drama'],network:'Net',rating:8,runtime:45,summary:'About.',eps,epsAt:Date.now(),trailer:'',castv:2,cast:[],...extra});

const results=[];
function check(name,ok,detail){
  results.push({name,ok:!!ok});
  console.log(`${ok?'✓':'✗'} ${name}${!ok&&detail!==undefined?'   → '+JSON.stringify(detail):''}`);
}
function report(title){
  const f=results.filter(r=>!r.ok);
  console.log(`\n${title}: ${results.length-f.length}/${results.length} passed`);
  process.exitCode=f.length?1:0;
}
async function main(title,fn){
  const server=await serve(),browser=await playwright().chromium.launch();
  try{await fn(browser,server)}
  catch(e){check('suite ran to the end',false,String(e&&e.stack||e))}
  finally{await browser.close();server.close();report(title)}
}

module.exports={ROOT,serve,openApp,seed,nav,sleep,day,ep,tvmEntry,check,main};
