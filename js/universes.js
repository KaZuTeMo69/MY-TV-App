/* Watchlog · Shared universes shown under Search → Sagas. Edit this list to add or remove one.
   keywords: TMDB keyword ids (numbers) or exact keyword names (text). Names are looked up on TMDB
   the first time, ignoring capitals, punctuation and anything in brackets; a name TMDB doesn't
   have is skipped, and a universe with nothing found is left out of the list.
   Plain trilogies and series need no entry: they come from your library by themselves. */
const UNIVERSES=[
  {slug:'mcu',name:'Marvel Cinematic Universe',keywords:[180547],includeTv:true},
  {slug:'dceu',name:'DC Extended Universe',keywords:['dc extended universe'],includeTv:true},
  {slug:'dcu',name:'DC Universe',keywords:['dc universe'],includeTv:true},
  {slug:'arrowverse',name:'Arrowverse',keywords:['arrowverse'],includeTv:true},
  {slug:'spider-man-sony',name:"Sony's Spider-Man Universe",keywords:["sony's spider-man universe",'sony spider-man universe'],includeTv:false},
  {slug:'x-men',name:'X-Men Universe',keywords:['x-men universe','x-men cinematic universe'],includeTv:true},
  {slug:'wizarding-world',name:'Wizarding World',keywords:['wizarding world'],includeTv:true},
  {slug:'star-wars',name:'Star Wars',keywords:['star wars','star wars universe'],includeTv:true},
  {slug:'star-trek',name:'Star Trek',keywords:['star trek','star trek universe'],includeTv:true},
  {slug:'middle-earth',name:'Middle-earth',keywords:['middle-earth','middle earth'],includeTv:true},
  {slug:'monsterverse',name:'MonsterVerse',keywords:['monsterverse'],includeTv:true},
  {slug:'conjuring',name:'The Conjuring Universe',keywords:['the conjuring universe','conjuring universe'],includeTv:true},
  {slug:'whoniverse',name:'Whoniverse',keywords:['whoniverse','doctor who universe'],includeTv:true},
  {slug:'walking-dead',name:'The Walking Dead Universe',keywords:['the walking dead universe','walking dead universe'],includeTv:true},
  {slug:'breaking-bad',name:'Breaking Bad Universe',keywords:['breaking bad universe'],includeTv:true},
  {slug:'westeros',name:'Westeros',keywords:['westeros','a song of ice and fire'],includeTv:true},
  {slug:'john-wick',name:'John Wick Universe',keywords:['john wick universe'],includeTv:true},
  {slug:'alien-predator',name:'Alien & Predator',keywords:['alien vs. predator','alien franchise','predator franchise'],includeTv:true},
  {slug:'jurassic',name:'Jurassic Universe',keywords:['jurassic universe','jurassic park franchise'],includeTv:true},
  {slug:'transformers',name:'Transformers',keywords:['transformers'],includeTv:true},
  {slug:'universal-monsters',name:'Universal Monsters',keywords:['universal monsters'],includeTv:false},
  {slug:'view-askewniverse',name:'View Askewniverse',keywords:['view askewniverse','askewniverse'],includeTv:true},
  {slug:'yrf-spy',name:'YRF Spy Universe',keywords:['yrf spy universe'],includeTv:false},
  {slug:'cop-universe',name:"Rohit Shetty's Cop Universe",keywords:['cop universe','rohit shetty cop universe'],includeTv:true},
  {slug:'lokesh',name:'Lokesh Cinematic Universe',keywords:['lokesh cinematic universe'],includeTv:false},
  {slug:'maddock',name:'Maddock Horror Comedy Universe',keywords:['maddock horror comedy universe','maddock supernatural universe'],includeTv:false},
  {slug:'one-chicago',name:'One Chicago',keywords:['one chicago','chicago franchise'],includeTv:true},
  {slug:'law-and-order',name:'Law & Order',keywords:['law & order','law & order franchise'],includeTv:true},
  {slug:'ncis',name:'NCIS',keywords:['ncis','ncis franchise'],includeTv:true},
  {slug:'power',name:'Power Universe',keywords:['power universe'],includeTv:true},
  {slug:'yellowstone',name:'Yellowstone Universe',keywords:['yellowstone universe','yellowstone franchise'],includeTv:true},
  {slug:'the-boys',name:'The Boys Universe',keywords:['the boys universe'],includeTv:true},
  {slug:'gundam',name:'Gundam',keywords:['gundam'],includeTv:true},
  {slug:'ultraman',name:'Ultraman',keywords:['ultraman'],includeTv:true}
];
