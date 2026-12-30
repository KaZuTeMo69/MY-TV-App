/* Watchlog · Library lookups by TMDB id and adding titles from Search / previews */
/* ---- is this TMDB title already in the library? (by id; title+year only when no id is known) ----
   strict: a title match also needs both years known and equal. Used where a match moves you to
   another page by itself, so a same-name title can never send you to the wrong one. */
const _yr=ds=>String(ds||'').slice(0,4);
const _yrOk=(a,b,strict)=>strict?(!!a&&!!b&&a===b):(!a||!b||a===b);
function findLibMovie(tmdbId,title,year,strict){
  const t=String(title||'').toLowerCase();
  return Object.values(S.movies).find(m=>{
    const mid=movieTmdbId(m);
    if(mid)return mid===+tmdbId;
    if(String(m.title||'').toLowerCase()!==t)return false;
    return _yrOk(year,_yr(m.releaseDate),strict);
  })||null;
}
function findLibShow(tmdbId,title,year,strict){
  const t=String(title||'').toLowerCase();
  return Object.values(S.shows).find(s=>{
    const tv=S.tvm[s.id];
    if(tv?.tmdbv===2&&tv.tmdbId)return tv.tmdbId===+tmdbId;
    if(String(s.title||'').toLowerCase()!==t)return false;
    return _yrOk(year,tv?.premiered||'',strict);
  })||null;
}
// '#/show/<id>' or '#/movie/<id>' when this TMDB title is surely in My List, else null
function libRouteFor(type,tmdbId,title,year){
  if(type==='tv'){const s=findLibShow(tmdbId,title,year,true);return s?'#/show/'+encodeURIComponent(s.id):null}
  const m=findLibMovie(tmdbId,title,year,true);return m?'#/movie/'+encodeURIComponent(m.id):null;
}
// open a library page; from a preview it replaces the preview, so Back doesn't land on it again
function goLib(hash){if(route().r==='preview')location.replace(hash);else location.hash=hash}
// a search/suggestion row (TMDB or TVmaze shape) -> library item or null
function libMatch(x){
  if(x._src==='tvm')return findLibShow(0,x.name,_yr(x.premiered));
  return x.media_type==='tv'||x._type==='tv'?findLibShow(x.id,x.name,_yr(x.first_air_date))
    :findLibMovie(x.id,x.title,_yr(x.release_date));
}

async function quickAddMovie(title,rel,tmdbId){
  const ex=findLibMovie(tmdbId,title,_yr(rel));
  if(ex){goLib('#/movie/'+encodeURIComponent(ex.id));return}
  const id='tmdb_'+tmdbId;
  S.movies[id]={id,title,tmdbId:+tmdbId,status:'watchlist',watchDate:null,releaseDate:(rel||'').slice(0,10)||null,runtime:null,rewatch:0};
  await saveOne('movies');toast(`${title} → watchlist`);
  if(S.keys.tmdb)tmdbMovieMeta(S.movies[id]);
  if(route().r==='preview')goLib('#/movie/'+encodeURIComponent(id));
}
async function quickAddTv(name,tmdbId,firstAir){
  const ex=findLibShow(tmdbId,name,_yr(firstAir));
  if(ex){goLib('#/show/'+encodeURIComponent(ex.id));return}
  let tvdb=0,mid=0;
  try{const j=await tmdbFetch(`/tv/${tmdbId}/external_ids`);tvdb=j.tvdb_id||0}catch(e){}
  if(!tvdb){ // fallback via tvmaze name search; shows TVDB doesn't know get an 'm_<tvmazeId>' id
    try{const r=await fetch(`${TVM}/singlesearch/shows?q=${encodeURIComponent(name)}`);
      if(r.ok){const j=await r.json();mid=j.id;tvdb=j.externals?.thetvdb||('m_'+j.id)}}catch(e){}
  }
  if(!tvdb){toast('Could not match this show');return}
  await addShow({tvdb,name,mid,tmdbId});
}

window.addShow=async p=>{
  const id=''+p.tvdb;
  // already in the library under this id (e.g. Search spelled the title differently): keep your
  // favorite, status and episodes as they are, and just open it
  const old=S.shows[id];
  if(old){
    if(p.tmdbId&&S.tvm[id]&&!S.tvm[id].tmdbId){S.tvm[id].tmdbId=+p.tmdbId;S.tvm[id].tmdbv=2;await saveOne('tvm')}
    toast(`${old.title} is already in My List`);goLib('#/show/'+encodeURIComponent(id));return;
  }
  S.shows[id]={id,title:p.name,followed:true,favorite:false,userStatus:'plan',addedAt:new Date().toISOString(),archived:false};
  // show data cached from before (kept by a replace-import, say) is reused, never thrown away
  const cached=S.tvm[id]?.mid?S.tvm[id]:null;
  let full=null;
  if(!cached){
    full=await tvmLookup(id);
    // TVmaze may not know this TVDB id: fall back to its TVmaze id, then to a name search
    try{
      if(!full&&!p.mid){const r=await fetch(`${TVM}/singlesearch/shows?q=${encodeURIComponent(p.name)}`);if(r.ok)p.mid=(await r.json()).id}
      if(!full&&p.mid){const r=await fetch(`${TVM}/shows/${p.mid}`);if(r.ok)full=normTvm(await r.json())}
    }catch(e){}
  }
  // no placeholder on failure: leaving S.tvm empty lets the background matcher retry later
  if(full){if(p.tmdbId){full.tmdbId=+p.tmdbId;full.tmdbv=2}S.tvm[id]=full}
  else if(!cached)delete S.tvm[id];
  delete S.tvm['miss_'+id];
  const ok=!!S.tvm[id];
  await save();toast(ok?`${p.name} added`:`${p.name} added · episodes will load once it's matched`);
  goLib('#/show/'+encodeURIComponent(id));
};
