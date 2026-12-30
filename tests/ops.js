/* Reliability checks: typing isn't interrupted, failed saves are reported, slow/offline start,
   TMDB key check, storage unavailable. Run: node tests/ops.js */
const {openApp,seed,nav,sleep,ep,tvmEntry,check,main}=require('./lib');

const show=(id,title)=>({id,title,followed:true,favorite:false,userStatus:null,addedAt:'2024-01-01',archived:false});

main('ops',async(browser,server)=>{
  /* ---- background updates don't interrupt typing ---- */
  {
    // a wrong key: TMDB answers 401 to everything
    const {ctx,page,log}=await openApp(browser,server,{tmdb:[[/./,{__status:401,__body:{}}]]});
    await seed(page,{shows:{'100':show('100','Probe')},tvm:{'100':tvmEntry(1,[ep(1,1,'2020-01-01')])},watched:{'100':{'1-1':{d:'2024-01-01',n:1}}}});
    await nav(page,'#/search');
    await page.focus('#srchbox');await page.keyboard.type('br');
    await page.evaluate(()=>bgRender());await sleep(100);
    check('Search box keeps focus during a background update',await page.evaluate(()=>document.activeElement?.id==='srchbox'));
    await page.keyboard.type('ea');
    check('…and keeps what you typed',(await page.inputValue('#srchbox'))==='brea');
    await page.evaluate(()=>document.activeElement.blur());await sleep(100);
    check('the update happens once you leave the field',await page.evaluate(()=>_bgPending===false));
    await nav(page,'#/gear');
    await page.focus('.set input');await page.keyboard.type('Ab');
    await page.evaluate(()=>bgRender());await sleep(100);
    check('Settings field keeps focus during a background update',await page.evaluate(()=>document.activeElement?.tagName==='INPUT'));
    await page.evaluate(()=>document.activeElement.blur());

    /* ---- TMDB key check ---- */
    await page.evaluate(()=>setKey('tmdb','wrong-key'));await sleep(200);
    check('a wrong TMDB key is reported',(await page.textContent('#toast')).includes("didn't accept"));
    await nav(page,'#/search');await page.evaluate(()=>clearSrch());await sleep(500);
    check('Search explains why there are no suggestions',(await page.textContent('#srchres')).includes("didn't accept your key"));
    check('no page errors (typing/key)',log.errors.length===0,log.errors);
    await ctx.close();
  }
  {
    const {ctx,page}=await openApp(browser,server,{tmdb:[[/\/configuration/,{images:{}}]]});
    await page.evaluate(()=>setKey('tmdb','good-key'));await sleep(200);
    check('a working TMDB key is confirmed',(await page.textContent('#toast')).includes('works'));
    await ctx.close();
  }

  /* ---- a failed save is reported ---- */
  {
    const {ctx,page,log}=await openApp(browser,server);
    const r=await page.evaluate(async()=>{
      const put=IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put=function(){throw new DOMException('Quota exceeded','QuotaExceededError')};
      const ok=await saveOne('prefs');
      IDBObjectStore.prototype.put=put;
      return {ok,toast:document.querySelector('#toast').textContent,ok2:await saveOne('prefs')};
    });
    check('a failed save returns false',r.ok===false,r);
    check('…and tells you, with a Back up button',r.toast.includes("Couldn't save")&&r.toast.includes('Back up'),r.toast);
    check('normal saves still work afterwards',r.ok2===true,r);
    check('no page errors (save)',log.errors.length===0,log.errors);
    await ctx.close();
  }

  /* ---- storage unavailable ---- */
  {
    const {ctx,page}=await openApp(browser,server,{init:()=>{
      indexedDB.open=function(){const r={};setTimeout(()=>r.onerror&&r.onerror(new Event('error')),0);return r}}});
    await sleep(500);
    check('storage unavailable shows a message, not a blank page',(await page.textContent('#app')).includes('Storage is unavailable'));
    await ctx.close();
  }

  /* ---- slow network / offline start (installed-app worker) ---- */
  {
    const {ctx,page,log}=await openApp(browser,server,{sw:true});
    await page.evaluate(()=>navigator.serviceWorker.ready);
    await page.reload();await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
    await sleep(1500); // let the worker store the files
    check('the offline worker controls the page',await page.evaluate(()=>!!navigator.serviceWorker.controller));
    server.opts.delay['/index.html']=10000;
    const t0=Date.now();
    await page.reload({waitUntil:'domcontentloaded',timeout:20000});
    const ms=Date.now()-t0;
    check(`a very slow network still opens the app from the saved copy (${ms} ms)`,ms<7000,ms);
    await page.waitForFunction(()=>typeof S!=='undefined',null,{timeout:10000});
    check('…and the app runs',(await page.textContent('#nav')).includes('Home'));
    server.opts.delay={};
    await ctx.setOffline(true);
    await page.reload({waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>typeof S!=='undefined',null,{timeout:10000});
    check('offline, the app still opens',(await page.textContent('#nav')).includes('Home'));
    await ctx.setOffline(false);
    check('no page errors (worker)',log.errors.length===0,log.errors);
    await ctx.close();
  }
});
