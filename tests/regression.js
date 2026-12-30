/* Regression checks for features from earlier versions: every screen renders, watch links per
   region, season marking, rewatch/undo, import merge/replace, export, stats, update banner,
   pull-to-refresh, backup reminder, ratings sheet. Run: node tests/regression.js */
const {openApp,seed,nav,sleep,day,ep,tvmEntry,check,main}=require('./lib');

const show=(id,title,extra={})=>({id,title,followed:true,favorite:false,userStatus:null,addedAt:'2024-01-01',archived:false,...extra});
const LIB=()=>({keys:{tmdb:'k',omdb:''},prefs:{listView:'grid',name:'Sam',region:'SA',services:['Netflix']},
  shows:{'100':show('100','Severance',{favorite:true}),'200':show('200','Two Seasons')},
  tvm:{'100':tvmEntry(1,[ep(1,1,'2022-02-18'),ep(1,2,'2022-02-25'),ep(1,3,day(4))]),
    '200':tvmEntry(2,[ep(1,1,'2020-01-01'),ep(1,2,'2020-01-08'),ep(2,1,'2021-01-01'),ep(2,2,'2021-01-08'),ep(2,3,'2021-01-15')])},
  watched:{'100':{'1-1':{d:'2024-05-01 21:00:00',n:1}},'200':{'1-1':{d:'2024-04-01 21:00:00',n:1}}},
  movies:{'tmdb_550':{id:'tmdb_550',title:'Fight Club',tmdbId:550,status:'watched',watchDate:'2024-03-03',releaseDate:'1999-10-15',runtime:139,rewatch:0,favorite:true},
    'tmdb_9':{id:'tmdb_9',title:'Soon',tmdbId:9,status:'watchlist',watchDate:null,releaseDate:day(20),runtime:null,rewatch:0}},
  tmdbMeta:{'#tmdb_550':{poster:'',backdrop:'',rating:8.4,genres:['Drama'],overview:'Rules.',runtime:139,date:'1999-10-15',trailer:'abc',tmdbId:550,cv:2,
    cast:[{n:'Edward',c:'Narrator',pid:7,img:''}],dir:[{n:'David',pid:8,img:''}]},'#tmdb_9':null},
  prov:{'s100':{v:2,r:{SA:{link:'https://www.themoviedb.org/tv/95396/watch?locale=SA',p:[{n:'OSN+ ',l:''},{n:'Netflix',l:''},{n:'Amazon Prime Video',l:''}]},
      EG:{link:'https://www.themoviedb.org/tv/95396/watch?locale=EG',p:[{n:'WATCH IT',l:''}]}}},
    's200':{v:2,r:{}},'mtmdb_550':{v:2,r:{SA:{link:'https://www.themoviedb.org/movie/550/watch',p:[{n:'Shahid VIP',l:''}]}}}}});

