/* Watchlog · TV Time zip import, JSON backup import/export, merge vs replace */
/* ---- everything imported is checked and tidied before it reaches the library ----
   Files can be old, hand-edited or not ours at all, so only known fields of the right type are kept. */
const BAD_KEYS=new Set(['__proto__','constructor','prototype']);
const ID_RE=/^[\w-]{1,80}$/;
const _str=(v,max=300)=>v==null?'':String(v).slice(0,max);
const _int=(v,d=0)=>{const n=parseInt(v,10);return isNaN(n)?d:n};
const _num=v=>{if(v==null||v==='')return null;const n=+v;return isNaN(n)?null:n};
const _day=v=>/^\d{4}-\d{2}-\d{2}/.test(v||'')?String(v).slice(0,10):null;
const _isObj=o=>!!o&&typeof o==='object';
// [key,value] pairs of an object (or of an array of {id,…}), minus keys that could tamper with objects
const _ent=o=>!_isObj(o)?[]:(Array.isArray(o)?o.map((x,i)=>[String(x?.id??i),x]):Object.entries(o))
  .filter(([k])=>!BAD_KEYS.has(k));
// short stable code for a title, so every title gets its own id, even with no Latin letters in it
function _h36(t){let h=0x811c9dc5;for(const c of String(t)){h^=c.codePointAt(0);h=Math.imul(h,0x01000193)>>>0}return h.toString(36)}
function xid(title){
  const slug=String(title).toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_+|_+$/g,'').slice(0,40);
  return `x_${slug?slug+'_':''}${_h36(title)}`;
}
function cleanTvm(t){
  if(!_isObj(t)||!(+t.mid>0))return null;
  const o={mid:+t.mid,img:safeUrl(t.img),imgBig:safeUrl(t.imgBig),status:_str(t.status,30),
    premiered:/^\d{4}$/.test(t.premiered||'')?t.premiered:'',
    genres:(Array.isArray(t.genres)?t.genres:[]).map(g=>_str(g,40)).slice(0,3),
    network:_str(t.network,80),rating:_num(t.rating),runtime:_num(t.runtime),summary:_str(t.summary,400)};
  if(Array.isArray(t.eps)){
    o.eps=t.eps.filter(_isObj).map(e=>({s:_int(e.s),e:_int(e.e),name:_str(e.name,200),air:_day(e.air)||'',img:safeUrl(e.img)}));
    o.epsAt=_num(t.epsAt)||0;
  }
  if(typeof t.trailer==='string')o.trailer=/^[\w-]{0,40}$/.test(t.trailer)?t.trailer:'';
  if(t.tmdbv===2&&+t.tmdbId>=0){o.tmdbId=+t.tmdbId;o.tmdbv=2}
  if(Array.isArray(t.cast)){
    o.cast=t.cast.filter(_isObj).slice(0,14).map(c=>({n:_str(c.n,100),c:_str(c.c,100),...(+c.pid>0?{pid:+c.pid}:{}),img:safeUrl(c.img)}));
    if(t.castv===2)o.castv=2;
  }
  return o;
}
function cleanPrefs(p){
  if(!_isObj(p))return undefined;
  const o={};
  if(typeof p.name==='string')o.name=p.name.trim().slice(0,30);
  if(REGIONS.some(r=>r[0]===p.region))o.region=p.region;
  if(Array.isArray(p.services))o.services=p.services.filter(x=>typeof x==='string').map(x=>x.slice(0,40)).slice(0,40);
  if(p.listView==='grid'||p.listView==='list')o.listView=p.listView;
  if(_isObj(p.linkPick)){o.linkPick={};for(const [k,v] of _ent(p.linkPick))if(typeof v==='string')o.linkPick[_str(k,40)]=_str(v,20)}
  for(const k of ['lastBackup','backupSnooze']){const d=_day(p[k]);if(d)o[k]=d}
  return o;
}
function cleanLib(inc){
  const idMap={},shows={};
  for(const [k,sh] of _ent(inc.shows)){
    if(!_isObj(sh))continue;
    const title=_str(sh.title).trim()||'Untitled';
    let id=_str(sh.id??k,200).trim();
    if(!ID_RE.test(id))id=xid(title+'|'+id); // odd ids get a safe one; their episodes follow below
    idMap[k]=id;
    shows[id]={id,title,followed:!!sh.followed,favorite:!!sh.favorite,
      userStatus:['plan','later'].includes(sh.userStatus)?sh.userStatus:null,
      addedAt:sh.addedAt?_str(sh.addedAt,40):null,archived:!!sh.archived};
  }
  const sidOf=k=>idMap[k]??(ID_RE.test(k)?k:null);
  const watched={};
  for(const [k,eps] of _ent(inc.watched)){
    const sid=sidOf(k);if(!sid)continue;
    const w={};
    for(const [ek,x] of _ent(eps))if(/^\d{1,4}-\d{1,5}$/.test(ek)&&_isObj(x))w[ek]={d:_str(x.d,40),n:Math.max(1,_int(x.n,1))};
    if(Object.keys(w).length)watched[sid]=w;
  }
  const movies={};
  for(const [k,m] of _ent(inc.movies)){
    if(!_isObj(m))continue;
    const id=_str(m.id??k,200).trim();if(!id||BAD_KEYS.has(id))continue;
    const o={id,title:_str(m.title).trim()||'Untitled',status:m.status==='watched'?'watched':'watchlist',
      watchDate:_day(m.watchDate),releaseDate:_day(m.releaseDate),runtime:_num(m.runtime),rewatch:Math.max(0,_int(m.rewatch,0))};
    if(m.favorite)o.favorite=true;
    if(+m.tmdbId>0)o.tmdbId=+m.tmdbId;
    if(Array.isArray(m.history))o.history=m.history.map(_day).filter(Boolean);
    movies[id]=o;
  }
  const epRatings=(Array.isArray(inc.epRatings)?inc.epRatings:[]).filter(_isObj).map(r=>{
    const o={show:_str(r.show).trim(),s:_int(r.s),e:_int(r.e),v:_num(r.v)};
    if(r.sid!=null){const sid=sidOf(String(r.sid));if(sid)o.sid=sid}
    return o;
  }).filter(r=>r.show||r.sid);
  const movieRatings={};
  for(const [k,v] of _ent(inc.movieRatings))movieRatings[_str(k)]=_num(v);
  let tvm;
  if(_isObj(inc.tvm)){
    tvm={};
    for(const [k,t] of _ent(inc.tvm)){
      if(k.startsWith('miss_')){if(ID_RE.test(k))tvm[k]=1;continue}
      const key=sidOf(k),c=key&&cleanTvm(t);
      if(c)tvm[key]=c;
    }
  }
  return {shows,watched,movies,epRatings,movieRatings,tvm,prefs:cleanPrefs(inc.prefs)};
}
/* ============ GDPR zip importer ============ */
async function importZip(file){
  toast('Reading archive…');
  const zip=await JSZip.loadAsync(file);
  const read=async n=>{const f=zip.file(new RegExp(n.replace('.','\\.')+'$'))[0];return f?Papa.parse(await f.async('string'),{header:true,skipEmptyLines:true}).data:[]};
  const uts=await read('user_tv_show_data.csv'), fol=await read('followed_tv_show.csv'),
        spc=await read('user_show_special_status.csv'), v2=await read('tracking-prod-records-v2.csv'),
        v1=await read('tracking-prod-records.csv'), rew=await read('rewatched_episode.csv'),
        er=await read('ratings-3-prod-episode_votes.csv'), mr=await read('ratings-live-votes.csv');
  if(!uts.length&&!v2.length){toast('No TV Time data found in this zip');return}
  const shows={},watched={},movies={};
  const put=(sid,t)=>{shows[sid]=shows[sid]||{id:sid,title:t,followed:false,favorite:false,userStatus:null,addedAt:null,archived:false};return shows[sid]};
  uts.forEach(r=>{if(!r.tv_show_id)return;const s=put(r.tv_show_id.trim(),(r.tv_show_name||'').trim());s.followed=r.is_followed==='1';s.favorite=r.is_favorited==='1'});
  fol.forEach(r=>{const s=shows[(r.tv_show_id||'').trim()];if(s){s.addedAt=r.created_at;s.archived=r.archived==='1'}});
  spc.forEach(r=>{const s=shows[(r.tv_show_id||'').trim()];if(s&&r.status==='for_later')s.userStatus='plan'});
  const n2i={};Object.values(shows).forEach(s=>n2i[s.title]=s.id);
  v2.forEach(r=>{
    const sn=(r.series_name||'').trim();if(!sn||r.season_number===''||r.episode_number==='')return;
    let sid=(r.s_id||'').trim()||n2i[sn];
    if(!sid){
      // reuse the id an earlier import gave this title, so importing again doesn't duplicate it
      const legacy='x_'+sn.toLowerCase().replace(/\W+/g,'_');
      sid=S.shows[legacy]?.title===sn?legacy:xid(sn);
      put(sid,sn);n2i[sn]=sid;
    }
    const k=epKey(+r.season_number,+r.episode_number);
    watched[sid]=watched[sid]||{};
    const ex=watched[sid][k];
    if(ex){ex.n++;if(r.created_at<ex.d)ex.d=r.created_at}
    else watched[sid][k]={d:r.created_at,n:(r.key||'').startsWith('rewatch')?2:1};
  });
  rew.forEach(r=>{const sid=n2i[(r.tv_show_name||'').trim()];if(!sid)return;const k=epKey(+r.episode_season_number,+r.episode_number);if(watched[sid]?.[k])watched[sid][k].n=Math.max(watched[sid][k].n,(+r.cpt||0)+1)});
  v1.forEach(r=>{
    const mn=(r.movie_name||'').trim();if(!mn)return;
    const id=r.uuid||mn;
    const m=movies[id]=movies[id]||{id,title:mn,status:null,watchDate:null,releaseDate:(r.release_date||'').slice(0,10)||null,runtime:+r.runtime||null,rewatch:0};
    if(r.type==='watch'){m.status='watched';m.watchDate=((r.watch_date||r.created_at)||'').slice(0,10)}
    else if(r.type==='towatch'&&m.status!=='watched')m.status='watchlist';
    else if(r.type==='rewatch_count')m.rewatch=+r.watch_count||0;
    if(+r.runtime>0)m.runtime=+r.runtime;
  });
  Object.keys(movies).forEach(k=>{if(!movies[k].status)delete movies[k]});
  const vv=k=>{const p=(k||'').split('-');const n=+p[p.length-1];return isNaN(n)?null:n};
  const epRatings=er.filter(r=>r.series_name).map(r=>({show:r.series_name,s:+r.season_number,e:+r.episode_number,v:vv(r.vote_key)}));
  const movieRatings={};mr.forEach(r=>{if(r.movie_name)movieRatings[r.movie_name.trim()]=vv(r.vote_key)});
  await applyImport({shows,watched,movies,epRatings,movieRatings},'Imported');
}
// ask before touching an existing library: merge (keep local changes) or replace everything
function importMode(){
  const nS=Object.keys(S.shows).length,nM=Object.keys(S.movies).length;
  if(!nS&&!nM)return'replace';
  if(confirm(`You already have ${nS} shows and ${nM} movies.\n\nOK = Merge: add what's in the file and keep everything you've marked here.\nCancel = other options.`))return'merge';
  if(confirm('Replace your whole library with this file? Anything not in the file will be lost.'))return'replace';
  return null;
}
async function applyImport(raw,verb){
  const inc=cleanLib(raw);
  const mode=importMode();
  if(!mode){toast('Import cancelled');return}
  if(mode==='replace'){
    Object.assign(S,{shows:inc.shows,watched:inc.watched||{},movies:inc.movies||{},
      epRatings:inc.epRatings||[],movieRatings:inc.movieRatings||{}});
    if(inc.tvm)S.tvm=inc.tvm;
    if(inc.prefs)S.prefs={...S.prefs,...inc.prefs};
  }else mergeLib(inc);
  S.loaded=true;
  await save();
  toast(`${verb} ${Object.keys(inc.shows).length} shows · ${Object.keys(inc.movies||{}).length} movies${mode==='merge'?' (merged)':''}`);
  location.hash='#/home';render();backgroundMatch();
}
function mergeLib(inc){
  for(const [id,sh] of Object.entries(inc.shows||{})){
    const ex=S.shows[id];
    if(!ex){S.shows[id]=sh;continue}
    ex.favorite=ex.favorite||sh.favorite;ex.followed=ex.followed||sh.followed;ex.addedAt=ex.addedAt||sh.addedAt;
  }
  for(const [sid,eps] of Object.entries(inc.watched||{})){
    const w=S.watched[sid]=S.watched[sid]||{};
    for(const [k,x] of Object.entries(eps)){
      if(!w[k])w[k]=x;else w[k].n=Math.max(w[k].n||1,x.n||1);
    }
  }
  for(const m of Object.values(inc.movies||{})){
    const t=m.title.toLowerCase(),y=_yr(m.releaseDate);
    const ex=S.movies[m.id]||Object.values(S.movies).find(x=>String(x.title||'').toLowerCase()===t&&(!y||!x.releaseDate||_yr(x.releaseDate)===y));
    if(!ex){S.movies[m.id]=m;continue}
    if(ex.status!=='watched'&&m.status==='watched')Object.assign(ex,{status:'watched',watchDate:m.watchDate,rewatch:m.rewatch||0});
    ex.favorite=ex.favorite||m.favorite;
  }
  const rk=r=>`${r.sid??r.show}|${r.s}|${r.e}`,seen=new Set(S.epRatings.map(rk));
  (inc.epRatings||[]).forEach(r=>{if(!seen.has(rk(r)))S.epRatings.push(r)});
  S.movieRatings={...(inc.movieRatings||{}),...S.movieRatings};
  for(const [k,v] of Object.entries(inc.tvm||{}))if(!S.tvm[k])S.tvm[k]=v;
}
async function importJSON(file){
  let j;
  try{j=JSON.parse(await file.text())}catch(e){toast('Not a valid backup file');return}
  if(!_isObj(j)||!_isObj(j.shows)){toast('Not a valid backup file');return}
  await applyImport({shows:j.shows,watched:j.watched||{},movies:j.movies||{},epRatings:j.epRatings||[],
    movieRatings:j.movieRatings||{},tvm:j.tvm,prefs:j.prefs},'Loaded');
}
async function exportJSON(){
  const name=`watchlog-backup-${_today()}.json`;
  const blob=new Blob([JSON.stringify({version:1,exportedAt:new Date().toISOString(),
    shows:S.shows,watched:S.watched,movies:S.movies,epRatings:S.epRatings,movieRatings:S.movieRatings,tvm:S.tvm,prefs:S.prefs})],{type:'application/json'});
  // the installed app on iPhone can't download files, so offer the share sheet (Save to Files) there
  const file=typeof File==='function'?new File([blob],name,{type:'application/json'}):null;
  if(isInstalled()&&file&&navigator.canShare?.({files:[file]})){
    try{await navigator.share({files:[file],title:'Watchlog backup'})}
    catch(e){if(e.name==='AbortError')return;toast('Could not share the backup');return}
  }else{
    const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),30e3);
  }
  S.prefs.lastBackup=_today();S.prefs.backupSnooze='';await saveOne('prefs');
  toast('Backup saved');render(false);
}
// Home shows a reminder when the last backup is 14+ days old (or never), unless snoozed
const BACKUP_EVERY=14;
function backupDue(){
  if(!Object.keys(S.shows).length&&!Object.keys(S.movies).length)return false;
  if(S.prefs.backupSnooze&&daysTo(S.prefs.backupSnooze)>0)return false;
  return !S.prefs.lastBackup||-daysTo(S.prefs.lastBackup)>=BACKUP_EVERY;
}
const lastBackupTxt=()=>S.prefs.lastBackup?agoDays(S.prefs.lastBackup):'never';
window.snoozeBackup=async()=>{
  const d=new Date();d.setDate(d.getDate()+3);
  S.prefs.backupSnooze=_ymd(d);await saveOne('prefs');render(false);
};
