/* Logic checks: progress counts, re-adding, import ids, ratings, mark next, pull-to-refresh,
   and "one card per title" (owned titles open your own page). Run: node tests/logic.js */
const {openApp,seed,nav,sleep,day,ep,tvmEntry,check,main}=require('./lib');

const show=(id,title,extra={})=>({id,title,followed:true,favorite:false,userStatus:null,addedAt:'2024-01-01',archived:false,...extra});

main('logic',async(browser,server)=>{
  /* ---- progress, re-add, mark next, ratings ---- */
  {
    const {ctx,page,log}=await openApp(browser,server);
    await seed(page,{
      shows:{'100':show('100','Probe',{favorite:true}),'101':show('101','Done Show'),'102':show('102','Paused',{userStatus:'later'}),
        '201':show('201','The Office'),'202':show('202','The Office'),'203':show('203','Lost')},
      tvm:{'100':tvmEntry(1,[ep(1,1,'2020-01-02'),ep(1,2,'2020-01-09'),ep(1,3,'2020-01-16'),ep(1,4,day(30))],{status:'Ended'}),
        '101':tvmEntry(2,[ep(1,1,'2020-01-02'),ep(1,2,'2020-01-09')],{status:'Ended'}),
        '102':tvmEntry(3,[ep(1,1,'2020-01-02'),ep(1,2,'2020-01-09')]),
        '201':tvmEntry(4,[ep(1,1,'2020-01-02')]),'202':tvmEntry(5,[ep(1,1,'2020-01-02')]),'203':tvmEntry(6,[ep(1,1,'2020-01-02')])},
      // 100: E1 plus two episodes TVmaze doesn't list (TV Time numbering) — only 1 of 3 aired is really watched
      watched:{'100':{'1-1':{d:'2024-01-01 10:00:00',n:1},'1-8':{d:'2024-01-02 10:00:00',n:1},'1-9':{d:'2024-01-03 10:00:00',n:1}},
        '101':{'1-1':{d:'2024-01-01 10:00:00',n:1},'1-2':{d:'2024-01-02 10:00:00',n:1}},
        '102':{'1-1':{d:'2024-01-01 10:00:00',n:1}},
        '201':{'1-1':{d:'2024-01-01',n:1}},'202':{'1-1':{d:'2024-01-01',n:1}},'203':{'1-1':{d:'2024-01-01',n:1}}},
      movies:{'a':{id:'a',title:'Dune',status:'watched',watchDate:'2024-01-01',releaseDate:'1984-12-14',runtime:137,rewatch:0},
        'b':{id:'b',title:'Dune',status:'watched',watchDate:'2024-02-01',releaseDate:'2021-10-22',runtime:155,rewatch:0},
        'c':{id:'c',title:'Arrival',status:'watched',watchDate:'2024-03-01',releaseDate:'2016-11-11',runtime:116,rewatch:0}},
      movieRatings:{'Arrival':5},
      epRatings:[{show:'Lost',s:1,e:1,v:4}]});

    await nav(page,'#/show/100');
    const prog=await page.evaluate(()=>document.querySelector('.progress')?.innerText.replace(/\s+/g,' '));
    check('progress counts only listed episodes (1/3)',/^1\/3 eps .*33%$/.test(prog||''),prog);
    const st=await page.evaluate(()=>({s:showState(S.shows['100']),n:nextEp('100'),d:showState(S.shows['101'])}));
    check('a show with unwatched episodes is not "completed"',st.s==='watching'&&st.n.e===2,st);
    check('a fully watched ended show is "completed"',st.d==='completed',st.d);

    // re-adding a show that's already there keeps everything (TVmaze is down in this test)
    await page.evaluate(()=>addShow({tvdb:100,name:'Probe (2020)',mid:0,tmdbId:0}));await sleep(300);
    const re=await page.evaluate(()=>({fav:S.shows['100'].favorite,title:S.shows['100'].title,tvm:!!S.tvm['100']?.eps,
      w:Object.keys(S.watched['100']).length,hash:location.hash}));
    check('re-adding keeps favorite, title, episodes and watched',re.fav&&re.title==='Probe'&&re.tvm&&re.w===3,re);
    check('re-adding just opens the show',re.hash==='#/show/100',re.hash);

    // mark next on a show that's on hold resumes it
    await nav(page,'#/show/102');
    await page.click('.cta');await sleep(300);
    const p=await page.evaluate(()=>({u:S.shows['102'].userStatus,w:!!S.watched['102']['1-2']}));
    check('"Mark next" on an on-hold show resumes it',p.w&&p.u===null,p);

    // ratings: same-name movies are rated separately; title-keyed (imported) ratings still show
    await page.evaluate(()=>rateMovie('a',4));
    const r=await page.evaluate(()=>({a:movieRating(S.movies.a),b:movieRating(S.movies.b),c:movieRating(S.movies.c)}));
    check('rating one "Dune" does not rate the other',r.a===4&&r.b===null,r);
    check('imported title rating still shows',r.c===5,r);
    await nav(page,'#/movie/c');
    check('movie page shows the imported rating',(await page.textContent('.dt-title')).includes('★5'));
    await page.evaluate(()=>rateMovie('c',3));
    const r2=await page.evaluate(()=>({c:movieRating(S.movies.c),t:S.movieRatings.Arrival,k:S.movieRatings['#c']}));
    check('re-rating moves it to the movie\'s own key',r2.c===3&&r2.t===undefined&&r2.k===3,r2);
    await page.evaluate(()=>rateMovie('a',4)); // tap same star = clear
    check('tapping the same star clears it',await page.evaluate(()=>movieRating(S.movies.a)===null));
    // episode ratings: two shows called "The Office"
    await page.evaluate(()=>{rateEp('201',1,1)});await sleep(150);
    await page.click('#ratesheet .stars button >> nth=4');await sleep(200);
    const e=await page.evaluate(()=>({a:epRatingMap('201')['1-1'],b:epRatingMap('202')['1-1'],lost:epRatingMap('203')['1-1']}));
    check('rating an episode of one "The Office" leaves the other alone',e.a===5&&e.b===undefined,e);
    check('imported episode rating (by title) still shows',e.lost===4,e);
    page.removeAllListeners('dialog');page.on('dialog',d=>d.accept());
    await page.evaluate(()=>rmShow('201'));await sleep(300);
    check('removing a show drops only its own ratings',await page.evaluate(()=>epRatingMap('203')['1-1']===4&&!S.epRatings.some(r=>r.sid==='201')));
    check('no page errors (logic part 1)',log.errors.length===0,log.errors);
    await ctx.close();
  }

  /* ---- TV Time zip import: non-Latin titles get their own ids; an earlier import's id is reused ---- */
  {
    const {ctx,page,log}=await openApp(browser,server);
    await seed(page,{shows:{'x_the_office_us_':show('x_the_office_us_','The Office (US)')},
      watched:{'x_the_office_us_':{'1-1':{d:'2023-01-01 10:00:00',n:1}}}});
    const ids=await page.evaluate(async()=>{
      const z=new JSZip();
      z.file('gdpr/user_tv_show_data.csv','tv_show_id,tv_show_name,is_followed,is_favorited\n81189,Breaking Bad,1,0\n');
      z.file('gdpr/tracking-prod-records-v2.csv','series_name,season_number,episode_number,s_id,created_at,key\n'+
        'Breaking Bad,1,1,81189,2023-01-01 10:00:00,watch\n'+
        'شارع الحب,1,1,,2023-02-01 10:00:00,watch\n'+
        'الهيبة,1,1,,2023-02-02 10:00:00,watch\n'+
        'الهيبة,1,2,,2023-02-03 10:00:00,watch\n'+
        'The Office (US),1,2,,2023-03-01 10:00:00,watch\n');
      const blob=await z.generateAsync({type:'blob'});
      await importZip(new File([blob],'gdpr-data.ZIP'));
      return Object.values(S.shows).map(s=>[s.id,s.title,Object.keys(S.watched[s.id]||{}).length]);
    });
    await sleep(300);
    const ar=ids.filter(([,t])=>/[\u0600-\u06FF]/.test(t));
    check('two Arabic titles become two shows',ar.length===2&&ar[0][0]!==ar[1][0],ar);
    check('each keeps its own episodes',ar.find(x=>x[1]==='الهيبة')?.[2]===2&&ar.find(x=>x[1]==='شارع الحب')?.[2]===1,ar);
    const off=ids.filter(([,t])=>t==='The Office (US)');
    check('re-importing reuses the earlier id (no duplicate)',off.length===1&&off[0][0]==='x_the_office_us_'&&off[0][2]===2,off);
    check('shows with an id keep it',ids.some(([i,t])=>i==='81189'&&t==='Breaking Bad'),ids);
    check('no page errors (zip import)',log.errors.length===0,log.errors);
    await ctx.close();
  }

  /* ---- pull-to-refresh: sideways swipes are left alone ---- */
  {
    const {ctx,page,log}=await openApp(browser,server,{hasTouch:true});
    await seed(page,{shows:{'100':show('100','Probe')},tvm:{'100':tvmEntry(1,[ep(1,1,'2020-01-01'),ep(1,2,'2020-01-08')])},
      watched:{'100':{'1-1':{d:'2024-01-01',n:1}}}});
    await nav(page,'#/home');
    const drag=(x0,y0,x1,y1)=>page.evaluate(([x0,y0,x1,y1])=>{
      const t=(x,y)=>new Touch({identifier:1,target:document.body,clientX:x,clientY:y});
      document.dispatchEvent(new TouchEvent('touchstart',{touches:[t(x0,y0)],bubbles:true,cancelable:true}));
      const mv=new TouchEvent('touchmove',{touches:[t(x1,y1)],bubbles:true,cancelable:true});
      document.dispatchEvent(mv);
      return {blocked:mv.defaultPrevented,shift:document.querySelector('#app').style.transform};
    },[x0,y0,x1,y1]);
    const side=await drag(100,200,180,215);
    check('a sideways swipe does not start a pull',!side.blocked&&!side.shift,side);
    await page.evaluate(()=>document.dispatchEvent(new TouchEvent('touchend',{touches:[],bubbles:true})));
    const down=await drag(100,200,105,300);
    check('a downward drag still pulls',down.blocked&&/translateY/.test(down.shift),down);
    await page.evaluate(()=>document.dispatchEvent(new TouchEvent('touchend',{touches:[],bubbles:true})));
    await sleep(400);
    check('no page errors (pull)',log.errors.length===0,log.errors);
    await ctx.close();
  }

  /* ---- one card per title: owned titles open your own page ---- */
  {
    const T=[
      [/\/search\/multi/,{results:[
        {media_type:'tv',id:95396,name:'Severance',first_air_date:'2022-02-18'},
        {media_type:'movie',id:550,title:'Fight Club',release_date:'1999-10-15'},
        {media_type:'movie',id:999,title:'Unowned',release_date:'2020-01-01'},
        {media_type:'tv',id:4607,name:'Lost',first_air_date:'2004-09-22'},
        {media_type:'movie',id:438631,title:'Dune',release_date:'2021-09-15'}]}],
      [/\/trending\/all\/week/,{results:[{media_type:'tv',id:95396,name:'Severance',first_air_date:'2022-02-18'},
        {media_type:'movie',id:999,title:'Unowned',release_date:'2020-01-01'}],total_pages:1}],
      [/\/movie\/550\b/,{id:550,title:'Fight Club',release_date:'1999-10-15',videos:{results:[]},credits:{cast:[],crew:[]}}],
      [/\/movie\/999\b/,{id:999,title:'Unowned',release_date:'2020-01-01',videos:{results:[]},credits:{cast:[],crew:[]}}],
      [/\/movie\/438631\b/,{id:438631,title:'Dune',release_date:'2021-09-15',videos:{results:[]},credits:{cast:[],crew:[]}}],
      [/\/tv\/4607\b/,{id:4607,name:'Lost',first_air_date:'2004-09-22',videos:{results:[]},credits:{cast:[],crew:[]}}],
      [/\/person\/7\b/,{id:7,name:'Actor',external_ids:{},combined_credits:{cast:[
        {media_type:'movie',id:550,title:'Fight Club',release_date:'1999-10-15',popularity:9,character:'Narrator'},
        {media_type:'movie',id:999,title:'Unowned',release_date:'2020-01-01',popularity:5,character:'Someone'}],crew:[]}}],
    ];
    const {ctx,page,log}=await openApp(browser,server,{tmdb:T});
    await seed(page,{keys:{tmdb:'k',omdb:''},
      shows:{'100':show('100','Severance'),'203':show('203','Lost')},
      tvm:{'100':tvmEntry(1,[ep(1,1,'2022-02-18')],{tmdbId:95396,tmdbv:2}),'203':tvmEntry(6,[ep(1,1,'2004-09-22')],{premiered:''})},
      movies:{'tmdb_550':{id:'tmdb_550',title:'Fight Club',tmdbId:550,status:'watched',watchDate:'2024-01-01',releaseDate:'1999-10-15',runtime:139,rewatch:0},
        'old':{id:'old',title:'Dune',status:'watched',watchDate:'2023-01-01',releaseDate:'1984-12-14',runtime:137,rewatch:0}},
      tmdbMeta:{'#old':null}});
    await nav(page,'#/search');
    await page.fill('#srchbox','se');await sleep(800);
    const rowFor=t=>page.locator('.mrow',{hasText:t}).first();
    const openRow=async t=>{await rowFor(t).locator('.mt').click();await sleep(400);return page.evaluate(()=>location.hash)};
    check('owned show in Search opens your show page',(await openRow('Severance'))==='#/show/100');
    await page.goBack();await sleep(400);
    check('owned movie in Search opens your movie page',(await openRow('Fight Club'))==='#/movie/tmdb_550');
    await page.goBack();await sleep(400);
    check('a title you don\'t have opens the preview',(await openRow('Unowned'))==='#/preview/movie/999');
    await page.goBack();await sleep(400);
    check('same-name title with an unknown year still opens the preview',(await openRow('Lost'))==='#/preview/tv/4607');
    await sleep(400);
    check('…which offers "Open in My List"',(await page.textContent('.dt-body .cta')).includes('Open in My List'));
    await page.goBack();await sleep(400);
    check('same-name movie from another year opens the preview',(await openRow('Dune'))==='#/preview/movie/438631');
    await sleep(400);
    check('…and offers "+ Add" (not someone else\'s page)',(await page.textContent('.dt-body .cta')).includes('Add to My List'));
    // suggestions
    await nav(page,'#/search');await page.evaluate(()=>clearSrch());await sleep(500);
    await page.locator('#srchres .pc').first().click();await sleep(400);
    check('owned title in suggestions opens your page',(await page.evaluate(()=>location.hash))==='#/show/100');
    // person credits
    await nav(page,'#/person/7',700);
    const cred=await page.evaluate(()=>[...document.querySelectorAll('.crd')].map(a=>({h:a.getAttribute('href'),tick:!!a.querySelector('.inlib')})));
    check('credits link owned titles to your page, with a ✓',cred[0]?.h==='#/movie/tmdb_550'&&cred[0].tick,cred);
    check('credits link other titles to a preview, no ✓',cred[1]?.h==='#/preview/movie/999'&&!cred[1].tick,cred);
    // deep link to a preview of an owned title
    await nav(page,'#/home');
    await nav(page,'#/preview/movie/550',800);
    check('an old preview link of an owned title lands on your page',(await page.evaluate(()=>location.hash))==='#/movie/tmdb_550');
    await page.goBack();await sleep(400);
    check('Back then returns to where you were',(await page.evaluate(()=>location.hash))==='#/home');
    // add from a preview, then Back skips the preview
    await nav(page,'#/search');
    await nav(page,'#/preview/movie/999',700);
    await page.click('.dt-body .cta');await sleep(600);
    check('adding from a preview opens your new page',(await page.evaluate(()=>location.hash))==='#/movie/tmdb_999');
    await page.goBack();await sleep(400);
    check('Back after adding skips the preview',(await page.evaluate(()=>location.hash))==='#/search');
    check('no page errors (one card per title)',log.errors.length===0,log.errors);
    await ctx.close();
  }
});
