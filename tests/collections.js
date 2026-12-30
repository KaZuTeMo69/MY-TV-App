/* Collections and universes. Run: node tests/collections.js */
const {openApp,seed,nav,sleep,day,ep,tvmEntry,check,main}=require('./lib');
const show=(id,title,x={})=>({id,title,followed:true,favorite:false,userStatus:null,addedAt:'2024-01-01',archived:false,...x});
const mv=(id,title,d,w,x={})=>({id,title,status:w?'watched':'watchlist',watchDate:w?'2024-01-01':null,releaseDate:d,runtime:100,rewatch:0,...x});
const meta=(tmdbId,coll,cv=3)=>({poster:'',backdrop:'',rating:8,genres:[],overview:'',runtime:100,date:'',trailer:'',tmdbId,cv,cast:[],dir:[],...(cv===3?{coll}:{})});
const D={id:10,name:'Dune Collection'},F={id:20,name:'Finished Collection'},N={id:30,name:'Unstarted Collection'},H={id:40,name:'Half <img src=x onerror=window.__x=1> Collection'};
const film=(id,title,release_date)=>({id,title,release_date,poster_path:'/p.jpg'});
const TMDB=[
  [/\/collection\/10\b/,{...D,overview:'Sand.',backdrop_path:'/b.jpg',parts:[film(4,'Dune: No Date',''),film(3,'Dune: Three',day(200)),film(1,'Dune: One','2021-09-15'),film(5,'Old Dune','1984-12-14'),film(2,'Dune: Two','2024-02-27')]}],
  [/\/collection\/20\b/,{...F,parts:[film(21,'Fin','2001-01-01')]}],
  [/\/collection\/30\b/,{...N,parts:[film(31,'Un A','2001-01-01'),film(32,'Un B','2002-01-01')]}],
  [/\/collection\/40\b/,{...H,parts:[film(41,'Half A','2001-01-01'),film(42,'Half B','2002-01-01')]}],
  [/\/collection\/99\b/,{__status:404,__body:{}}],
  [/\/movie\/41\b/,{id:41,title:'Half A',belongs_to_collection:H}],
  [/\/movie\/3\b/,{id:3,title:'Dune: Three',release_date:day(200),belongs_to_collection:D,videos:{results:[]},credits:{}}],
  [/\/search\/keyword/,u=>({results:/monsterverse/.test(u.search)?[{id:7,name:'MonsterVerse (Legendary)'},{id:8,name:'monsterverse parody'}]:[]})],
  [/\/discover\/movie/,u=>/with_keywords=180547&/.test(u.search)?{total_pages:2,results:/page=2/.test(u.search)?[film(102,'Hero 2','2012-01-01')]:[film(101,'Hero 1','2008-01-01')]}
    :/with_keywords=7&/.test(u.search)?{total_pages:1,results:[film(201,'Big Lizard','2014-01-01')]}:{results:[]}],
  [/\/discover\/tv/,u=>/with_keywords=180547&/.test(u.search)?{total_pages:1,results:[{id:150,name:'Hero Show',first_air_date:'2010-01-01'}]}:{results:[]}],
];
const LIB=()=>({keys:{tmdb:'k',omdb:''},
  movies:{a:mv('a','Dune: One','2021-09-15',1),b:mv('b','dune: two','2024-02-27',1),c:mv('c','Old Dune','1984-12-14',0,{favorite:true}),
    f:mv('f','Fin','2001-01-01',1),u:mv('u','Un A','2001-01-01',0),h:mv('h','Half A','2001-01-01',1),m:mv('m','Hero 1','2008-01-01',1)},
  // b has no cached details, so it must match by title
  tmdbMeta:{'#a':meta(1,D),'#b':null,'#c':meta(5,D),'#f':meta(21,F),'#u':meta(31,N),'#h':meta(41,null,2),'#m':meta(101,null)},
  shows:{'100':show('100','Hero Show')},tvm:{'100':tvmEntry(1,[ep(1,1,'2010-01-01')],{tmdbId:150,tmdbv:2,status:'Ended'})},
  watched:{'100':{'1-1':{d:'2024-01-01',n:1}}},
  prov:Object.fromEntries(['s100','ma','mb','mc','mf','mu','mh','mm'].map(k=>[k,{v:2,r:{}}]))});
