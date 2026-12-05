(function(){
var $=function(i){return document.getElementById(i)},E=DR70.esc,SEG={intro:18000,announce:10000,result:14000,final:18000};
var S=null,off=0,joined=false,voter=DR70.voter(),my={},lastKey='',pollT=null,spoken={},songA=[new Audio(),new Audio()],cur=0,host=new Audio(),prel={};
var myV=((document.currentScript&&document.currentScript.src||'').match(/[?&]v=([^&]+)/)||[])[1]||'',pendingReload=false,lastType='';
var DEF='/img/show-default-artist.png',LOGO='/img/show-logo.webp';
songA.forEach(function(a){a.preload='auto';a._wait=false;a._seekAt=0;
  ['waiting','stalled'].forEach(function(ev){a.addEventListener(ev,function(){a._wait=true})});
  ['playing','canplay','canplaythrough','seeked'].forEach(function(ev){a.addEventListener(ev,function(){a._wait=false})});
  a.addEventListener('timeupdate',function(){if(a.readyState>=3)a._wait=false})});
// Gentle sync: ignore small drift, nudge playbackRate for medium drift, rare hard seek only for big drift and never while buffering.
function syncMedia(m,exp){
  if(!m||m._wait||m.readyState<3)return;
  var d=m.currentTime-exp,ad=Math.abs(d),nudging=m.playbackRate!==1;
  if(ad>8){
    var t=Date.now();if(t-(m._seekAt||0)<20000)return;
    m._seekAt=t;try{m.playbackRate=1;m.currentTime=exp}catch(e){}return;
  }
  if(ad>=3||(nudging&&ad>=0.5)){var r=d<0?1.05:0.95;if(m.playbackRate!==r)try{m.playbackRate=r}catch(e){}return}
  if(nudging)try{m.playbackRate=1}catch(e){}
}
function now(){return Date.now()+off}
function img(src){var el=$('stage-img');if(el.getAttribute('data-src')===src)return;el.setAttribute('data-src',src);el.onerror=function(){el.onerror=null;el.src=DEF};el.src=src}
function photo(it){return it&&it.photo?'/api/show/photo/'+(it.media_id||it.sub_id):DEF}
function stopVid(){var v=$('stage-vid');if(!v)return;if(!v.hasAttribute('src')&&!v.hasAttribute('data-id')&&v.hidden)return;try{v.pause()}catch(e){}v.removeAttribute('src');try{v.load()}catch(e){}v.removeAttribute('data-id');v.hidden=true}
function syncVid(it,elapsedMs){
  var v=$('stage-vid');if(!v||!it||!it.video){stopVid();return}
  var src='/api/show/video/'+(it.media_id||it.sub_id),poster=photo(it);
  if(v.getAttribute('data-id')!==String(it.sub_id)){v.setAttribute('data-id',it.sub_id);v._seekAt=0;v._wait=false;v.playbackRate=1;v.poster=poster;v.src=src;v.addEventListener('waiting',function(){v._wait=true});v.addEventListener('playing',function(){v._wait=false});v.addEventListener('stalled',function(){v._wait=true});v.muted=true;v.playsInline=true;v.onerror=function(){stopVid()}}
  v.hidden=false;
  var go=function(){try{if(Math.abs(v.currentTime-elapsedMs/1000)>3){v.currentTime=elapsedMs/1000;v._seekAt=Date.now()}}catch(e){}v.play().catch(function(){})};
  if(v.readyState>=1)go();else v.addEventListener('loadedmetadata',function f(){v.removeEventListener('loadedmetadata',f);go()});
}
function tierName(t,it){if(it&&it.filler)return 'From your host';return t==='super'?'Super Cut the Line':t==='cut'?'Cut the Line':'Free queue'}
function band(avg,n){if(!n)return 'none';var v=Math.min(10,Math.max(1,Math.round(avg*2)/2));return String(v).replace('.','_')}
function resultLine(avg,n){if(!n)return 'No votes came in on that one, but thanks for sharing it with us.';var v=Math.min(10,Math.max(1,Math.round(avg*2)/2));return 'The crowd gave that one '+(v>=8&&v<9?'an ':'a ')+(v%1?Math.floor(v)+' and a half':v)+' out of ten. Nice job!'}
async function poll(){
  var t0=Date.now();
  try{var r=await fetch('/api/show/state?v='+encodeURIComponent(voter),{cache:'no-store'}),j=await r.json(),t1=Date.now();off=j.now-(t0+t1)/2;S=j;if(j.my)Object.assign(my,j.my);
    if(j.show_name){document.querySelectorAll('[data-showname]').forEach(function(e){e.textContent=j.show_name});}
    if(j.tagline){document.querySelectorAll('[data-tagline]').forEach(function(e){e.textContent=j.tagline});}
    renderStatic();}catch(e){}
  clearTimeout(pollT);var d=8000;if(S){var ms=S.show?S.show.start_ms-now():1e9;if(S.phase==='live')d=3000;else if(ms>0&&ms<90000)d=3000;else d=15000}
  if(DR70.rt&&Date.now()-DR70.rt.fresh<9000)d=20000;
  pollT=setTimeout(poll,d);
}
if(DR70.rt)DR70.rt.on('state',function(m){var j=m.d;if(!j)return;var o=m.now-Date.now();off=S?off*0.8+o*0.2:o;S=j;
  if(j.show_name)document.querySelectorAll('[data-showname]').forEach(function(e){e.textContent=j.show_name});
  if(j.tagline)document.querySelectorAll('[data-tagline]').forEach(function(e){e.textContent=j.tagline});renderStatic()});
var LW={c0:0,cur:-1};function lineWin(){document.querySelectorAll('#lineup li').forEach(function(li,i){var c=(i===LW.cur)?'cur':'';if(li.className!==c)li.className=c;var d=(i>=LW.c0)?'':'none';if(li.style.display!==d)li.style.display=d;var n=li.querySelector('.n');if(n){var t=String(i-LW.c0+1);if(n.textContent!==t)n.textContent=t}})}

function spotSponsor(S,sg,it){
  var list=(S&&S.sponsors||[]).filter(function(x){return x&&x.id});
  if(!list.length||!sg||sg.type!=='announce'||!it)return null;
  if(!(it.spot||((sg.i+1)%5===0)))return null;
  var n=Math.max(1,Math.floor((sg.i+1)/5));
  return list[(n-1)%list.length];
}
function hideSponsorMedia(){
  var box=$('sponsor-media');if(!box)return;
  var img=$('sponsor-media-img'),vid=$('sponsor-media-vid');
  if(vid){try{vid.pause();vid.removeAttribute('src');vid.load()}catch(e){} vid.hidden=true;}
  if(img){img.removeAttribute('src');img.hidden=true;}
  box.hidden=true;box._sid='';
}
function showSponsorMedia(sp){
  var box=$('sponsor-media');if(!box||!sp||!sp.media||!sp.media.url){hideSponsorMedia();return;}
  var img=$('sponsor-media-img'),vid=$('sponsor-media-vid'),nm=$('sponsor-media-name');
  var url=sp.media.url,kind=sp.media.kind||'logo',sid=String(sp.id||'')+':'+kind+':'+url;
  if(nm)nm.textContent=sp.name||'';
  if(box._sid===sid){box.hidden=false;if(vid&&!vid.hidden&&vid.paused)vid.play().catch(function(){});return;}
  box._sid=sid;box.hidden=false;
  if(kind==='video'){
    if(img)img.hidden=true;
    if(vid){vid.hidden=false;vid.muted=true;vid.playsInline=true;vid.loop=true;vid.src=url;vid.play().catch(function(){});}
  }else{
    if(vid){try{vid.pause();vid.removeAttribute('src');vid.load()}catch(e){} vid.hidden=true;}
    if(img){img.hidden=false;img.alt=sp.name||'Sponsor';img.src=url;}
  }
}
function renderStatic(){
  if(!S)return;
  var live=S.phase==='live',sh=S.show;
  $('lbl-time').textContent=S.show_label;var he=$('lbl-end');if(he)he.textContent=S.end_label;
  var oa=$('onair');if(oa){oa.className='onair'+(live?' on':'');$('onair-t').textContent=live?'LIVE ON AIR':'OFF AIR'}
  setListen();setTodayStats();syncRadioListen();
  var lock=$('lbl-lock');if(lock)lock.textContent=S.lock_min;
  var jw=$('join-wrap');if(jw)jw.style.display='none';if(live)tryAuto();else{soundBlocked=false;syncSoundUI()}if(live)syncSoundUI();
  $('up-wrap').style.display=live?'none':'block';
  $('live-wrap').style.display=live?'block':'none';
  // lineup list
  var L=$('lineup');
  if(sh){var list=uniqueSubs(sh.items),h='';list.forEach(function(it,i){h+='<li data-sub="'+E(it.sub_id)+'"><span class="n">'+(i+1)+'</span><span class="who"><b>'+E(it.title)+'</b> <i>'+E(it.artist)+'</i>'+(it.explicit?' <em class="xp">E</em>':'')+'</span><span class="tg">'+(it.extra?'Extra song':tierName(it.tier,it))+'</span><span class="sc" id="sc'+i+'"></span></li>'});if(L._h!==h){L._h=h;L.innerHTML=h;}lineWin();$('lineup-wrap').style.display='block';$('lineup-title').textContent=live?"Tonight's songs":"Tonight's lineup (still open, submit now)"}
  else{$('lineup-wrap').style.display='none'}
  // queue preview (no locked show)
  var q=$('queue');if(!sh&&S.queue&&S.queue.length){var qh=S.queue.slice(0,12).map(function(x,i){return '<li><span class="n">'+(i+1)+'</span><span class="who"><b>'+E(x.title)+'</b> <i>'+E(x.artist)+'</i>'+(x.explicit?' <em class="xp">E</em>':'')+'</span><span class="tg">'+(x.extra?'Extra song':tierName(x.tier))+'</span></li>'}).join('');if(q._h!==qh){q._h=qh;q.innerHTML=qh;}$('queue-wrap').style.display='block'}else $('queue-wrap').style.display='none';
  $('qcount').textContent=S.queue_n||0;
  var spBox=$('onair-sponsors');
  if(spBox){
    var names=(S.sponsors||[]).map(function(x){if(!x||!x.name)return '';return x.credit?x.name+' — '+x.credit:x.name}).filter(Boolean);
    if(names.length){var html='<b>Brought to you by</b> '+names.map(E).join(' · ');if(spBox._h!==html){spBox._h=html;spBox.innerHTML=html;}if(spBox.style.display!=='block')spBox.style.display='block';}
    else if(spBox.style.display!=='none'){spBox._h='';spBox.innerHTML='';spBox.style.display='none';}
  }
  // leaderboard
  var lb=S.leaderboard;if(lb&&lb.length&&(S.phase!=='live'||(sh&&now()-sh.start_ms>=sh.final_off))){
    $('board').innerHTML=lb.map(function(r){return '<li><span class="n">'+r.rank+'</span><span class="who"><b>'+E(r.title)+'</b> <i>'+E(r.artist)+'</i></span><span class="sc">'+(r.n?r.avg.toFixed(1)+' <small>('+r.n+')</small>':'no votes')+'</span></li>'}).join('');
    $('board-wrap').style.display='block';$('board-title').textContent=S.phase==='live'?"Tonight's leaderboard":'Last show leaderboard';
    $('winner').innerHTML=S.winner?'🏆 Winner: <b>'+E(S.winner.title)+'</b> by '+E(S.winner.artist)+' ('+S.winner.avg.toFixed(1)+')':'';
  }else $('board-wrap').style.display='none';
  if(S.phase==='live'&&sh){uniqueSubs(sh.items).forEach(function(it,i){var t=sh.tally&&sh.tally[it.sub_id],e=$('sc'+i);if(e&&t&&(t.n||now()>=sh.start_ms+it.r_off))e.textContent=t.n?t.avg.toFixed(1)+' ('+t.n+')':'–'})}
}
function segAt(sh,rel){
  if(rel<SEG.intro)return {type:'intro',i:-1,t0:0};
  if(rel>=sh.final_off)return {type:'final',i:-1,t0:sh.final_off};
  for(var i=0;i<sh.items.length;i++){var it=sh.items[i];
    if(rel>=it.a_off&&rel<it.s_off)return {type:'announce',i:i,t0:it.a_off};
    if(rel>=it.s_off&&rel<it.r_off)return {type:'song',i:i,t0:it.s_off};
    if(rel>=it.r_off&&rel<it.r_off+SEG.result)return {type:'result',i:i,t0:it.r_off};}
  return rel<sh.final_off?{type:'gap',i:-1,t0:rel}:{type:'final',i:-1,t0:sh.final_off};
}
function playHost(src,elapsed){
  if(!joined||!src)return;if(elapsed>60000)return;var off=elapsed>1500?elapsed/1000:0;
  host.pause();host.src=src;applyMute();if(off){host.addEventListener('loadedmetadata',function f(){host.removeEventListener('loadedmetadata',f);if(host.duration&&off<host.duration-0.3){try{host.currentTime=off}catch(e){}}else{host.pause()}})}else{host.currentTime=0}host.play().catch(function(){});
}
function playKey(it){return String(it.sub_id||'')+'@'+String(it.a_off||0)}
function isReplayItem(sh,it){if(!it||it.filler||!sh||!sh.items)return false;for(var i=0;i<sh.items.length;i++){var x=sh.items[i];if(x.filler||x.sub_id!==it.sub_id)continue;return (Number(x.a_off)||0)!==(Number(it.a_off)||0)}return false}
function uniqueSubs(items){var out=[],seen={};(items||[]).forEach(function(it){if(!it||it.filler||!it.sub_id||seen[it.sub_id])return;seen[it.sub_id]=1;out.push(it)});return out}
function loadSong(i,elapsedMs){
  var it=S.show.items[i],a=songA[cur%2],key=playKey(it);
  var src='/api/show/audio/'+(it.media_id||it.sub_id);
  if(a.getAttribute('data-started')===key)return; // once per play slot; same song can play again later in the loop
  a.setAttribute('data-started',key);a._wait=false;a._seekAt=0;
  if(a.getAttribute('data-id')!==key){a.setAttribute('data-id',key);a.src=src}
  try{a.playbackRate=1}catch(e){}
  var go=function(){try{if(Math.abs(a.currentTime-elapsedMs/1000)>2)a.currentTime=elapsedMs/1000}catch(e){}applyMute();a.play().catch(function(){})};
  if(a.readyState>=1)go();else a.addEventListener('loadedmetadata',function f(){a.removeEventListener('loadedmetadata',f);go()});
}
function preloadNext(i){
  var n=S.show.items[i+1];if(!n)return;var key=playKey(n);if(prel[key])return;
  var b=songA[(cur+1)%2];if(b.getAttribute('data-id')===key)return;
  if(!b.paused&&!b.ended)return; // never disturb an element that is still playing
  prel[key]=1;b.preload='auto';b.setAttribute('data-id',key);b.removeAttribute('data-started');b._wait=false;b.src='/api/show/audio/'+(n.media_id||n.sub_id);
}
function tick(){
  if(pendingReload&&(!joined||!S||S.phase!=='live'))return location.reload();
  if(!S)return;
  var sh=S.show;
  if(S.phase==='upcoming'&&sh){var ms=sh.start_ms-now();$('count').textContent=ms>0?cd(ms):'Starting…';if(ms<=0){poll()}}
  else if(S.phase!=='live'){var ns=S.next_start_ms;$('count').textContent=ns?cd(ns-now()):'—';$('count-label').textContent=ns?'Next show in':''}
  if(S.phase==='upcoming'&&sh)$('count-label').textContent='Show starts in';
  (function(){var w=$('nextcd');if(!w)return;var t=null,l='Next show in';if(S.phase==='upcoming'&&sh){var ms=sh.start_ms-now();t=ms>0?cd(ms):'Starting…';l='Show starts in'}else if(S.phase!=='live'&&S.next_start_ms){t=cd(S.next_start_ms-now())}if(t===null){if(w.style.display!=='none')w.style.display='none';return}if(w.style.display!=='inline-flex')w.style.display='inline-flex';var a=$('nextcd-t'),b=$('nextcd-l');if(a.textContent!==t)a.textContent=t;if(b.textContent!==l)b.textContent=l})();
  if(S.phase!=='live'||!sh){return}
  var rel=now()-sh.start_ms;if(rel>sh.dur_ms){poll();return}
  var sg=segAt(sh,rel);lastType=sg.type;if(pendingReload&&(!joined||sg.type==='gap'||sg.type==='result'))return location.reload();
  var key=sg.type+':'+(sg.i>=0&&sh.items[sg.i]?sh.items[sg.i].sub_id:sg.i),it=sg.i>=0?sh.items[sg.i]:null,el=rel-sg.t0;
  var nextIt=null;
  if(sg.type==='intro'&&sh.items.length)nextIt=sh.items[0];
  // stage
  var segLabel={gap:'Next song coming up',intro:'Welcome',announce:'Up next',song:'Now playing',result:'Results',final:'That\'s the show'}[sg.type];
  $('stage-seg').textContent=segLabel;
  var showArtist=(sg.type==='announce'||sg.type==='song')&&it;
  img(showArtist?photo(it):LOGO);
  if(sg.type==='song'&&it&&it.video)syncVid(it,el);else stopVid();
  var spNow=spotSponsor(S,sg,it); if(spNow&&spNow.media)showSponsorMedia(spNow); else hideSponsorMedia();
  $('stage').className='stage '+sg.type;
  $('stage-name').textContent=showArtist?it.artist:(sg.type==='result'&&it?it.artist:'');
  $('stage-title').textContent=showArtist?it.title:(sg.type==='result'&&it?it.title:'');
  $('stage-badges').innerHTML=(showArtist&&it.explicit?'<span class="xbadge">EXPLICIT</span>':'')+(showArtist?'<span class="tbadge">'+(it.extra?'Extra song':tierName(it.tier,it))+'</span>':'');
  var radioEl=$('stage-radio'), submitted=sg.type==='song'&&it&&!it.filler&&!!(window.DR70&&DR70.radioLive);
  if(radioEl){radioEl.hidden=!submitted;radioEl.textContent=submitted?'Your song is playing LIVE on the radio now':'';}
  // caption + vote
  var cap='';
  if(sg.type==='intro')cap=sh.intro_text;else if(sg.type==='announce')cap=it.announce;else if(sg.type==='final')cap=sh.final_text;else if(sg.type==='gap')cap='Stay tuned: more songs coming up. Submit yours any time!';
  else if(sg.type==='result'){var t=sh.tally&&sh.tally[it.sub_id]||{n:0,avg:0};cap=el<3500?'Counting the votes…':resultLine(t.avg,t.n)}
  $('caption').textContent=cap;
  var replay=it&&!it.filler&&isReplayItem(sh,it),inSong=sg.type==='song'&&el<it.dur_ms+1000&&!!it,canVote=inSong&&!replay,vb=$('vote-box');
  vb.className=canVote?'on':'';
  if(it){var t=sh.tally&&sh.tally[it.sub_id]||{n:0,avg:0,hist:[]};
    $('vote-avg').textContent=t.n?t.avg.toFixed(1):'–';$('vote-n').textContent=t.n+' vote'+(t.n===1?'':'s');
    var mx=Math.max.apply(null,(t.hist||[]).concat([1]));$('vote-hist').innerHTML=(t.hist||[]).map(function(c){return '<i style="height:'+Math.round(4+36*c/mx)+'px"></i>'}).join('');
    var btns=$('vote-btns');if(btns)btns.style.display=replay?'none':'grid';
    var m=it&&my[playKey(it)];document.querySelectorAll('#vote-btns button').forEach(function(b){b.disabled=!canVote;b.className=(+b.dataset.s===m)?'sel':''});
    $('vote-msg').textContent=replay?'Replay — Top 5 votes were counted on its first play.':(canVote?(m?'You voted '+m+'. You can change it until the song ends.':'Tap a number to vote: 1 is low, 10 is fire.'):'');
  }
  // progress
  var dur=sg.type==='gap'?5000:sg.type==='song'?it.dur_ms:sg.type==='intro'?SEG.intro:sg.type==='announce'?SEG.announce:sg.type==='result'?SEG.result:SEG.final;
  $('stage-bar').style.width=Math.min(100,100*el/dur)+'%';
  $('stage-time').textContent=inSong?DR70.fmt(el/1000)+' / '+DR70.fmt(dur/1000):'';
  // list highlight
  LW.c0=0;LW.cur=-1;if(it&&!it.filler&&sh){var list=uniqueSubs(sh.items);for(var ui=0;ui<list.length;ui++){if(list[ui].sub_id===it.sub_id){LW.cur=ui;break}}}lineWin();
  // audio
  if(key!==lastKey){
    var prev=lastKey;lastKey=key;
    if(sg.type==='intro')playHost('/show/host/intro_'+sh.intro_v+'.mp3',el);
    else if(sg.type==='announce'){if(it.clip)playHost('/api/show/tts/'+(it.clip_id||it.sub_id),el)}
    else if(sg.type==='final')playHost('/show/host/final_'+sh.final_v+'.mp3',el);
    else if(sg.type==='song'){host.pause();if(joined){cur=(cur+(songA[cur%2].getAttribute('data-id')===it.sub_id?0:(songA[(cur+1)%2].getAttribute('data-id')===it.sub_id?1:0)));loadSong(sg.i,el)}}
    if(sg.type!=='song'){songA.forEach(function(a){if(!a.paused&&sg.type!=='announce')a.pause()})}
    if(sg.type==='announce')preloadNext(sg.i-1<0?-1:sg.i-1);
    spoken.res=0;
    if(sg.type==='result'){poll()}
  }
  if(sg.type==='announce'&&!prel[playKey(it)])preloadNext(sg.i-1);
  if(sg.type==='result'&&el>=3500&&!spoken.res){spoken.res=1;var t2=sh.tally&&sh.tally[it.sub_id]||{n:0,avg:0};playHost('/show/host/result_'+band(t2.avg,t2.n)+'.mp3',el-3500)}
  if(sg.type==='song'&&joined){var a=songA[cur%2];if(a.paused&&!a.ended&&!a._wait&&el<it.dur_ms-500&&a.readyState>=2){applyMute();a.play().catch(function(){})}
    syncMedia(a,el/1000)}
  if(sg.type==='song'&&it&&it.video){var v=$('stage-vid');if(v&&!v.hidden&&v.readyState>=2){syncMedia(v,el/1000);if(v.paused&&!v.ended&&!v._wait)v.play().catch(function(){})}}
}
function cd(ms){if(ms<0)ms=0;var s=Math.floor(ms/1000),d=Math.floor(s/86400),h=Math.floor(s%86400/3600),m=Math.floor(s%3600/60);s%=60;return (d?d+'d ':'')+(h||d?h+'h ':'')+m+'m '+String(s).padStart(2,'0')+'s'}
var SILENT='data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=',soundBlocked=false,autoTried=false;
function applyMute(){[host].concat(songA).forEach(function(a){try{a.muted=!!soundBlocked}catch(e){}})}
function syncSoundUI(){
  var b=$('sound-ban'),show=!!(S&&S.phase==='live'&&soundBlocked);
  if(b){
    b.hidden=!show;
    if(show){var h=b.offsetHeight;document.body.style.setProperty('--sound-ban-h',(h||56)+'px')}
    else document.body.style.removeProperty('--sound-ban-h');
  }
  document.body.classList.toggle('sound-off',show);
}
function joinListen(){
  var first=!joined;joined=true;var jw=$('join-wrap');if(jw)jw.style.display='none';applyMute();
  var u=new Audio();if(soundBlocked)u.muted=true;u.src=SILENT;var p;try{p=u.play()}catch(e){p=Promise.reject(e)}
  [host].concat(songA).forEach(function(a){try{applyMute();if(!first&&a===host)return;if(a!==host&&a.getAttribute('data-started')){if(a.paused&&!a.ended)a.play().catch(function(){});return}if(!a.paused)return;if(!a.src&&a!==host)return;a.play().then(function(){if(a!==host&&a.getAttribute('data-started'))return;a.pause()}).catch(function(){})}catch(e){}});
  if(first){lastKey='';try{tick()}catch(e){}}
  return p&&p.then?p:Promise.resolve();
}
function soundOn(){
  if(soundBlocked){soundBlocked=false;applyMute();syncSoundUI()}
  joinListen();
}
function tryAuto(){
  if(!S||S.phase!=='live')return;
  if(joined&&!soundBlocked)return;
  if(autoTried&&joined&&soundBlocked)return;
  autoTried=true;
  soundBlocked=false;applyMute();
  var u=new Audio();u.src=SILENT;var p;try{p=u.play()}catch(e){p=Promise.reject(e)}
  (p&&p.then?p:Promise.resolve()).then(function(){
    if(soundBlocked)return;
    joinListen();
    syncSoundUI();
  }).catch(function(){
    if(joined&&!soundBlocked)return;
    soundBlocked=true;applyMute();syncSoundUI();
    joinListen();
  });
}
if(window.DR70){DR70.soundOn=soundOn;DR70._snd=function(){return {blocked:soundBlocked,joined:joined,els:[host].concat(songA).map(function(a){return {muted:!!a.muted,paused:!!a.paused,t:a.currentTime||0,src:!!(a.src||a.getAttribute&&a.src)}})}}}

document.querySelectorAll('#vote-btns button').forEach(function(b){b.onclick=async function(){
  if(!S||S.phase!=='live')return;var sh=S.show,rel=now()-sh.start_ms,sg=segAt(sh,rel);if(sg.type!=='song')return;var it=sh.items[sg.i],s=+b.dataset.s;if(rel-sg.t0>=it.dur_ms+1000)return;if(isReplayItem(sh,it))return;
  var key=playKey(it);my[key]=s;
  try{var r=await fetch('/api/show/vote',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({show:sh.id,sub:it.sub_id,score:s,voter:voter,a_off:it.a_off})});var j=await r.json();
    if(j.ok){sh.tally=sh.tally||{};sh.tally[it.sub_id]=Object.assign(sh.tally[it.sub_id]||{hist:[]},{n:j.n,avg:j.avg})}else{delete my[key];$('vote-msg').textContent=j.error||'Vote not counted.'}}catch(e){delete my[key]}
}});
poll();setInterval(tick,250);
var listenId=(function(){var s='abcdefghjkmnpqrstuvwxyz23456789',id='';for(var i=0;i<16;i++)id+=s.charAt(Math.random()*s.length|0);return id})();
var listenN=0;

function syncRadioListen(){
  var wrap=$('radio-listen-wrap');if(!wrap)return;
  var live=!!(S&&S.phase==='live');
  if(live){if(!wrap.hidden)wrap.hidden=true}
  else if(wrap.hidden)wrap.hidden=false;
}
function bindRadioListen(){
  var b=$('radio-listen-btn');if(!b||b.getAttribute('data-ready'))return;
  b.setAttribute('data-ready','1');
  b.addEventListener('click',function(e){
    if(S&&S.phase==='live'){e.preventDefault();syncRadioListen()}
  });
}
function setTodayStats(){
  var el=$('today-stats');if(!el||!S)return;
  var n=S.songs_played_today,m=S.artists_today;
  if(!isFinite(+n)||!isFinite(+m)||n==null||m==null){if(!el.hidden)el.hidden=true;return}
  var t='Songs played today: '+Number(n)+'  •  Artists today: '+Number(m);
  if(el.textContent!==t)el.textContent=t;
  if(el.hidden)el.hidden=false;
}
function setListen(n){
  if(n!=null){var p=parseInt(n,10);listenN=isFinite(p)&&p>0?p:0}
  var el=$('listeners');if(!el)return;
  var live=S&&S.phase==='live';
  if(!live||!listenN){if(el.style.display!=='none')el.style.display='none';return}
  var t='🎧 '+listenN+' listening now';
  if(el.textContent!==t)el.textContent=t;
  if(el.style.display!=='')el.style.display='';
}
async function ping(){try{var r=await fetch('/api/show/ping',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id:listenId}),cache:'no-store'}),j=await r.json();if(j&&j.ok)setListen(j.n)}catch(e){}}
setListen(0);ping();setInterval(ping,30000);
bindRadioListen();
if(myV)setInterval(function(){fetch('/js/show-ver.txt?x='+Date.now(),{cache:'no-store'}).then(function(r){return r.ok?r.text():''}).then(function(t){t=(t||'').trim();if(t&&/^[0-9a-z]+$/.test(t)&&t!==myV){var k='dr70rl_'+t;try{if(sessionStorage.getItem(k))return;sessionStorage.setItem(k,'1')}catch(e){return}pendingReload=true}}).catch(function(){})},60000);
['click','touchend','pointerup','keydown'].forEach(function(ev){document.addEventListener(ev,soundOn,true)});
setTimeout(tryAuto,800);setTimeout(tryAuto,3000);
})();
;(function(){
function setup(){
  var ov=document.getElementById('sub-ov'),fr=document.getElementById('sub-ov-frame'),btn=document.getElementById('sub-ov-close');
  if(!ov||!fr)return false;
  if(ov.getAttribute('data-ready'))return true;
  ov.setAttribute('data-ready','1');
  function closeSub(){
    ov.hidden=true;ov.setAttribute('aria-hidden','true');
    document.body.classList.remove('sub-ov-open');
    fr.removeAttribute('data-src');fr.src='about:blank';
  }
  if(btn)btn.addEventListener('click',closeSub);
  ov.addEventListener('click',function(e){if(e.target===ov)closeSub()});
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!ov.hidden)closeSub()});
  window.addEventListener('message',function(e){if(e.origin!==location.origin)return;if(e.data&&e.data.t==='dr70-sub-close')closeSub()});
  ov._close=closeSub;ov._frame=fr;return true;
}
function openSub(href){
  if(!setup())return;
  try{if(window.DR70&&DR70.soundOn)DR70.soundOn()}catch(e){}
  var ov=document.getElementById('sub-ov'),fr=document.getElementById('sub-ov-frame');
  var u=new URL(href,location.href);
  u.pathname='/submit/';u.searchParams.set('embed','1');
  var next=u.pathname+u.search+u.hash;
  ov.hidden=false;ov.setAttribute('aria-hidden','false');
  document.body.classList.add('sub-ov-open');
  if(fr.getAttribute('data-src')!==next){fr.setAttribute('data-src',next);fr.src=next}
  var c=document.getElementById('sub-ov-close');if(c)c.focus();
}
document.addEventListener('click',function(e){
  var a=e.target.closest&&e.target.closest('a[href]');if(!a)return;
  if(a.target&&a.target!==''&&a.target!=='_self')return;
  var u;try{u=new URL(a.href,location.href)}catch(ex){return}
  if(u.origin!==location.origin)return;
  if(u.pathname!=='/submit'&&u.pathname!=='/submit/')return;
  e.preventDefault();openSub(u.href);
});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',setup);else setup();
})();