const TMDB=[
  [/\/search\/multi/,{results:[{media_type:'tv',id:1,name:'Searchable',first_air_date:'2020-01-01'},{media_type:'movie',id:2,title:'Findable',release_date:'2019-01-01'}]}],
  [/\/trending\//,{results:[{media_type:'movie',id:2,title:'Findable',release_date:'2019-01-01'}],total_pages:1}],
  [/\/movie\/2\b/,{id:2,title:'Findable',release_date:'2019-01-01',runtime:90,genres:[{name:'Drama'}],videos:{results:[]},credits:{cast:[],crew:[]}}],
  [/\/person\/7\b/,{id:7,name:'Edward',birthday:'1969-08-18',external_ids:{imdb_id:'nm1'},
    combined_credits:{cast:[{media_type:'movie',id:550,title:'Fight Club',release_date:'1999-10-15',popularity:9,character:'Narrator'}],
      crew:[{media_type:'movie',id:2,title:'Findable',job:'Director',release_date:'2019-01-01',popularity:3}]}}],
];

main('regression',async(browser,server)=>{
  {
    const {ctx,page,log}=await openApp(browser,server,{tmdb:TMDB});
    await seed(page,LIB());

    /* every screen renders */
    for(const h of ['#/home','#/list','#/search','#/gear','#/stats','#/show/100','#/show/200','#/movie/tmdb_550','#/movie/tmdb_9',
      '#/preview/movie/2','#/person/7','#/person/7/d'])await nav(page,h,450);
    for(const seg of ['shows','movies','all']){await page.evaluate(s=>{location.hash='#/list';setSeg(s)},seg);await sleep(150)}
    for(const st of ['watching','towatch','done','uptodate','later','upcoming','all']){await page.evaluate(s=>setLQ('status',s),st);await sleep(80)}
    await page.evaluate(()=>{setLView('list')});await sleep(150);await page.evaluate(()=>{setLView('grid')});
    check('every screen and list filter renders without errors',log.errors.length===0,log.errors);

    /* home */
    await nav(page,'#/home');
    const home=await page.evaluate(()=>({hero:document.querySelectorAll('.hcard').length,name:document.querySelector('.hdr .name')?.textContent,
      watch:!!document.querySelector('.hwatch'),badge:document.querySelector('.badge')?.textContent}));
    check('Home shows Watch next cards, name, and a watch shortcut',home.hero===2&&home.name==='Sam'&&home.watch,home);
    check('Home badge counts episodes and films',/2\s*eps.*1\s*films/.test(home.badge||''),home.badge);

    /* watch links per region */
    await nav(page,'#/show/100');
    const sa=await page.evaluate(()=>[...document.querySelectorAll('.wbtn')].map(a=>[a.textContent.trim(),a.getAttribute('href')]));
    check('Netflix (my service) is listed first',/Netflix/.test(sa[0]?.[0]||''),sa);
    check('Netflix opens its search',sa.some(([t,h])=>/Netflix/.test(t)&&h.startsWith('https://www.netflix.com/search?q=Severance')),sa);
    check('OSN+ opens its home page',sa.some(([t,h])=>/OSN\+/.test(t)&&h==='https://osnplus.com/'),sa);
    check('Prime Video opens the app address',sa.some(([t,h])=>/Prime Video/.test(t)&&h.startsWith('https://app.primevideo.com/search?phrase=')),sa);
    await page.click('.rgn');await sleep(250);
    const eg=await page.evaluate(()=>[...document.querySelectorAll('.wbtn')].map(a=>[a.textContent.trim(),a.getAttribute('href')]));
    check('switching to Egypt shows Watch It',eg.length===1&&/Watch It/.test(eg[0][0])&&eg[0][1]==='https://www.watchit.com/',eg);
    await page.evaluate(()=>setRegion('SA'));

    /* season marking and "also mark earlier" */
    await nav(page,'#/show/200');
    await page.evaluate(()=>tgSeason(2));await sleep(200);
    await page.locator('.ep').nth(2).click();await sleep(250); // S2 E3
    const t=await page.textContent('#toast');
    check('marking S2 E3 offers to mark the earlier ones',/Also mark 3 earlier/.test(t),t);
    await page.click('#toast button');await sleep(300);
    check('…which marks them all',await page.evaluate(()=>Object.keys(S.watched['200']).length===5));
    await page.click('.smark');await sleep(250);
    check('season button can unmark a season',await page.evaluate(()=>!S.watched['200']['2-1']&&!!S.watched['200']['1-1']));
    await page.click('.smark');await sleep(250);
    check('…and mark it again',await page.evaluate(()=>!!S.watched['200']['2-3']));

    /* episode rating sheet */
    await page.locator('.erate').first().click();await sleep(200);
    await page.click('#ratesheet .stars button >> nth=4');await sleep(200);
    check('episode rating sheet saves 5 stars',await page.evaluate(()=>Object.values(epRatingMap('200')).includes(5)));

    /* movies: rewatch and undo, rating */
    await nav(page,'#/movie/tmdb_550');
    await page.click('text=Watched it again');await sleep(250);
    let m=await page.evaluate(()=>S.movies.tmdb_550);
    check('"Watched it again" keeps the earlier date',m.rewatch===1&&m.history?.[0]==='2024-03-03',m);
    await page.click('.cta.sub >> nth=0');await sleep(250);
    m=await page.evaluate(()=>S.movies.tmdb_550);
    check('undo removes only the latest watch',m.status==='watched'&&m.watchDate==='2024-03-03'&&!m.history.length&&m.rewatch===0,m);
    await page.click('.myrate .stars button >> nth=3');await sleep(200);
    check('movie rating saves',await page.evaluate(()=>movieRating(S.movies.tmdb_550)===4));

    /* stats */
    await nav(page,'#/stats');await page.evaluate(()=>setStatYear('all'));await sleep(200);
    const tiles=await page.evaluate(()=>[...document.querySelectorAll('.stile b')].map(b=>b.textContent));
    check('stats tiles show totals',tiles.length===6&&+tiles[0]>=6,tiles);

    /* export */
    await nav(page,'#/gear');
    const [dl]=await Promise.all([page.waitForEvent('download',{timeout:5000}),page.click('text=Export backup')]);
    const body=JSON.parse(require('fs').readFileSync(await dl.path(),'utf8'));
    check('export downloads a backup without API keys',!!body.shows['100']&&!body.keys,Object.keys(body));
    check('export records the backup date',await page.evaluate(()=>S.prefs.lastBackup===_today()));

    /* backup reminder */
    await page.evaluate(async()=>{S.prefs.lastBackup='';await saveOne('prefs')});
    await nav(page,'#/home');
    check('Home reminds you to back up',!!(await page.$('.nudge')));
    await page.click('.nudge .btn >> nth=1');await sleep(200);
    check('"Later" hides the reminder for a few days',!(await page.$('.nudge'))&&await page.evaluate(()=>daysTo(S.prefs.backupSnooze)===3));

    /* search */
    await nav(page,'#/search');await page.fill('#srchbox','fi');await sleep(800);
    check('search lists results',(await page.$$('#srchres .mrow')).length===2);
    check('no page errors (main run)',log.errors.length===0,log.errors);

    /* import: merge, then replace */
    const extra={shows:{'100':show('100','Severance',{favorite:false}),'300':show('300','New One')},watched:{'300':{'1-1':{d:'2024-06-01',n:1}}},
      movies:{'x1':{id:'x1',title:'Imported Film',status:'watched',watchDate:'2024-06-02'}}};
    log.answers.push(true); // OK = merge
    await page.evaluate(async b=>{await importJSON(new File([JSON.stringify(b)],'b.json'))},extra);await sleep(300);
    let lib=await page.evaluate(()=>({s:Object.keys(S.shows).length,m:Object.keys(S.movies).length,fav:S.shows['100'].favorite,w:Object.keys(S.watched['100']).length}));
    check('merge adds new titles and keeps yours',lib.s===3&&lib.m===3&&lib.fav&&lib.w===1,lib);
    log.answers.push(false,true); // Cancel merge, OK replace
    await page.evaluate(async b=>{await importJSON(new File([JSON.stringify(b)],'b.json'))},extra);await sleep(300);
    lib=await page.evaluate(()=>({s:Object.keys(S.shows).length,m:Object.keys(S.movies).length}));
    check('replace swaps the library for the file',lib.s===2&&lib.m===1,lib);
    check('no page errors (import)',log.errors.length===0,log.errors);
    await ctx.close();
  }

  /* update banner, Check for updates, pull to refresh */
  {
    const {ctx,page,log}=await openApp(browser,server,{hasTouch:true,
      tvm:[[/\/shows\/1\/episodes/,[{season:1,number:1,name:'Pilot',airdate:'2022-02-18',image:null},{season:1,number:2,name:'Two',airdate:'2022-02-25',image:null}]]]});
    await seed(page,{shows:{'100':show('100','Severance')},tvm:{'100':tvmEntry(1,[ep(1,1,'2022-02-18'),ep(1,2,'2022-02-25')])},
      watched:{'100':{'1-1':{d:'2024-05-01',n:1}}}});
    await nav(page,'#/gear');
    await page.click('text=Check for updates');await sleep(500);
    const ver=await page.evaluate(()=>window.APP_VERSION);
    check('Check for updates says you\'re on the latest',(await page.textContent('#toast')).includes(`latest version (${ver})`));
    server.opts.version='v99.0';
    await page.click('text=Check for updates');await sleep(500);
    check('a newer version shows the update banner',(await page.textContent('#updbar').catch(()=>'')).includes('v99.0'));
    server.opts.version=null;
    await page.evaluate(()=>document.getElementById('updbar')?.remove());
    await nav(page,'#/home');
    const pull=async dy=>page.evaluate(dy=>{
      const t=y=>new Touch({identifier:1,target:document.body,clientX:150,clientY:y});
      document.dispatchEvent(new TouchEvent('touchstart',{touches:[t(100)],bubbles:true,cancelable:true}));
      for(let y=110;y<=100+dy;y+=10)document.dispatchEvent(new TouchEvent('touchmove',{touches:[t(y)],bubbles:true,cancelable:true}));
      const shift=document.querySelector('#app').style.transform;
      document.dispatchEvent(new TouchEvent('touchend',{touches:[],bubbles:true}));
      return shift;
    },dy);
    const small=await pull(60);await sleep(500);
    check('a small pull moves the page but doesn\'t refresh',/translateY/.test(small)&&!log.tvm.some(p=>p.includes('/episodes')),{small,tvm:log.tvm});
    await pull(260);
    check('while refreshing the spinner spins',await page.evaluate(()=>document.querySelector('#ptr')?.classList.contains('spin')));
    await sleep(2000);
    const toast=await page.textContent('#toast');
    check('a full pull refreshes episodes and says so',/Refreshed 1 show/.test(toast)&&log.tvm.some(p=>p.includes('/episodes')),toast);
    check('the page eases back into place',await page.evaluate(()=>!document.querySelector('#app').style.transform));
    check('no page errors (updates)',log.errors.length===0,log.errors);
    await ctx.close();
  }
});
