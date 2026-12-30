/* Watchlog · Hash router, render loop and file drop/picker */
/* ============ router ============ */
function route(){
  const h=location.hash.slice(2)||'home';
  const i=h.indexOf('/');
  return i<0?{r:h,arg:''}:{r:h.slice(0,i),arg:h.slice(i+1)};
}
async function render(scroll=true){
  const {r,arg}=route();
  _bgPending=false;
  renderNav(r);
  const app=$('#app');
  if(r==='show'){app.innerHTML=await vShow(_dec(arg))}
  else if(r==='movie'){app.innerHTML=vMovie(_dec(arg))}
  // the link decides only tv-or-movie and a numeric id; nothing else from the URL reaches the page
  else if(r==='preview'){const [t,pid]=arg.split('/');app.innerHTML=vPreview(t==='tv'?'tv':'movie',+pid||0)}
  else if(r==='person'){const [pid,mode]=arg.split('/');app.innerHTML=vPerson(+pid,mode||'')}
  else if(r==='collection'){app.innerHTML=vColl('c'+(+arg||0))}
  else if(r==='universe'){app.innerHTML=vColl('u'+_dec(arg))}
  else if(r==='list'||r==='shows'||r==='movies'){app.innerHTML=vList()}
  else if(r==='search'){app.innerHTML=vSearch()}
  else if(r==='gear'){app.innerHTML=vSettings();bindDrop()}
  else if(r==='stats'){app.innerHTML=vStats()}
  else{app.innerHTML=vHome()}
  if(scroll)window.scrollTo(0,0);
}
const _dec=a=>{try{return decodeURIComponent(a||'')}catch(e){return a||''}};
// re-render for background jobs (artwork, episodes, providers…). While you're typing in a field, or
// pulling to refresh, it waits, so the keyboard doesn't close and the page doesn't jump.
let _bgPending=false;
function _typing(){
  const a=document.activeElement;
  return !!a&&/^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName)&&!!a.closest('#app');
}
function bgRender(){
  if(_typing()||_ptrBusy||_ptrD>0){_bgPending=true;return}
  _bgPending=false;render(false);
}
document.addEventListener('focusout',()=>setTimeout(()=>{if(_bgPending)bgRender()},0));
window.addEventListener('hashchange',()=>{
  const r=route().r;
  if(r==='show')openSeason=null;
  castOpen=false; if(r==='person')bioOpen=false;
  render();
});

function bindDrop(){
  const dz=$('#dz');if(!dz)return;
  ['dragover','dragenter'].forEach(e=>dz.addEventListener(e,ev=>{ev.preventDefault();dz.classList.add('over')}));
  ['dragleave','drop'].forEach(e=>dz.addEventListener(e,ev=>{ev.preventDefault();dz.classList.remove('over')}));
  dz.addEventListener('drop',ev=>handleFile(ev.dataTransfer.files[0]));
}
$('#filezip').addEventListener('change',e=>handleFile(e.target.files[0]));
function handleFile(f){
  if(!f)return;
  if(/\.zip$/i.test(f.name))importZip(f).catch(e=>toast('Import failed: '+e.message));
  else importJSON(f).catch(e=>toast('Import failed: '+e.message));
}
