// Live chat panel. Messages arrive over the WebSocket from show-rt.js.
(function(){
var $=function(i){return document.getElementById(i)},log=$('chat-log');if(!log||!DR70.rt)return;
var R=DR70.rt,last=0,mine=DR70.voter(),errT=null,nick='',staff=null,email='',nickLocked=false,clearedUpTo=0;
try{nick=localStorage.getItem('dr70nick')||''}catch(e){}
try{email=localStorage.getItem('dr70email')||''}catch(e){}
if(/^Listener \d{4}$/.test(nick)){nick='';try{localStorage.removeItem('dr70nick')}catch(e){}}
function showMe(){
  var el=$('chat-me'); if(!el)return;
  el.textContent=nick;
  if($('chat-nick'))$('chat-nick').value=nick;
  var b=$('chat-badge');
  if(b){if(staff&&staff.badge){b.textContent=staff.badge;b.className='chat-badge '+(staff.role==='host'?'host':'cohost');b.hidden=false}else{b.textContent='';b.hidden=true}}
}
showMe();
function showEmailField(){
  var w=$('chat-email-wrap'), el=$('chat-email');
  if(!el)return;
  if(email && el.value!==email)el.value=email;
  if(w){w.hidden=!!(staff&&staff.role)}
}
function lockName(on){
  nickLocked=!!on;
  var btn=$('chat-change');
  if(btn)btn.style.display=(nickLocked||(staff&&staff.role)||!email)?'none':'';
}
function showPick(on){
  var n=$('chat-nick'), note=$('chat-nick-notice'), btn=$('chat-change');
  if(staff&&staff.role){
    if(n)n.style.display='none';
    if(note)note.hidden=true;
    if(btn)btn.style.display=(staff.role==='host'||nickLocked)?'none':'';
    return;
  }
  if(nickLocked){
    if(n)n.style.display='none';
    if(note)note.hidden=true;
    if(btn)btn.style.display='none';
    return;
  }
  if(note){note.hidden=false;note.textContent='Pick your username carefully. It stays your username from now on.';}
  if(n){n.style.display=on?'block':'none';if(!n.value&&nick)n.value=nick;n.placeholder='Pick a username';}
  if(btn)btn.style.display='none';
}
function validEmail(v){v=String(v||'').replace(/\s+/g,'').trim().toLowerCase();return v.length>=6&&v.length<=80&&/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)?v:''}
function applyEmail(announce){
  var el=$('chat-email'); if(!el)return;
  var v=validEmail(el.value);
  if(!v){if(announce)err('Enter a valid email to chat. Only the host can see it.');return ''}
  email=v;
  try{localStorage.setItem('dr70email',email)}catch(e){}
  el.value=email;
  var payload={t:'ident',email:email};
  if(nick)payload.nick=nick;
  if(R.send(payload)){/* server replies with you */}
  if(!nickLocked)showPick(true);
  return email;
}
showEmailField();
function cnt(n){$('chat-n').textContent=(n||1)+' listening now'}
function applyNick(){
  var v=$('chat-nick').value.replace(/\s+/g,' ').trim();
  if(staff&&staff.role==='host'){v='DANNYREESE70'}
  if(nickLocked){showMe();showPick(false);return}
  if(v.length>=2&&v.length<=20){
    nick=v;
    try{localStorage.setItem('dr70nick',v)}catch(e){}
    if(staff&&(staff.role==='cohost'||staff.role==='view_meg')){
      fetch('/api/show/staff/name',{method:'POST',headers:{'content-type':'application/json'},credentials:'same-origin',body:JSON.stringify({name:v})}).catch(function(){});
    }else if(!staff){
      if(!applyEmail(false)){err('Enter a valid email to chat. Only the host can see it.');showPick(true);return}
    }
  }
  showMe();
  if(!nickLocked&&!(staff&&staff.role))showPick(true);
  else if($('chat-nick'))$('chat-nick').style.display='none';
}
$('chat-change').onclick=function(){if(staff&&staff.role==='host')return; if(nickLocked){err('That chat name is locked to your email and can\'t be changed.');return} showPick(true); var n=$('chat-nick');if(n){n.focus();n.select()}};
$('chat-nick').onkeydown=function(e){if(e.key==='Enter'){e.preventDefault();applyNick();$('chat-text').focus()}};
$('chat-nick').onblur=applyNick;
function stick(){return log.scrollHeight-log.scrollTop-log.clientHeight<70}
function hhmm(ts){var d=new Date(ts);var h=d.getHours()%12||12,m=String(d.getMinutes()).padStart(2,'0');return h+':'+m}
function onlyEmoji(s){try{return /^[\p{Extended_Pictographic}\p{Emoji_Presentation}\p{Emoji_Modifier}\p{Emoji_Component}\uFE0F\u200D\s]+$/u.test(s)}catch(e){return false}}
function esc(s){return String(s||'').replace(/[&<>"]/g,function(c){return({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])})}
function linkify(text){
  return esc(text).replace(/https:\/\/[^\s<]+/g,function(u){
    var clean=u.replace(/[.,;:!?)]+$/,'');
    var tail=u.slice(clean.length);
    return '<a href="'+clean+'" target="_blank" rel="noopener noreferrer">'+clean+'</a>'+tail;
  });
}
function isHostMsg(m){return m.role==='host'||m.nick==='DANNYREESE70'&&m.role!=='cohost'}
function add(m,quiet){
  var near=stick(),d=document.createElement('div');d.setAttribute('data-id',m.id);
  if(m.role)d.setAttribute('data-role',m.role);
  d.className=(m.role==='host'?'role-host':'')+(m.role==='cohost'||m.role==='view_meg'?' role-cohost':'');
  var b=document.createElement('b');b.textContent=m.nick;
  if(m.badge){var bd=document.createElement('span');bd.className='chat-badge '+(m.role==='host'?'host':'cohost');bd.textContent=m.badge;b.appendChild(document.createTextNode(' '));b.appendChild(bd)}
  if(m.email&&staff&&(staff.role==='host'||staff.role==='view_meg')){var em=document.createElement('span');em.className='chat-email';em.textContent=m.email;b.appendChild(document.createTextNode(' '));b.appendChild(em)}
  var t=document.createElement('span');
  var body=(onlyEmoji(m.text)?'':' ')+m.text;
  var staffMsg=m.role==='host'||m.role==='cohost'||m.role==='view_meg';
  var hasSticker=window.DR70&&DR70.hasChatSticker&&DR70.hasChatSticker(m.text);
  if(staffMsg||hasSticker){
    var html=window.DR70&&DR70.formatChatText?DR70.formatChatText(m.text,staffMsg):linkify(m.text);
    t.innerHTML=(onlyEmoji(m.text)?' ':' ')+html;
  } else t.textContent=body;
  var i=document.createElement('i');i.textContent=hhmm(m.ts);
  if(m.nick===nick&&nick)d.classList.add('me');if(onlyEmoji(m.text))d.classList.add('emo');if(hasSticker)d.classList.add('has-sticker');
  d.appendChild(b);d.appendChild(t);d.appendChild(i);
  if(staff&&canModerate(m)){
    var tools=document.createElement('span');tools.className='chat-msg-tools';
    if(canDelete(m)){var del=document.createElement('button');del.type='button';del.textContent='Delete';del.onclick=function(){staffOp('delete',{id:m.id})};tools.appendChild(del)}
    if(canMute(m)){
      var lens=(staff&&staff.mute_lengths&&staff.mute_lengths.length)?staff.mute_lengths:[5,10,30];
      lens.forEach(function(mins){
        var mb=document.createElement('button');mb.type='button';
        mb.textContent=mins===60?'Mute 1h':'Mute '+mins+'m';
        mb.onclick=function(){staffOp('mute',{id:m.id,mins:mins})};tools.appendChild(mb);
      });
      if(staff.role==='host'){var mb=document.createElement('button');mb.type='button';mb.textContent='Remove';mb.onclick=function(){staffOp('mute',{id:m.id,mins:0})};tools.appendChild(mb)}
    }
    d.appendChild(tools);
  }
  log.appendChild(d);
  while(log.children.length>150)log.removeChild(log.firstChild);
  if(near||quiet)log.scrollTop=log.scrollHeight;
}
function canDelete(m){
  if(!staff)return false;
  if(staff.role==='host')return true;
  if((staff.role==='cohost'||staff.role==='view_meg')&&!isHostMsg(m))return true;
  return false;
}
function canMute(m){
  if(!staff)return false;
  if(isHostMsg(m)&&staff.role!=='host')return false;
  return staff.role==='host'||staff.role==='cohost'||staff.role==='view_meg';
}
function canModerate(m){return canDelete(m)||canMute(m)}
function sys(t){var d=document.createElement('div');d.className='sys';d.textContent=t;log.appendChild(d);log.scrollTop=log.scrollHeight}
function err(t){var e=$('chat-err');e.textContent=t;clearTimeout(errT);errT=setTimeout(function(){e.textContent=''},5000)}
function setRules(text){
  var el=document.getElementById('chat-mod-text');
  if(el&&text)el.textContent=text;
}
R.on('hist',function(m){
  if(m.clear_up_to)clearedUpTo=Math.max(clearedUpTo,+m.clear_up_to||0);
  log.innerHTML='';(m.msgs||[]).forEach(function(x){add(x,true)});
  if(!(m.msgs||[]).length)sys('No messages yet. Say hi!');
  log.scrollTop=log.scrollHeight;cnt(m.n);if(m.rules)setRules(m.rules)
});
R.on('msg',function(m){
  var row=m.m||m;
  if(row&&row.id&&clearedUpTo&&+row.id<=clearedUpTo)return;
  var s=log.querySelector('.sys');if(s&&log.children.length===1)log.innerHTML='';
  add(row)
});
R.on('del',function(m){var e=log.querySelector('[data-id="'+m.id+'"]');if(e)e.remove()});
R.on('clear',function(m){
  var up=+(m&&m.up_to||0);
  if(up&&up<=clearedUpTo)return;
  var keep=[];
  if(up){
    log.querySelectorAll('[data-id]').forEach(function(el){if(+el.getAttribute('data-id')>up)keep.push(el)});
    clearedUpTo=up;
  }else{
    var max=clearedUpTo;
    log.querySelectorAll('[data-id]').forEach(function(el){var id=+el.getAttribute('data-id')||0;if(id>max)max=id});
    clearedUpTo=max;
  }
  log.innerHTML='';
  sys('Chat was cleared.');
  keep.forEach(function(el){log.appendChild(el)});
  log.scrollTop=log.scrollHeight;
});
R.on('you',function(m){
  if(m.nick){nick=m.nick;try{localStorage.setItem('dr70nick',nick)}catch(e){} showMe(); if($('chat-nick'))$('chat-nick').value=nick}
  if(m.locked){lockName(true);showPick(false)}
  else{lockName(false);showPick(true)}
});
R.on('err',function(m){err(m.m)});
R.on('state',function(m){if(m.n)cnt(m.n)});
R.on('n',function(m){cnt(m.n)});
R.on('rules',function(m){if(m.text)setRules(m.text)});
R.on('close',function(){err('Reconnecting…')});
R.on('open',function(){err('')});
function sendText(t,force){
  t=String(t||'').trim();
  if(!t)return false;
  if($('chat-nick')&&$('chat-nick').style.display!=='none')applyNick();
  if(!staff){
    if(!applyEmail(true))return false;
    if(!nickLocked&&!(nick&&nick.length>=2)){err('Pick your username carefully. It stays your username from now on.');showPick(true);return false}
  }
  if(nickLocked&&$('chat-nick'))$('chat-nick').style.display='none';
  if(!force&&!staff&&Date.now()-last<3000){err('Slow down a little (one message every 3 seconds).');return false}
  try{localStorage.setItem('dr70nick',nick)}catch(e){}
  var payload={t:'chat',nick:nick,text:t};
  if(!staff&&email)payload.email=email;
  if(R.send(payload)){last=Date.now();return true}
  err('Not connected yet. Trying again…');
  return false;
}
$('chat-form').onsubmit=function(ev){ev.preventDefault();var inp=$('chat-text');if(sendText(inp.value))inp.value=''};

var QUICK=['🔥','💯','👏','🤘','❤️','😂'];
var GROUPS=[
  ['React',['🔥','💯','👏','🤘','🙌','👍','👎','❤️','😍','🥰','😎']],
  ['Music',['🎵','🎶','🎸','🎤','🎧','🥁','🎹','🎷','🎺','🎻','🪕','📻','🎙️','🎼']],
  ['Texas & road',['🤠','🚛','🛻','🇺🇸','🌵','👢','🐎']],
  ['Score',['⭐','🌟','🏆','🥇','💪','🎯','🗳️','✅','❌']],
  ['Feel',['😂','🤣','😮','😱','🥲','😢','💔','🙏','🤯','👀','💥','⚡','🕺','💃','🎉','🍻']]
];
var q=$('chat-quick');
if(q){QUICK.forEach(function(e){var b=document.createElement('button');b.type='button';b.textContent=e;b.setAttribute('aria-label','Send '+e);b.onclick=function(){sendText(e)};q.appendChild(b)})}

function insertEmoji(emo){
  var inp=$('chat-text');if(!inp)return;
  var start=inp.selectionStart,end=inp.selectionEnd,v=inp.value||'';
  if(typeof start!=='number'||typeof end!=='number'){inp.value=v+emo}
  else{inp.value=v.slice(0,start)+emo+v.slice(end);var pos=start+emo.length;try{inp.setSelectionRange(pos,pos)}catch(e){}}
  try{inp.focus()}catch(e){}
}
var btn=$('chat-emoji-btn'),pick=$('chat-emoji-pick');
if(btn&&pick){
  GROUPS.forEach(function(g){
    var wrap=document.createElement('div');wrap.className='g';
    var t=document.createElement('b');t.textContent=g[0];wrap.appendChild(t);
    var row=document.createElement('div');row.className='row';
    g[1].forEach(function(e){
      var b=document.createElement('button');b.type='button';b.textContent=e;b.setAttribute('aria-label','Insert '+e);
      b.onclick=function(ev){ev.preventDefault();insertEmoji(e)};
      row.appendChild(b);
    });
    wrap.appendChild(row);pick.appendChild(wrap);
  });
  function isOpen(){return !pick.hidden}
  function openPick(){pick.classList.add('open');pick.hidden=false;btn.setAttribute('aria-expanded','true')}
  function closePick(){pick.classList.remove('open');pick.hidden=true;btn.setAttribute('aria-expanded','false')}
  btn.onclick=function(ev){ev.preventDefault();ev.stopPropagation();isOpen()?closePick():openPick()};
  document.addEventListener('pointerdown',function(e){if(!isOpen())return;if(pick.contains(e.target)||btn.contains(e.target))return;closePick()});
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&isOpen()){closePick();btn.focus()}});
}

