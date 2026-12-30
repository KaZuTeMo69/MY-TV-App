/* Watchlog · Collections and universes: fetching, progress, their page, the Sagas list, the Home row */
// Fetched lists are kept in S.colls ('c<collectionId>' or 'u<universe slug>') so progress shows
// right away next time: {name,overview,img,back,at,parts:[{id,type:'movie'|'tv',t,d,img}]}
const COLL_TTL=14*864e5; // look for new sequels every two weeks
const _collBusy=new Map(),_collFailed=new Set();
const collStale=k=>!S.colls[k]||Date.now()-S.colls[k].at>COLL_TTL;
const _tmdbImg=(p,w)=>p?`https://image.tmdb.org/t/p/${w}${p}`:'';
// the field /movie/{id} returns -> what we keep on a movie's cached details
const collOf=d=>d.belongs_to_collection?.id?{id:d.belongs_to_collection.id,name:d.belongs_to_collection.name||''}:null;
const collPart=(x,type)=>({id:x.id,type,t:(type==='tv'?x.name:x.title)||'',d:(type==='tv'?x.first_air_date:x.release_date)||'',img:_tmdbImg(x.poster_path,'w185')});
// release order; titles with no date yet go last
const byRelease=(a,b)=>(a.d||'9999').localeCompare(b.d||'9999');

async function fetchCollection(id){
  const d=await tmdbFetch(`/collection/${id}`);
  return {name:d.name||'',overview:(d.overview||'').slice(0,420),img:_tmdbImg(d.poster_path,'w342'),back:_tmdbImg(d.backdrop_path,'w780'),
    parts:(d.parts||[]).filter(x=>!x.media_type||x.media_type==='movie').map(x=>collPart(x,'movie')).sort(byRelease)};
}
const _kwNorm=n=>String(n||'').toLowerCase().replace(/\([^)]*\)/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
async function keywordIds(list){
  const ids=[];
  for(const k of list){
    if(typeof k==='number'){ids.push(k);continue}
    const j=await tmdbFetch(`/search/keyword?query=${encodeURIComponent(k)}`);
    (j.results||[]).filter(x=>_kwNorm(x.name)===_kwNorm(k)).forEach(x=>ids.push(x.id));
  }
  return [...new Set(ids)];
}
async function discoverAll(type,ids){
  const out=[],sort=type==='tv'?'first_air_date.asc':'primary_release_date.asc';
  for(let page=1,total=1;page<=total&&page<=500;page++){ // 500 is TMDB's own limit
    const j=await tmdbFetch(`/discover/${type}?with_keywords=${ids.join('%7C')}&sort_by=${sort}&page=${page}`);
    total=j.total_pages||1;(j.results||[]).forEach(x=>out.push(collPart(x,type)));
  }
  return out;
}
async function fetchUniverse(slug){
  const u=UNIVERSES.find(x=>x.slug===slug),ids=await keywordIds(u.keywords),seen=new Set();
  const parts=!ids.length?[]:[...await discoverAll('movie',ids),...(u.includeTv?await discoverAll('tv',ids):[])]
    .filter(p=>{const k=p.type+p.id;if(seen.has(k))return false;seen.add(k);return true}).sort(byRelease);
  return {name:u.name,overview:'',img:parts.find(p=>p.img)?.img||'',back:'',parts};
}
// true only when new data arrived, so callers can re-render without looping
function loadColl(key){
  if(!S.keys.tmdb)return Promise.resolve(false);
  if(!_collBusy.has(key))_collBusy.set(key,(async()=>{
    try{
      const d=await(key[0]==='u'?fetchUniverse(key.slice(1)):fetchCollection(+key.slice(1)));
      S.colls[key]={...d,at:Date.now()};_collFailed.delete(key);
      await saveOne('colls');return true;
    }catch(e){_collFailed.add(key);return false}
    finally{_collBusy.delete(key)}
  })());
  return _collBusy.get(key);
}

