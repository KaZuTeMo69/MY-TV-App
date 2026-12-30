/* Watchlog · Title preview and person (cast/crew) pages */
let prevCache={};
async function loadPreview(type,id){
  const k=type+id;
  if(prevCache[k])return prevCache[k];
  const d=await tmdbFetch(`/${type==='tv'?'tv':'movie'}/${id}?append_to_response=videos,credits`);
  const vids=d.videos?.results||[];
  const tr=vids.find(v=>v.site==='YouTube'&&v.type==='Trailer'&&v.official)||vids.find(v=>v.site==='YouTube'&&v.type==='Trailer')||vids.find(v=>v.site==='YouTube');
  prevCache[k]={
    title:type==='tv'?(d.name||''):(d.title||''),
    backdrop:d.backdrop_path?`https://image.tmdb.org/t/p/w780${d.backdrop_path}`:'',
    poster:d.poster_path?`https://image.tmdb.org/t/p/w342${d.poster_path}`:'',
    rating:d.vote_average?+d.vote_average.toFixed(1):null,
    year:((type==='tv'?d.first_air_date:d.release_date)||'').slice(0,4),
    date:(type==='tv'?d.first_air_date:d.release_date)||'',
    runtime:type==='tv'?null:(d.runtime||null),
    seasons:type==='tv'?(d.number_of_seasons||null):null,
    status:d.status||'',
    genres:(d.genres||[]).map(g=>normGenre(g.name)).slice(0,3),
    overview:(d.overview||'').slice(0,420),
    trailer:tr?tr.key:'',
    cast:(d.credits?.cast||[]).slice(0,14).map(c=>({n:c.name||'',c:c.character||'',pid:c.id,img:c.profile_path?`https://image.tmdb.org/t/p/w185${c.profile_path}`:''})),
    dir:type==='movie'?dirList(d.credits?.crew):[],
    coll:type==='movie'?collOf(d):null
  };
  return prevCache[k];
}
/* "Related" row under the cast on show, movie and preview pages. Kept in memory only. */
const relCache={},_relTried=new Set();
// key is the page's own ('s<showId>', 'm<movieId>' or 'p<type><tmdbId>'); getId finds the TMDB id
async function loadRelated(key,type,getId){
  try{
    const id=await getId();if(id===null)return; // lookup failed: try again later
    if(!id){relCache[key]=[];return}
    let r=(await tmdbFetch(`/${type}/${id}/recommendations`)).results||[];
    if(!r.length)r=(await tmdbFetch(`/${type}/${id}/similar`)).results||[];
    relCache[key]=r.filter(x=>x.id&&x.id!==id&&(x.media_type||type)!=='person').slice(0,15).map(x=>{
      const tv=(x.media_type||type)==='tv';
      return {id:x.id,type:tv?'tv':'movie',t:(tv?x.name:x.title)||'',y:_yr(tv?x.first_air_date:x.release_date),
        r:+x.vote_average||0,img:x.poster_path?`https://image.tmdb.org/t/p/w342${x.poster_path}`:''};
    });
  }catch(e){return} // offline or refused: the row stays hidden
  const el=document.getElementById('related'); // fill just this row, so the page doesn't jump
  if(el&&el.dataset.k===key)el.innerHTML=relCards(key);
}
function relCards(key){
  const l=relCache[key];if(!l||!l.length)return'';
  return `<div class="sec" style="margin-top:18px"><h2>Related</h2></div>
  <div class="row-scroll">${l.map(x=>{
    const lib=libRouteFor(x.type,x.id,x.t,x.y);
    return `<a class="pc" href="${lib||`#/preview/${x.type}/${+x.id||0}`}" aria-label="${esc(x.t)}">
      ${safeUrl(x.img)?`<img loading="lazy" src="${safeSrc(x.img)}" alt="">`:`<div class="ph">${esc(x.t)}</div>`}
      <span class="pill tag">${x.type==='tv'?'TV':'Film'}${x.r?` ★${x.r.toFixed(1)}`:''}</span>
      ${lib?'<span class="pill green fav" style="top:auto;bottom:7px;right:7px">✓</span>':''}</a>`}).join('')}</div>`;
}
function relatedRow(key,type,getId){
  if(!S.keys.tmdb)return'';
  if(!relCache[key]&&!_relTried.has(key)){_relTried.add(key);loadRelated(key,type,getId).then(()=>{if(!relCache[key])setTimeout(()=>_relTried.delete(key),30e3)})}
  return `<div id="related" data-k="${esc(key)}">${relCards(key)}</div>`;
}
let personCache={},bioOpen=false,moreOpen={};
// TV genre ids for talk shows / news / reality — these flood an actor's credit list
const JUNK_TV=[10767,10763,10764];
function credList(arr,job){
  const seen=new Set(),out=[];
  for(const c of (arr||[])){
    if(c.media_type!=='movie'&&c.media_type!=='tv')continue;
    if(job&&c.job!==job)continue;
    if(seen.has(c.media_type+c.id))continue;
    if(!job&&/^self\b/i.test(c.character||''))continue;
    if(c.media_type==='tv'&&(c.genre_ids||[]).some(g=>JUNK_TV.includes(g)))continue;
    const t=c.media_type==='tv'?(c.name||''):(c.title||'');
    if(!t)continue;
    seen.add(c.media_type+c.id);
    out.push({id:c.id,type:c.media_type,t,
      y:((c.media_type==='tv'?c.first_air_date:c.release_date)||'').slice(0,4),
      sub:job?job:(c.character||''),pop:c.popularity||0,
      img:c.poster_path?`https://image.tmdb.org/t/p/w185${c.poster_path}`:''});
  }
  return out.sort((a,b)=>b.pop-a.pop);
}
async function loadPerson(pid){
  if(personCache[pid])return personCache[pid];
  const d=await tmdbFetch(`/person/${pid}?append_to_response=combined_credits,external_ids`);
  const x=d.external_ids||{};
  personCache[pid]={
    name:d.name||'',
    img:d.profile_path?`https://image.tmdb.org/t/p/w342${d.profile_path}`:'',
    bio:(d.biography||'').trim(),
    born:d.birthday||'',died:d.deathday||'',place:d.place_of_birth||'',
    known:d.known_for_department||'',
    ig:x.instagram_id||'',tw:x.twitter_id||'',imdb:x.imdb_id||'',
    acting:credList(d.combined_credits?.cast),
    directed:credList(d.combined_credits?.crew,'Director')
  };
  return personCache[pid];
}
function ageFrom(born,died){
  if(!born)return null;
  const b=parseDay(born),e=died?parseDay(died):new Date();
  if(isNaN(b))return null;
  let a=e.getFullYear()-b.getFullYear();
  const m=e.getMonth()-b.getMonth();
  if(m<0||(m===0&&e.getDate()<b.getDate()))a--;
  return a>=0&&a<130?a:null;
}
const CRED_SHOWN=12;
function credSection(title,list,key){
  if(!list.length)return'';
  const open=moreOpen[key],shown=open?list:list.slice(0,CRED_SHOWN);
  return `<div class="sec" style="margin-top:18px"><h2>${title}</h2><span class="all">${list.length}</span></div>
  ${shown.map(c=>{
    // titles you already have open your own page, marked ✓; the rest open a preview
    const lib=libRouteFor(c.type,c.id,c.t,c.y);
    return `<a class="crd" href="${lib||`#/preview/${c.type==='tv'?'tv':'movie'}/${+c.id||0}`}">
    <div class="cp">${safeUrl(c.img)?`<img loading="lazy" src="${safeSrc(c.img)}">`:(c.type==='tv'?'📺':'🎬')}</div>
    <div class="ct"><b>${esc(c.t)}</b><span>${esc(c.sub||(c.type==='tv'?'TV':'Film'))}</span></div>
    <span class="cy">${lib?'<b class="inlib" aria-label="In My List">✓</b> ':''}${esc(c.y)}</span></a>`}).join('')}
  ${!open&&list.length>CRED_SHOWN?`<button class="cta sub" onclick="moreOpen[${jsa(key)}]=true;render(false)">Show ${list.length-CRED_SHOWN} more</button>`:''}`;
}
function vPerson(pid,mode){
  const p=personCache[pid];
  if(!p){
    loadPerson(pid).then(()=>bgRender())
      .catch(()=>{if(route().r==='person')$('#app').innerHTML='<div class="empty">Could not load this person.</div>'});
    return'<div class="empty">Loading…</div>';
  }
  const age=ageFrom(p.born,p.died);
  const facts=[
    p.born?`Born ${fmtDate(p.born)}${age!=null&&!p.died?` · ${age}`:''}`:'',
    p.died?`Died ${fmtDate(p.died)}${age!=null?` · aged ${age}`:''}`:'',
    p.place||''
  ].filter(Boolean).map(f=>`<div>${esc(f)}</div>`).join('');
  const soc=[
    p.ig?`<a href="https://instagram.com/${encodeURIComponent(p.ig)}" target="_blank" rel="noopener">Instagram</a>`:'',
    p.tw?`<a href="https://x.com/${encodeURIComponent(p.tw)}" target="_blank" rel="noopener">X</a>`:'',
    p.imdb?`<a href="https://www.imdb.com/name/${encodeURIComponent(p.imdb)}/" target="_blank" rel="noopener">IMDb</a>`:''
  ].filter(Boolean).join('');
  const long=p.bio.length>420;
  const bio=p.bio?`<div class="set" style="margin-top:18px"><h3>About</h3>
    <div class="bio">${esc(bioOpen||!long?p.bio:p.bio.slice(0,420).trim()+'…')}</div>
    ${long?`<div class="biotg" onclick="bioOpen=!bioOpen;render(false)">${bioOpen?'Show less':'Read more'}</div>`:''}</div>`:'';
  const acting=credSection('Acting',p.acting,(+pid||0)+'a');
  const directed=credSection('Directed',p.directed,(+pid||0)+'d');
  return `<header class="hdr" style="display:flex;align-items:center;gap:10px">
    <button class="iconbtn" onclick="history.back()">‹</button></header>
  <div class="phdr">
    <div class="pimg">${safeUrl(p.img)?`<img src="${safeSrc(p.img)}">`:'👤'}</div>
    <div class="pmeta"><h1>${esc(p.name)}</h1>
      <div class="pfacts">${facts||'<div>No details on file.</div>'}</div>
      ${soc?`<div class="soc">${soc}</div>`:''}</div>
  </div>
  ${bio}
  ${mode==='d'?directed+acting:acting+directed}
  ${!p.acting.length&&!p.directed.length?'<div class="empty">No credits listed.</div>':''}`;
}
function vPreview(type,id){
  const p=prevCache[type+id];
  if(!p){loadPreview(type,id).then(()=>bgRender()).catch(()=>{if(route().r==='preview')$('#app').innerHTML='<div class="empty">Could not load this title.</div>'});
    return'<div class="empty">Loading…</div>'}
  const tv=type==='tv';
  // already in My List for sure (same TMDB id, or same title and year): show your own page instead
  const lib=libRouteFor(type,id,p.title,p.year);
  if(lib){setTimeout(()=>{if(route().r==='preview')location.replace(lib)},0);return'<div class="empty">Opening…</div>'}
  const inLib=tv?findLibShow(id,p.title,p.year):findLibMovie(id,p.title,p.year);
  const chips=[
    p.rating?`<span class="pill gold">★ ${esc(p.rating)}</span>`:'',
    p.year?`<span class="pill">${esc(p.year)}</span>`:'',
    p.seasons?`<span class="pill">${p.seasons} season${p.seasons>1?'s':''}</span>`:'',
    p.runtime?`<span class="pill">${fmtMin(p.runtime)}</span>`:'',
    ...p.genres.map(g=>`<span class="pill">${esc(g)}</span>`)
  ].join('');
  return `<div class="dt-hero">
    ${safeUrl(p.backdrop||p.poster)?`<img src="${safeSrc(p.backdrop||p.poster)}">`:`<div style="height:100%;background:var(--card2)"></div>`}
    <div class="fade"></div>
    <div class="top"><button class="iconbtn" onclick="history.back()">‹</button><span></span></div>
    <div class="dt-title"><h1>${esc(p.title)}</h1><div class="meta">${chips}</div></div>
  </div>
  <div class="dt-body">
    ${inLib?`<button class="cta sub" onclick="prevOpenLib(${jsa(type)},${+id||0})">Open in My List ✓</button>`
      :`<button class="cta" onclick="prevAdd(${jsa(type)},${+id||0})">+ Add to My List</button>`}
    ${p.trailer?`<a class="cta sub" style="margin-top:10px" href="https://www.youtube.com/watch?v=${encodeURIComponent(p.trailer)}" target="_blank" rel="noopener">▶ Watch trailer</a>`:''}
    ${p.overview?`<div class="set" style="margin-top:16px"><h3>About</h3><p>${esc(p.overview)}</p></div>`:''}
    ${castRow(p.cast)}
    ${relatedRow('p'+type+id,tv?'tv':'movie',()=>+id)}
    ${dirRow(p.dir)}
    ${collLine(p.coll)}
  </div>`;
}
window.prevAdd=async(type,id)=>{
  const p=prevCache[type+id];if(!p)return;
  if(type==='movie')await quickAddMovie(p.title,p.date,id);
  else await quickAddTv(p.title,id,p.date);
};
window.prevOpenLib=(type,id)=>{
  const p=prevCache[type+id];if(!p)return;
  if(type==='movie'){
    const m=findLibMovie(id,p.title,p.year);
    if(m)location.replace('#/movie/'+encodeURIComponent(m.id));
  }else{
    const s=findLibShow(id,p.title,p.year);
    if(s)location.replace('#/show/'+encodeURIComponent(s.id));
  }
};
