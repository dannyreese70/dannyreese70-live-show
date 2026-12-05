(function(){
var $=function(i){return document.getElementById(i)},E=DR70.esc,voter=DR70.voter(),S=null,off=0,my={},pollT=null;
var SEG={intro:18000,announce:10000,pad:2500,result:14000,final:18000};
function playKey(it){return String(it.sub_id||'')+'@'+String(it.a_off||0)}
function isReplayItem(sh,it){if(!it||it.filler||!sh||!sh.items)return false;for(var i=0;i<sh.items.length;i++){var x=sh.items[i];if(x.filler||x.sub_id!==it.sub_id)continue;return (Number(x.a_off)||0)!==(Number(it.a_off)||0)}return false}
function uniqueSubs(items){var out=[],seen={};(items||[]).forEach(function(it){if(!it||it.filler||!it.sub_id||seen[it.sub_id])return;seen[it.sub_id]=1;out.push(it)});return out}
function now(){return Date.now()+off}
function cd(ms){if(ms<0)ms=0;var s=Math.floor(ms/1000),d=Math.floor(s/86400),h=Math.floor(s%86400/3600),m=Math.floor(s%3600/60);s%=60;return (d?d+'d ':'')+(h||d?h+'h ':'')+m+'m '+String(s).padStart(2,'0')+'s'}
async function poll(){var t0=Date.now();try{var r=await fetch('/api/show/state?v='+encodeURIComponent(voter),{cache:'no-store'}),j=await r.json(),t1=Date.now();off=j.now-(t0+t1)/2;S=j;if(j.my)Object.assign(my,j.my)}catch(e){}
  clearTimeout(pollT);pollT=setTimeout(poll,DR70.rt&&Date.now()-DR70.rt.fresh<9000?20000:(S&&S.phase==='live'?2500:12000))}
if(DR70.rt)DR70.rt.on('state',function(m){if(!m.d)return;var o=m.now-Date.now();off=S?off*0.8+o*0.2:o;S=m.d});
function seg(sh,rel){if(rel<SEG.intro)return{t:'intro',i:-1,t0:0};if(rel>=sh.final_off)return{t:'final',i:-1,t0:sh.final_off};
  for(var i=0;i<sh.items.length;i++){var it=sh.items[i];if(rel>=it.a_off&&rel<it.s_off)return{t:'announce',i:i,t0:it.a_off};if(rel>=it.s_off&&rel<it.r_off)return{t:'song',i:i,t0:it.s_off};if(rel>=it.r_off&&rel<it.r_off+SEG.result)return{t:'result',i:i,t0:it.r_off}}return rel<sh.final_off?{t:'gap',i:-1,t0:rel}:{t:'final',i:-1,t0:sh.final_off}}
function tick(){
  if(!S)return;var sh=S.show;
  var live=S.phase==='live'&&sh;
  $('onair').className='onair'+(live?' on':'');
  $('onair-t').textContent=live?'LIVE ON AIR':'OFF AIR';
  if(!live){$('v-live').style.display='none';$('v-wait').style.display='block';var t=sh&&S.phase==='upcoming'?sh.start_ms:S.next_start_ms;$('v-count').textContent=t?cd(t-now()):'—';
    if(sh&&S.phase==='upcoming'&&t-now()<=0)poll();return}
  $('v-live').style.display='block';$('v-wait').style.display='none';
  var rel=now()-sh.start_ms,sg=seg(sh,rel),it=sg.i>=0?sh.items[sg.i]:null,el=rel-sg.t0;
  if(rel>sh.dur_ms){poll();return}
  var replay=it&&!it.filler&&isReplayItem(sh,it),open=sg.t==='song'&&el<it.dur_ms+1000&&it&&!replay;
  if(it&&(sg.t==='song'||sg.t==='announce'||sg.t==='result')){
    $('v-title').textContent=it.title;$('v-artist').textContent=it.artist;
    var im=$('v-img');var src=it.photo?'/api/show/photo/'+(it.media_id||it.sub_id):'/img/show-default-artist.png';if(im.getAttribute('data-s')!==src){im.setAttribute('data-s',src);im.onerror=function(){im.onerror=null;im.src='/img/show-default-artist.png'};im.src=src}
    $('v-x').style.display=it.explicit?'inline-block':'none';
    var t=sh.tally&&sh.tally[it.sub_id]||{n:0,avg:0};$('v-avg').textContent=t.n?t.avg.toFixed(1):'–';$('v-n').textContent=t.n+' vote'+(t.n===1?'':'s');
  }else{$('v-title').textContent=sg.t==='final'?'That\'s the show!':'Starting up…';$('v-artist').textContent=sg.t==='final'&&S.winner?'Winner: '+S.winner.title+' by '+S.winner.artist:'';$('v-img').src='/img/show-logo.webp';$('v-x').style.display='none';$('v-avg').textContent='–';$('v-n').textContent=''}
  var btns=$('v-btns');if(btns)btns.style.display=replay?'none':'grid';
  $('v-state').textContent=replay?'Replay — Top 5 votes were counted on its first play.':open?'VOTE NOW: voting is open until the song ends':sg.t==='announce'?'Up next: voting opens when the song starts':sg.t==='result'?'Voting closed for this song':sg.t==='song'?'Voting closed for this song':'Get ready to vote';
  var m=it&&my[playKey(it)];
  document.querySelectorAll('#v-btns button').forEach(function(b){b.disabled=!open;b.className=(+b.dataset.s===m)?'sel':''});
  $('v-msg').textContent=replay?'This play does not count toward the Top 5. The score above is from the first time it played tonight.':(open?(m?'You voted '+m+'. Tap another number to change it.':'Tap a number: 1 is low, 10 is fire.'):'');
  var wrap=$('v-lineup-wrap'),ol=$('v-lineup');
  if(wrap&&ol&&sh){var list=uniqueSubs(sh.items),h='';list.forEach(function(song,i){var t=sh.tally&&sh.tally[song.sub_id],sc=(t&&t.n)?t.avg.toFixed(1)+' ('+t.n+')':'',cur=(it&&it.sub_id===song.sub_id)?'cur':'';h+='<li class="'+cur+'"><span class="n">'+(i+1)+'</span><span class="who"><b>'+E(song.title)+'</b> <i>'+E(song.artist)+'</i></span><span class="sc">'+sc+'</span></li>'});if(ol._h!==h){ol._h=h;ol.innerHTML=h;}wrap.style.display='block'}
}
document.querySelectorAll('#v-btns button').forEach(function(b){b.onclick=async function(){
  if(!S||S.phase!=='live')return;var sh=S.show,rel=now()-sh.start_ms,sg=seg(sh,rel);if(sg.t!=='song')return;var it=sh.items[sg.i],s=+b.dataset.s;if(rel-sg.t0>=it.dur_ms+1000)return;if(isReplayItem(sh,it))return;var key=playKey(it);my[key]=s;tick();
  try{var r=await fetch('/api/show/vote',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({show:sh.id,sub:it.sub_id,score:s,voter:voter,a_off:it.a_off})});var j=await r.json();
    if(j.ok){sh.tally=sh.tally||{};sh.tally[it.sub_id]=Object.assign(sh.tally[it.sub_id]||{hist:[]},{n:j.n,avg:j.avg});tick()}else{delete my[key];$('v-msg').textContent=j.error||'Vote not counted.'}}catch(e){delete my[key]}}});
DR70.qr($('v-qr'),'https://liveonairradiomusicreview.com/',140);
poll();setInterval(tick,300);
})();