/* ---- your progress ---- */
// library lookup tables, built once per screen: TMDB id first, else title (and year when both are known)
function libIndex(){
  const ix={movie:{id:new Map(),t:new Map()},tv:{id:new Map(),t:new Map()}};
  const put=(x,tid,item,title,year)=>{
    if(tid){if(!x.id.has(+tid))x.id.set(+tid,item);return}
    const k=String(title||'').toLowerCase();if(!x.t.has(k))x.t.set(k,[]);x.t.get(k).push({item,year});
  };
  Object.values(S.movies).forEach(m=>put(ix.movie,movieTmdbId(m),m,m.title,_yr(m.releaseDate)));
  Object.values(S.shows).forEach(s=>{const tv=S.tvm[s.id];put(ix.tv,tv?.tmdbv===2?tv.tmdbId:0,s,s.title,tv?.premiered||'')});
  return ix;
}
// 'watched' | 'library' (in My List, not finished) | '' (not in My List)
function partState(p,ix){
  const x=ix[p.type],it=x.id.get(p.id)||x.t.get(p.t.toLowerCase())?.find(o=>_yrOk(_yr(p.d),o.year))?.item;
  if(!it)return'';
  return (p.type==='tv'?['completed','uptodate'].includes(showState(it)):it.status==='watched')?'watched':'library';
}
const collProgress=(c,ix)=>({n:c.parts.filter(p=>partState(p,ix)==='watched').length,m:c.parts.length});
// collections your movies belong to: Map 'c<id>' -> name
function libColls(){
  const out=new Map();
  Object.values(S.movies).forEach(m=>{const c=getMeta(m)?.coll;if(c&&!out.has('c'+c.id))out.set('c'+c.id,c.name)});
  return out;
}
let _collRun=false,_collNext=null;
// fetch the lists not known yet (or due a refresh), one at a time; each is tried once per session
async function collMatch(keys,onNew){
  if(!S.keys.tmdb)return;
  if(_collRun){_collNext=[keys,onNew];return} // a run is going: this list takes over from it
  _collRun=true;
  try{
    for(const k of keys.filter(k=>collStale(k)&&!_collFailed.has(k))){
      if(await loadColl(k))onNew();
      if(_collNext)break;
      await new Promise(r=>setTimeout(r,130));
    }
  }finally{_collRun=false}
  onNew();
  if(_collNext){const n=_collNext;_collNext=null;return collMatch(...n)}
}

/* ---- "Part of the … Collection" line on movie pages ---- */
function collLine(coll){
  if(!coll)return'';
  const k='c'+coll.id,c=S.colls[k];
  if(!c&&!_collFailed.has(k))loadColl(k).then(f=>f&&bgRender());
  const p=c&&collProgress(c,libIndex());
  return `<a class="crd" style="margin-top:18px" href="#/collection/${+coll.id||0}">
    <div class="cp">${safeUrl(c?.img)?`<img loading="lazy" src="${safeSrc(c.img)}" alt="">`:'🎞'}</div>
    <div class="ct"><b>Part of the ${esc(coll.name.replace(/^the /i,''))}</b><span>${p?`${p.n} of ${p.m} watched`:'See all titles'}</span></div>
    <span class="cy">›</span></a>`;
}

/* ---- the page, shared by #/collection/<id> and #/universe/<slug> ---- */
function vColl(key){
  const back='<header class="hdr"><button class="iconbtn" onclick="history.back()" aria-label="Back">‹</button></header>';
  if(key==='c0'||(key[0]==='u'&&!UNIVERSES.some(u=>'u'+u.slug===key)))return back+'<div class="empty">Collection not found.</div>';
  const c=S.colls[key];
  if(!c&&!S.keys.tmdb)return back+'<div class="empty">Add your TMDB key in Settings to see collections.</div>';
  if(!c){
    const h=location.hash;
    loadColl(key).then(f=>{if(f)bgRender();else if(location.hash===h)$('#app').innerHTML=back+'<div class="empty">Could not load this collection.</div>'});
    return back+'<div class="empty">Loading…</div>';
  }
  if(collStale(key)&&!_collFailed.has(key))loadColl(key).then(f=>f&&bgRender());
  const ix=libIndex(),{n,m}=collProgress(c,ix),art=safeUrl(c.back)||c.img;
  return `<div class="dt-hero">
    ${safeUrl(art)?`<img src="${safeSrc(art)}" alt="">`:`<div style="height:100%;background:var(--card2)"></div>`}
    <div class="fade"></div>
    <div class="top"><button class="iconbtn" onclick="history.back()" aria-label="Back">‹</button><span></span></div>
    <div class="dt-title"><h1>${esc(c.name)}</h1></div>
  </div>
  <div class="dt-body">
    ${m?`<div class="progress"><span>${n} of ${m} watched</span><div class="bar"><i style="width:${n/m*100}%"></i></div><span>${Math.round(n/m*100)}%</span></div>`
      :'<div class="empty">TMDB lists no titles here yet.</div>'}
    ${c.overview?`<div class="set"><h3>About</h3><p>${esc(c.overview)}</p></div>`:''}
    ${c.parts.map(p=>{
      const st=partState(p,ix),tv=p.type==='tv';
      return `<a class="crd" href="${libRouteFor(p.type,p.id,p.t,_yr(p.d))||`#/preview/${tv?'tv':'movie'}/${+p.id||0}`}">
        <div class="cp">${safeUrl(p.img)?`<img loading="lazy" src="${safeSrc(p.img)}" alt="">`:tv?'📺':'🎬'}</div>
        <div class="ct"><b>${esc(p.t)}</b><span>${tv?'TV':'Film'} · ${p.d>_today()?`releases ${fmtDate(p.d)}`:esc(_yr(p.d))||'no date yet'}</span></div>
        ${st==='watched'?'<span class="pill green">✓ watched</span>':st?'<span class="pill gold">in My List</span>':'<span class="pill">not added</span>'}</a>`}).join('')}
  </div>`;
}