function staffOp(op,body){
  if(!R.send({t:'staff',op:op,role:staff&&staff.role,actor:staff&&staff.actor,...body})) err('Not connected yet.');
}
function renderQuickPosts(posts){
  var box=$('chat-quick-posts'); if(!box)return;
  box.innerHTML='';
  (posts||[]).forEach(function(p){
    var b=document.createElement('button');b.type='button';b.textContent=p.label;b.title=p.text;
    b.onclick=function(){sendText(p.text,true)};
    box.appendChild(b);
  });
  box.hidden=false;
}
function showStaffChrome(){
  var bar=$('chat-staff'); if(bar)bar.hidden=false;
  var vb=$('chat-view-banner');
  if(vb){vb.hidden=!staff||!staff.is_view}
  var desk=$('chat-desk-link');
  if(desk){desk.hidden=!(staff&&(staff.role==='cohost'||staff.role==='view_meg'))}
  if(staff&&staff.role==='host'){
    var host=$('chat-host-tools'); if(host)host.hidden=false;
  }
  if(staff&&staff.name){nick=staff.name; try{localStorage.setItem('dr70nick',nick)}catch(e){} }
  if(staff&&staff.role==='host'){$('chat-change').style.display='none'}
  showEmailField();
  showMe();
}
function bootStaff(){
  var u=new URL(location.href);
  var tok=u.searchParams.get('staff')||u.searchParams.get('host')||u.searchParams.get('t')||'';
  var start=Promise.resolve();
  if(tok){
    start=fetch('/api/show/staff/login',{method:'POST',headers:{'content-type':'application/json'},credentials:'same-origin',body:JSON.stringify({token:tok})}).then(function(r){return r.json()}).then(function(){
      u.searchParams.delete('staff');u.searchParams.delete('host');u.searchParams.delete('t');
      history.replaceState({},'',u.pathname+u.search+u.hash);
    }).catch(function(){});
  }
  start.then(function(){
    return fetch('/api/show/staff/session',{credentials:'same-origin'}).then(function(r){return r.json()}).then(function(j){
      if(!j||!j.role||j.role==='view_meg'||j.is_view){
        try{sessionStorage.removeItem('dr70staffsess')}catch(e){}
        return;
      }
      staff=j;
      if(j.session){try{sessionStorage.setItem('dr70staffsess',j.session)}catch(e){}}
      if(j.chat_origin) window.DR70_CHAT_ORIGIN=j.chat_origin;
      showStaffChrome();
      renderQuickPosts(j.quick_posts||[]);
      // reconnect WS so the session is on the socket
      try{if(R.ws)R.ws.close()}catch(e){}
    }).catch(function(){});
  });
}
if($('chat-clear'))$('chat-clear').onclick=function(){if(confirm('Clear the whole chat for everyone?'))staffOp('clear',{})};
if($('chat-rules-save'))$('chat-rules-save').onclick=function(){var t=$('chat-rules-input')&&$('chat-rules-input').value; if(t)staffOp('rules',{text:t})};
if($('chat-unmute'))$('chat-unmute').onclick=function(){var v=$('chat-unmute-id')&&$('chat-unmute-id').value; if(v)staffOp('unmute',{kind:'vid',val:v})};
if($('chat-ban-email-btn'))$('chat-ban-email-btn').onclick=function(){var v=$('chat-ban-email')&&$('chat-ban-email').value; if(v)staffOp('banemail',{email:v})};
if($('chat-unmute-email-btn'))$('chat-unmute-email-btn').onclick=function(){var v=$('chat-ban-email')&&$('chat-ban-email').value; if(v)staffOp('unmute',{kind:'email',val:String(v||'').replace(/\s+/g,'').trim().toLowerCase()})};
if($('chat-email')){
  if(email)$('chat-email').value=email;
  $('chat-email').addEventListener('blur',function(){applyEmail(false)});
  $('chat-email').addEventListener('keydown',function(e){if(e.key==='Enter'){e.preventDefault();applyEmail(true);$('chat-text')&&$('chat-text').focus()}});
  if(email)applyEmail(false);
  else showPick(true);
}
bootStaff();
})();
