/* "Related" row under the cast. Run: node tests/related.js */
const {openApp,seed,nav,sleep,ep,tvmEntry,check,main}=require('./lib');
const cast=[{n:'Actor A',c:'Role',pid:9,img:''}];
const meta=id=>({poster:'',backdrop:'',rating:8,genres:[],overview:'',runtime:100,date:'',trailer:'',tmdbId:id,cv:3,coll:null,cast,dir:[{n:'Dir',pid:8,img:''}]});
const mv=(id,title,d)=>({id,title,status:'watchlist',watchDate:null,releaseDate:d,runtime:100,rewatch:0});
const f=(id,title,d)=>({id,title,release_date:d,vote_average:7.5,poster_path:'/p.jpg'});
const s=(id,name,d)=>({id,name,first_air_date:d,vote_average:8,poster_path:'/p.jpg'});
const TMDB=[
  [/\/movie\/1\/recommendations/,{results:[f(2,'Owned Film','2001-01-01'),f(3,'New <img src=x onerror=window.__x=1>','2002-01-01'),...Array.from({length:20},(_,i)=>f(50+i,'F'+i,'2003-01-01'))]}],
  [/\/movie\/2\/recommendations/,{results:[]}],[/\/movie\/2\/similar/,{results:[f(4,'Similar Film','2004-01-01')]}],
  [/\/movie\/5\/recommendations/,{__status:500,__body:{}}],
  [/\/movie\/3\/recommendations/,{results:[f(1,'Main Film','2000-01-01')]}],
  [/\/movie\/3\b/,{id:3,title:'New',release_date:'2002-01-01',videos:{results:[]},credits:{cast:[{id:9,name:'Actor A',character:'R'}]}}],
  [/\/tv\/70\/recommendations/,{results:[s(71,'Owned Show','2011-01-01'),s(72,'New Show','2012-01-01')]}],
];
const show=(id,title)=>({id,title,followed:true,favorite:false,userStatus:null,addedAt:'2024-01-01',archived:false});
const tv=(mid,tid,y)=>tvmEntry(mid,[ep(1,1,'2010-01-01')],{tmdbId:tid,tmdbv:2,cast,castv:2,trailer:'',premiered:y});
const LIB=key=>({keys:{tmdb:key,omdb:''},movies:{a:mv('a','Main Film','2000-01-01'),b:mv('b','Owned Film','2001-01-01'),e:mv('e','Broken','2005-01-01')},
  tmdbMeta:{'#a':meta(1),'#b':meta(2),'#e':meta(5)},shows:{'100':show('100','Main Show'),'101':show('101','Owned Show')},
  tvm:{'100':tv(1,70,'2010'),'101':tv(2,71,'2011')},watched:{},
  prov:Object.fromEntries(['ma','mb','me','s100','s101'].map(k=>[k,{v:2,r:{}}]))});
const hrefs=p=>p.evaluate(()=>[...document.querySelectorAll('#related .pc')].map(a=>a.getAttribute('href')+(a.querySelector('.fav')?' ✓':'')));
main('related',async(browser,server)=>{
  const {ctx,page,log}=await openApp(browser,server,{tmdb:TMDB});
  await seed(page,LIB('k'));
  await nav(page,'#/movie/a',600);
  let h=await hrefs(page);
  check('movie page: owned titles open your page with a ✓, others a preview',h[0]==='#/movie/b ✓'&&h[1]==='#/preview/movie/3',h);
  check('row stops at 15',h.length===15,h.length);
  check('row sits right below the cast',await page.evaluate(()=>{const r=document.querySelector('#related');return r.previousElementSibling.className==='row-scroll'&&!!r.previousElementSibling.querySelector('.castc')}));
  const n=log.tmdb.length;await page.evaluate(()=>render(false));await sleep(300);
  check('re-rendering does not fetch again',log.tmdb.length===n);
  await page.setViewportSize({width:390,height:760});
  if(process.env.SHOTS){await page.evaluate(()=>document.querySelector('#related').scrollIntoView({block:'center'}));await page.screenshot({path:process.env.SHOTS+'/related.png'})}
  await page.click('#related .pc:nth-child(2)');await sleep(700);
  h=await hrefs(page);
  check('preview page has its own row',h.join()==='#/movie/a ✓',h);
  await nav(page,'#/show/100',600);h=await hrefs(page);
  check('show page: related shows',h.join()==='#/show/101 ✓,#/preview/tv/72',h);
  await nav(page,'#/movie/b',600);h=await hrefs(page);
  check('falls back to similar titles',h.join()==='#/preview/movie/4',h);
  await nav(page,'#/movie/e',600);
  check('a failed request just hides the row',(await page.textContent('#related')).trim()===''&&(await page.textContent('h1'))==='Broken');
  const c=log.tmdb.length;await sleep(600);check('…without repeating it',log.tmdb.length===c);
  check('hostile titles stay text, no page errors',!(await page.evaluate(()=>window.__x||window.__csp))&&!log.errors.length,log.errors);
  await ctx.close();
  const o=await openApp(browser,server);await seed(o.page,LIB(''));
  await nav(o.page,'#/movie/a',300);const a=await o.page.$('#related');await nav(o.page,'#/show/100',300);
  check('no key: no row, no requests',!a&&!(await o.page.$('#related'))&&!o.log.tmdb.length&&!o.log.errors.length,o.log);
  await o.ctx.close();
});