const cards=p=>p.evaluate(()=>[...document.querySelectorAll('.dt-body .crd')].map(a=>({t:a.querySelector('b').textContent,s:a.querySelector('.pill')?.textContent,h:a.getAttribute('href')})));

main('collections',async(browser,server)=>{
  const {ctx,page,log}=await openApp(browser,server,{tmdb:TMDB});
  await seed(page,LIB());
  await page.evaluate(()=>{window.__r=0;new MutationObserver(()=>window.__r++).observe(document.querySelector('#app'),{childList:true})});

  await nav(page,'#/movie/a',600);
  check('movie page shows its collection and progress',/Part of the Dune Collection\s*2 of 5 watched/.test(await page.textContent('.dt-body')));
  await page.click('.dt-body a[href="#/collection/10"]');await sleep(300);
  const c=await cards(page);
  check('titles are in release order, undated last',c.map(x=>x.t).join('|')==='Old Dune|Dune: One|Dune: Two|Dune: Three|Dune: No Date',c);
  check('watched / in My List / not added are told apart',c[0].s==='in My List'&&/watched/.test(c[1].s)&&/watched/.test(c[2].s)&&c[3].s==='not added',c);
  check('owned titles open your page, others a preview',c[0].h==='#/movie/c'&&c[2].h==='#/movie/b'&&c[3].h==='#/preview/movie/3',c);
  check('page shows N of M',/2 of 5 watched/.test(await page.textContent('.progress')));
  let r0=await page.evaluate(()=>window.__r);await sleep(1000);
  check('no render loop on a collection page',await page.evaluate(()=>window.__r)===r0);
  await nav(page,'#/preview/movie/3',500);
  check('preview shows the collection too',!!(await page.$('a[href="#/collection/10"]')));
  await nav(page,'#/collection/99',500);
  check('a collection that fails to load says so',(await page.textContent('#app')).includes('Could not load'));
  r0=log.tmdb.length;await sleep(600);check('…and is not requested over and over',log.tmdb.length===r0);
  await nav(page,"#/universe/x');alert(1);('",300);
  check('unknown universe is handled',(await page.textContent('#app')).includes('not found'));

  await nav(page,'#/universe/mcu',700);
  const u=await cards(page);
  check('universe merges all film pages and TV by date',u.map(x=>x.t).join('|')==='Hero 1|Hero Show|Hero 2',u);
  check('a finished show counts as watched',/2 of 3 watched/.test(await page.textContent('.progress'))&&u[1].h==='#/show/100',u);

  // background pass: older cached films learn their collection, Home row fills
  await nav(page,'#/home');await page.evaluate(()=>providerMatch());await sleep(1800);
  check('older cached films are upgraded',await page.evaluate(()=>S.tmdbMeta['#h'].cv===3&&S.tmdbMeta['#h'].coll.id===40));
  const saga=await page.evaluate(()=>[...document.querySelectorAll('#sagas .pc')].map(a=>a.getAttribute('href')+' '+a.querySelector('.tag').textContent));
  check('"Continue the saga" lists only started ones, most complete first',saga.join()==='#/collection/40 1/2,#/collection/10 2/5',saga);
  r0=await page.evaluate(()=>window.__r);await sleep(1000);
  check('no render loop on Home',await page.evaluate(()=>window.__r)===r0);

  await page.click('.sec:has-text("Continue the saga") .all');
  await page.waitForFunction(()=>!_collRun&&S.colls['uultraman'],null,{timeout:20000});await sleep(100);
  const li=await page.evaluate(()=>[...document.querySelectorAll('#srchres .grid .pc')].map(a=>a.getAttribute('href')+' '+a.querySelector('.tag').textContent));
  check('Sagas lists universes with progress',li.includes('#/universe/mcu 2/3')&&li.includes('#/universe/monsterverse 0/1'),li);
  check('Sagas cards show the name',(await page.textContent('#srchres a[href="#/universe/mcu"]')).includes('Marvel Cinematic Universe'));
  check('universes TMDB has no keyword for are left out',li.filter(x=>x.startsWith('#/universe')).length===2,li);
  check('Sagas lists all your collections',li.filter(x=>x.startsWith('#/collection')).length===4,li);
  check('filters are hidden, four modes, four nav tabs',await page.evaluate(()=>getComputedStyle(document.querySelector('#srchfilters')).display==='none'
    &&document.querySelectorAll('#srchseg button').length===4&&document.querySelectorAll('#nav button').length===4));
  await page.fill('#srchbox','du');await sleep(600);
  check('typing leaves Sagas and searches',await page.evaluate(()=>srchSeg==='all'&&document.querySelector('#srchfilters').style.display===''));
  await page.click('#srchclr');await sleep(200);
  check('clearing the search still works',await page.evaluate(()=>srchQ===''));

  // opening Sagas while a background run is still going must not leave it stuck on "Loading…"
  await page.evaluate(()=>{S.colls={};_collFailed.clear();collMatch(['c10','c20','c30'],()=>{});goColls();setSrchSeg('colls')});
  await page.waitForFunction(()=>!_collRun&&S.colls['uultraman'],null,{timeout:20000}).catch(()=>{});
  check('Sagas loads fully even if a background run was going',await page.evaluate(()=>!!S.colls.umcu&&!!S.colls.c40&&!document.querySelector('#srchres').textContent.includes('Loading')));

  // existing behaviour
  await page.evaluate(()=>goFavs());await sleep(200);
  check('favorites filter still works',(await page.$$('.grid .pc')).length===1);
  await page.evaluate(()=>rmMovie('c'));await sleep(200);
  check('deleting a movie still cleans up',await page.evaluate(()=>!S.movies.c&&!S.tmdbMeta['#c']&&!S.prov.mc));
  for(const h of ['#/collection/10','#/universe/mcu']){
    await nav(page,h);await page.reload();await sleep(700);
    check(`reload stays on ${h}`,await page.evaluate(h=>location.hash===h&&/of \d+ watched/.test(document.querySelector('.progress')?.textContent),h));
  }
  await nav(page,'#/stats');await page.reload();await sleep(500);
  check('other screens still start on Home',await page.evaluate(()=>location.hash)==='#/home');
  check('hostile collection name stays text',!(await page.evaluate(()=>window.__x)));

  // the Home row is capped at 12
  await page.evaluate(()=>{for(let i=0;i<15;i++){S.movies['z'+i]={id:'z'+i,title:'Z'+i,status:'watched',watchDate:'2024-01-01',tmdbId:900+i};
    S.tmdbMeta['#z'+i]={cv:3,tmdbId:900+i,coll:{id:500+i,name:'Z'}};S.colls['c'+(500+i)]={name:'Z',img:'',at:Date.now(),parts:[{id:900+i,type:'movie',t:'Z',d:''},{id:777,type:'movie',t:'Q',d:''}]}}render()});await sleep(200);
  check('Home row stops at 12',(await page.$$('#sagas .pc')).length===12);
  check('no page errors',log.errors.length===0,log.errors);
  await page.setViewportSize({width:390,height:760});
  if(process.env.SHOTS){for(const [h,n] of [['#/collection/10','coll'],['#/home','home']]){await nav(page,h,500);await page.screenshot({path:`${process.env.SHOTS}/${n}.png`,fullPage:n==='home'})}
    await page.evaluate(()=>goColls());await sleep(500);await page.screenshot({path:process.env.SHOTS+'/sagas.png'})}
  await ctx.close();

  { // no TMDB key
    const {ctx,page,log}=await openApp(browser,server);
    await seed(page,{...LIB(),keys:{tmdb:'',omdb:''}});
    for(const h of ['#/home','#/movie/a','#/collection/10','#/universe/mcu'])await nav(page,h);
    check('without a key the page explains itself',(await page.textContent('#app')).includes('TMDB key'));
    await page.evaluate(()=>goColls());await sleep(300);
    check('…and so does Sagas',(await page.textContent('#srchres')).includes('TMDB key'));
    await nav(page,'#/home');
    check('…and Home has no saga row, no requests, no errors',!(await page.$('#sagas'))&&!log.tmdb.length&&!log.errors.length,log);
    await ctx.close();
  }
});
