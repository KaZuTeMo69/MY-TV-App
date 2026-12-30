/* Watchlog · IndexedDB wrapper and app state (S), with save helpers */
/* ============ tiny IndexedDB ============ */
const DB = {
  db:null,
  open(){return new Promise((res,rej)=>{
    const r = indexedDB.open('watchlog',1);
    r.onupgradeneeded = e=>{
      const d = e.target.result;
      d.createObjectStore('kv');
    };
    r.onsuccess = e=>{DB.db=e.target.result;res()};
    r.onerror = rej;
  })},
  get(k){return new Promise(res=>{
    const t = DB.db.transaction('kv').objectStore('kv').get(k);
    t.onsuccess=()=>res(t.result); t.onerror=()=>res(null);
  })},
  // resolves true once the write is really stored (transaction complete), false if it failed
  set(k,v){return new Promise(res=>{
    try{
      const tx=DB.db.transaction('kv','readwrite');
      tx.objectStore('kv').put(v,k);
      tx.oncomplete=()=>res(true);
      tx.onerror=tx.onabort=()=>{saveFailed(tx.error);res(false)};
    }catch(e){saveFailed(e);res(false)}
  })}
};
// a failed save (usually storage full) is shown once a minute at most, with a way to back up
let _saveWarnAt=0;
function saveFailed(err){
  console.error('Watchlog: save failed',err);
  if(Date.now()-_saveWarnAt<60e3)return;
  _saveWarnAt=Date.now();
  try{toastAct("Couldn't save — storage may be full.",'Back up',()=>exportJSON())}catch(e){}
}

/* ============ state ============ */
let S = {
  shows:{},        // id -> {id,title,followed,favorite,userStatus,addedAt,archived}
  watched:{},      // showId -> {"s-e":{d,n}}
  movies:{},       // id -> {id,title,status,watchDate,releaseDate,runtime,rewatch}
  epRatings:[], movieRatings:{},
  tvm:{},          // tvdbId -> tvmaze show cache {mid,img,fan,status,premiered,genres,network,rating,eps:[{s,e,name,air}],epsAt}
  keys:{tmdb:'',omdb:''},
  prefs:{listView:'grid',name:'',region:'SA',services:[]},
  tmdbMeta:{},
  prov:{},   // 's<tvdbId>' | 'm<movieId>' -> {v:2,r:{SA|EG|AE:{link,p:[{n,l}]}}} watch providers per region
  tmdbPosters:{},  // '#'+movieId -> poster url (tmdbMeta is keyed the same way)
  colls:{},  // 'c<collectionId>' | 'u<universe slug>' -> titles of a collection/universe (see views/collection.js)
  loaded:false
};
const save = async ()=>{ for(const k of ['shows','watched','movies','epRatings','movieRatings','tvm','keys','tmdbPosters','prefs','tmdbMeta','prov','colls']) await DB.set(k,S[k]); };
const saveOne = k => DB.set(k,S[k]);
