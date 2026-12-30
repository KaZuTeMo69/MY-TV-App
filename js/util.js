/* Watchlog · Shared helpers: escaping, toasts, local-time dates, show/episode state */
/* ============ helpers ============ */
const $ = s=>document.querySelector(s);
const esc = s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// only plain https:// addresses may become a link or image; anything else (javascript:, quotes…) gives ''
const safeUrl=u=>{u=String(u||'');return /^https:\/\/[^\s"<>\\`]+$/.test(u)?u:''};
// a URL ready to sit inside src="…" / href="…"
const safeSrc=u=>esc(safeUrl(u));
// a URL ready to sit inside CSS url('…') within a style="…" attribute
const cssUrl=u=>safeUrl(u).replace(/['()]/g,c=>'%'+c.charCodeAt(0).toString(16));
const toast = m=>{const t=$('#toast');t.textContent=m;t.classList.remove('act');t.classList.add('show');clearTimeout(t._h);t._h=setTimeout(()=>t.classList.remove('show'),2400)};
// toast with one tappable action, e.g. "S2 E5 ✓ · Also mark 4 earlier"
function toastAct(m,label,fn){
  const t=$('#toast');t.textContent=m+' ';
  const b=document.createElement('button');b.textContent=label;
  b.onclick=()=>{t.classList.remove('show','act');fn()};
  t.appendChild(b);t.classList.add('show','act');
  clearTimeout(t._h);t._h=setTimeout(()=>t.classList.remove('show','act'),5000);
}
// a value placed inside a double-quoted onclick="fn(...)" as a JS string literal
const jsa=v=>esc(JSON.stringify(String(v)));
const epKey=(s,e)=>`${s}-${e}`;
const watchedCount = id => Object.keys(S.watched[id]||{}).length;
// aired episodes TVmaze lists for a show, and how many of those you've watched. Watched entries with
// numbering TVmaze doesn't list (some TV Time imports) are ignored here so progress never overshoots.
const airedEps = id => (S.tvm[id]?.eps||[]).filter(e=>!epFuture(e));
const seenAired = id => {const w=S.watched[id]||{};return airedEps(id).filter(e=>w[epKey(e.s,e.e)]).length};
const lastWatch = id => Object.values(S.watched[id]||{}).reduce((a,x)=>x.d>a?x.d:a,'');
const fmtMin = m=>{if(!m)return'';const h=Math.floor(m/60);return h>=1?`${h}h ${m%60}m`:`${m}m`};
const _pad=n=>String(n).padStart(2,'0');
const _ymd=d=>`${d.getFullYear()}-${_pad(d.getMonth()+1)}-${_pad(d.getDate())}`;
// dates follow the phone's own clock/timezone, never UTC
const _today=()=>_ymd(new Date());
const _stamp=()=>{const d=new Date();return `${_ymd(d)} ${_pad(d.getHours())}:${_pad(d.getMinutes())}:${_pad(d.getSeconds())}`};
// "YYYY-MM-DD" is read as local midnight (new Date() would read it as UTC midnight)
function parseDay(ds){
  const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(ds||'');
  return m?new Date(+m[1],+m[2]-1,+m[3]):new Date(ds);
}
const _midnight=d=>new Date(d.getFullYear(),d.getMonth(),d.getDate());
// whole calendar days from today to ds (negative = in the past)
const daysTo=ds=>Math.round((_midnight(parseDay(ds))-_midnight(new Date()))/864e5);
const epFuture=e=>!!e.air && e.air>_today();  // live check, never trust a cached snapshot

function showState(sh){
  const tv=S.tvm[sh.id], wc=watchedCount(sh.id);
  if(sh.userStatus==='later') return 'onhold';
  if(sh.userStatus==='plan'&&!wc) return 'plan';
  const seen=tv&&tv.eps?seenAired(sh.id):0;
  if(tv&&tv.eps&&seen>0&&seen>=airedEps(sh.id).length){
    return tv.status==='Ended'?'completed':(nextEp(sh.id)?'watching':'uptodate');
  }
  if(sh.archived) return 'onhold';
  if(wc>0) return 'watching';
  return 'plan';
}
function nextEp(id){
  const tv=S.tvm[id]; if(!tv||!tv.eps) return null;
  const w=S.watched[id]||{};
  return tv.eps.find(e=>!epFuture(e) && !w[epKey(e.s,e.e)])||null;
}
function upcomingEp(id){
  const tv=S.tvm[id]; if(!tv||!tv.eps) return null;
  const up=tv.eps.find(e=>epFuture(e));
  if(!up) return null;
  return {...up,days:daysTo(up.air)};
}
const inDays=d=>d<=0?'today':d===1?'tomorrow':`in ${d}d`;
const agoDays=ds=>{const d=-daysTo(String(ds).slice(0,10));return d<=0?'today':d===1?'1d ago':`${d}d ago`};
const USTAT=[['all','All'],['watching','Watching'],['towatch','To watch'],['done','Done'],['uptodate','Up to date'],['later','Later'],['upcoming','Upcoming']];
function uniState(it){ // -> one of watching/towatch/done/uptodate/later/upcoming-included set
  if(it._t==='m'){
    const st=[];
    if(it.status==='watched')st.push('done');else st.push('towatch');
    if(it.status!=='watched'&&it.releaseDate&&it.releaseDate>=_today())st.push('upcoming');
    return st;
  }
  const s=showState(it), map={watching:'watching',plan:'towatch',completed:'done',uptodate:'uptodate',onhold:'later'};
  const st=[map[s]||'towatch'];
  if(upcomingEp(it.id))st.push('upcoming');
  return st;
}
function newEp(id){
  const nx=nextEp(id); if(!nx||!nx.air) return null;
  const age=-daysTo(nx.air);
  return age>=0&&age<=14?nx:null;
}
const MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
function fmtDate(ds){if(!ds)return'';const d=parseDay(String(ds).slice(0,10));if(isNaN(d))return'';
  const days=daysTo(_ymd(d));
  if(days>=0&&days<=7)return inDays(days);
  const s=`${MON[d.getMonth()]} ${d.getDate()}`;
  return d.getFullYear()===new Date().getFullYear()?s:`${s} ${d.getFullYear()}`}

/* ---- your ratings (1–5 stars) ----
   Ratings given in the app are stored by id (episode: sid, movie: '#'+id), so two titles with the
   same name never share one. TV Time exports ratings by title only; those are used as a fallback. */
const epRatingOf=(r,id,title)=>r.sid!=null?r.sid===id:r.show===title;
function epRatingMap(id){
  const t=S.shows[id]?.title,m={};
  S.epRatings.forEach(r=>{if(r.v!=null&&epRatingOf(r,id,t))m[epKey(r.s,r.e)]=r.v});
  return m;
}
const _sharedTitle=(list,x)=>list.some(o=>o.id!==x.id&&o.title===x.title);
function movieRating(m){
  const k='#'+m.id;
  return k in S.movieRatings?S.movieRatings[k]:(S.movieRatings[m.title]??null);
}
function setMovieRating(m,v){
  const k='#'+m.id,shared=_sharedTitle(Object.values(S.movies),m);
  // a title-keyed rating moves to this movie's own key, unless another movie still uses that title
  const legacy=S.movieRatings[m.title];
  if(!shared)delete S.movieRatings[m.title];
  if(v!=null)S.movieRatings[k]=v;
  else if(shared&&legacy!=null)S.movieRatings[k]=null; // hide the shared title rating for this movie only
  else delete S.movieRatings[k];
}
const starTxt=v=>v==null?'':'★'+v;
let _rateCb=null;
// bottom sheet with 5 stars; fn(value) gets 1–5, or null for "clear"
function openRate(title,cur,fn){
  _rateCb=fn;
  let el=$('#ratesheet');
  if(!el){el=document.createElement('div');el.id='ratesheet';el.className='sheet-bg';
    el.onclick=e=>{if(e.target===el)closeRate()};document.body.appendChild(el)}
  el.innerHTML=`<div class="sheet" role="dialog" aria-label="Rate ${esc(title)}">
    <div class="sheet-t">Rate ${esc(title)}</div>
    <div class="stars big">${[1,2,3,4,5].map(n=>`<button class="${cur>=n?'on':''}" onclick="pickRate(${n})" aria-label="${n} star${n>1?'s':''}">★</button>`).join('')}</div>
    <div class="btnrow" style="justify-content:center">${cur!=null?'<button class="btn" onclick="pickRate(null)">Clear rating</button>':''}
      <button class="btn" onclick="closeRate()">Cancel</button></div></div>`;
  el.classList.add('show');
}
window.closeRate=()=>{const el=$('#ratesheet');if(el)el.classList.remove('show');_rateCb=null};
window.pickRate=v=>{const f=_rateCb;closeRate();if(f)f(v)};