/* ---- Search → Sagas ---- */
// poster card like the other Search modes; the name stays on it, since a universe has no poster of its own
function collCard(key,name,ix){
  const c=S.colls[key],p=c&&collProgress(c,ix),t=c?.name||name,all=p&&p.m>0&&p.n===p.m;
  return `<a class="pc saga" href="#/${key[0]==='u'?'universe':'collection'}/${key.slice(1)}">
    ${safeUrl(c?.img)?`<img loading="lazy" src="${safeSrc(c.img)}" alt="">`:''}
    <span class="pill ${all?'green':'gold'} tag">${p?`${all?'✓ ':''}${p.n}/${p.m}`:_collFailed.has(key)?'Couldn\'t load':'Loading…'}</span>
    <div class="ov"><b>${esc(t)}</b>${p&&p.m?`<div class="bar"><i style="width:${p.n/p.m*100}%"></i></div>`:''}</div></a>`;
}
function collList(){
  if(!S.keys.tmdb)return'<div class="empty">Add your TMDB key in Settings to see collections.</div>';
  const ix=libIndex(),done=k=>{const c=S.colls[k];if(!c?.parts.length)return 0;const p=collProgress(c,ix);return p.n/p.m};
  const mine=[...libColls()].map(([k,n])=>({k,n,d:done(k)})).sort((a,b)=>b.d-a.d||a.n.localeCompare(b.n));
  const unis=UNIVERSES.filter(u=>S.colls['u'+u.slug]?.parts.length!==0);
  return `<div class="sec"><h2>Universes</h2></div><div class="grid">${unis.map(u=>collCard('u'+u.slug,u.name,ix)).join('')}</div>
  <div class="sec" style="margin-top:18px"><h2>Your collections</h2></div>
  ${mine.length?`<div class="grid">${mine.map(x=>collCard(x.k,x.n,ix)).join('')}</div>`:'<div class="empty">Collections your movies belong to will show here.</div>'}`;
}
const loadCollList=()=>collMatch([...UNIVERSES.map(u=>'u'+u.slug),...libColls().keys()],()=>{if(srchSeg==='colls')paintSugg()});
window.goColls=()=>{srchSeg='colls';srchQ='';srchRes=[];location.hash='#/search'};

/* ---- Home → "Continue the saga": collections you've started but not finished ---- */
function sagaRow(){
  if(!S.keys.tmdb)return'';
  const ix=libIndex();
  const l=[...libColls().keys()].filter(k=>S.colls[k]).map(k=>({k,c:S.colls[k],...collProgress(S.colls[k],ix)}))
    .filter(x=>x.n>0&&x.n<x.m).sort((a,b)=>b.n/b.m-a.n/a.m||a.c.name.localeCompare(b.c.name));
  if(!l.length)return'';
  return `<div class="sec"><h2>Continue the saga</h2><span class="all" onclick="goColls()">See all</span></div>
  <div class="row-scroll" id="sagas">${l.slice(0,12).map(x=>`<a class="pc" href="#/collection/${x.k.slice(1)}" aria-label="${esc(x.c.name)}">
    ${safeUrl(x.c.img)?`<img loading="lazy" src="${safeSrc(x.c.img)}" alt="">`:`<div class="ph">${esc(x.c.name)}</div>`}
    <span class="pill gold tag">${x.n}/${x.m}</span></a>`).join('')}</div>`;
}
