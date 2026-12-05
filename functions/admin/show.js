// Admin: LIVE show + coaching. Needs the admin login cookie (same as /admin/).
import { validSession } from "../_lib/auth.js";
import { peekStaffIncludingView } from "../_lib/staff.js";
import { dashHTML, DASH_CSS } from "../_lib/dashui.js";
export async function onRequest({ request, env }) {
  if (!(await validSession(env, request))) {
    const staff = await peekStaffIncludingView(env, request);
    if (staff && (staff.role === "cohost" || staff.role === "view_meg")) {
      return new Response("Forbidden", { status: 403, headers: { "content-type": "text/plain;charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex", "x-frame-options": "DENY" } });
    }
    return new Response(null, { status: 303, headers: { location: "/admin/" } });
  }
  return new Response(PAGE, { headers: { "content-type": "text/html;charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex, nofollow", "x-frame-options": "DENY", "referrer-policy": "no-referrer" } });
}
const PAGE = `<!doctype html><html lang=en><head><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><meta name=robots content="noindex,nofollow"><title>LIVE Show Admin</title><style>
body{font:17px system-ui,sans-serif;background:#111;color:#f2efe9;margin:0;padding:14px;max-width:1100px;margin:auto}h1,h2{color:#ffc107}a{color:#ffc107}
input,select,textarea{font:inherit;padding:10px;border-radius:8px;border:2px solid #444;background:#000;color:#fff;box-sizing:border-box}
button{font:inherit;font-weight:700;background:#ffc107;color:#000;border:0;border-radius:8px;padding:10px 14px;cursor:pointer;margin:2px}button.g{background:transparent;color:#ffc107;border:2px solid #ffc107}button.r{background:#a22;color:#fff}
table{width:100%;border-collapse:collapse;font-size:14px}td,th{border-bottom:1px solid #333;padding:6px 4px;text-align:left;vertical-align:top}.box{background:#1c1c1c;border:2px solid #333;border-radius:10px;padding:12px;margin:12px 0}.ok{color:#7d7}.bad{color:#f77}.row{display:flex;gap:8px;flex-wrap:wrap;align-items:end}label{display:grid;gap:3px;font-size:13px;color:#bbb}
.tabs{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0 16px;border-bottom:1px solid #333;padding-bottom:10px}
.tab{background:#1c1c1c;color:#f2efe9;border:2px solid #333}.tab.on{background:#ffc107;color:#000;border-color:#ffc107}
#tab-show{max-width:900px}
` + DASH_CSS + `</style></head><body><p><a href="/admin/">← Admin</a> · <a href="/" target=_blank>Show page</a> · <a href="/submit/" target=_blank>Submit page</a> · <a href="/vote/" target=_blank>Vote page</a></p>
<h1>🔴 LIVE Show &amp; Coaching</h1>
<nav class="tabs" aria-label="Admin sections">
<button type="button" class="tab on" data-tab="show">Show desk</button>
<button type="button" class="tab" data-tab="meg" id="tab-btn-meg">Meg's Dashboard</button>
<button type="button" class="tab" data-tab="cohost">Co-host settings</button>
</nav>
<div id=msg></div>
<div id="tab-show">
<div class=box><h2>Earnings</h2><div id=earn>Loading…</div></div>
<div class=box><h2>Show settings</h2><div class=row>
<label>Show name<input id=s_name size=34></label><label>Tagline<input id=s_tag size=34></label>
<label>Start (CT, 24h)<input id=s_time size=6 placeholder="16:00"></label><label>End (CT, 24h; 0:00 = midnight)<input id=s_end size=6 placeholder="0:00"></label>
<label>Lineup posts (min before start)<input id=s_lock size=4></label><label>Extra song price ($)<input id=s_extra size=4></label>
<label>Show on?<select id=s_on><option value=1>On</option><option value=0>Paused</option></select></label><button id=save>Save</button></div>
<p style="font-size:13px;color:#aaa">Show name changes apply to the web pages and emails. The spoken intro/outro clips keep the original name until they are re-made on the box.</p>
<div class=row><label>Test show: start in (seconds)<input id=t_in size=5 value=60></label><label>Test length (min)<input id=t_len size=4 value=15></label><button class=g id=testgo>Start a test show</button><button class=g id=tick>Run tick now</button></div></div>
<div class=box><h2>Queue &amp; shows</h2><div id=shows></div><div id=queue>Loading…</div></div>
<div class=box><h2>Live chat <small id=chatn></small></h2><p><button class=g id=chatrefresh>Refresh</button> <button class=r id=chatclear>Clear all chat</button></p><div id=chatnicks></div><div id=chatbox>Loading…</div><div id=chatbans></div></div>
<div class=box><h2>Sponsors</h2><p>Location, service area, and whether they are an online business, so you can say it on the air (for example, “serving North Texas”).</p><div id=sponsors>Loading…</div></div>
<div class=box><h2>Orders</h2><div id=orders></div></div>
<div class=box><h2>Recent emails</h2><div id=mails></div></div>
</div>
<div id="tab-meg" class="studio" data-mode="admin" hidden>
` + dashHTML("admin") + `
</div>
<div id="tab-cohost" hidden>
<div class=box>
<h2>Co-host settings</h2>
<p>Only you can see or change this. It is not on the co-host desk. Use this if you need to change her name, title, share, or replace the co-host.</p>
<div class=row>
<label>Display name<input id=c_name maxlength=20></label>
<label>On-air title<input id=c_title maxlength=80 size=40></label>
<label>Badge text<input id=c_badge_text maxlength=16></label>
<label>Badge emoji<input id=c_badge_emoji maxlength=8></label>
<label>Badge color<input id=c_badge_color maxlength=7 placeholder="#7b3ff2"></label>
<label>Sponsor ref code<input id=c_ref maxlength=20></label>
<label>Free submissions<select id=c_perk><option value=unlimited_free>Unlimited free</option><option value=standard>Standard daily cap</option></select></label>
<label>Share (parts)<input id=c_share_num size=3></label>
<label>out of<input id=c_share_den size=3></label>
<label>Co-host on?<select id=c_enabled><option value=1>On</option><option value=0>Off</option></select></label>
</div>
<label>Perk emails (comma-separated)<input id=c_emails size=60></label>
<label>Perk artist names (comma-separated)<input id=c_artists size=60></label>
<p><button id=c_save type=button>Save co-host settings</button></p>
<h3>Co-host pass</h3>
<p>Revoke or make a new private sign-in. A new link is shown once here, then store it safely. This page is the only place it is shown.</p>
<p><button class=r id=c_revoke type=button>Revoke co-host pass</button> <button class=g id=c_regen type=button>Regenerate co-host pass</button></p>
<h3>Replace the co-host</h3>
<p>Change the name above, then replace. A new pass is created and the old one stops working. The payout method is cleared so the new person can set their own. Amounts already sent stay in the history.</p>
<p><button class=r id=c_replace type=button>Replace co-host with these details</button></p>
<p id=c_tok></p>
</div>
</div>
<script src="/js/show-common.js?v=20261125l"></script>
<script src="/js/show-rt.js?v=20261125l"></script>
<script src="/js/cohost-dash.js?v=20261125l"></script>
<script>

var $=function(i){return document.getElementById(i)};function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function api(p,b){return fetch('/api/show/admin/'+p,b?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b),credentials:'same-origin'}:{credentials:'same-origin'}).then(function(r){return r.json()})}
function ct(ms){return ms?new Date(ms).toLocaleString('en-US',{timeZone:'America/Chicago',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):''}
function $$(c){return '$'+(c/100).toFixed(2)}
function flash(t,e){$('msg').innerHTML='<p class="'+(e?'bad':'ok')+'">'+esc(t)+'</p>'}
function renderSponsors(j){
  var rows=j&&j.sponsors||[];
  if(!rows.length){$('sponsors').innerHTML='<p>No sponsorships yet.</p>';return;}
  var h='';
  rows.forEach(function(r){
    var id=esc(r.id);
    h+='<div style="border-top:1px solid #333;padding:12px 0" data-sp="'+id+'">';
    h+='<p><b>'+esc(r.name)+'</b> · '+esc(r.package||'')+' · <b>'+esc(r.label||r.status||'')+'</b><br><small>'+esc(r.email||'')+' · '+esc(r.start_date||'')+' to '+esc(r.end_date||'')+(r.paid?'':' · not usable until paid')+'</small></p>';
    h+='<div class=row>';
    h+='<label>Location<input data-loc value="'+esc(r.business_location||'')+'" maxlength=80 placeholder="Sherman, Texas"></label>';
    h+='<label>Service area<input data-area value="'+esc(r.service_area||'')+'" maxlength=80 placeholder="North Texas or DFW and Sherman"></label>';
    h+='<label>Website<input data-web value="'+esc(r.website||'')+'" maxlength=200></label>';
    h+='<label>Online?<select data-online><option value=0'+(r.is_online?'':' selected')+'>No</option><option value=1'+(r.is_online?' selected':'')+'>Yes — online business</option></select></label>';
    h+='<button type=button class=g data-sp-save="'+id+'">Save</button>';
    h+='</div>';
    h+='<p class="note">On-air line: '+esc(r.read_line||'')+(r.media?' · '+(r.media.kind==='video'?'video':'logo')+' on file':' · no logo or video yet')+'</p>';
    h+='<div class=row><label>Logo or short video<input type=file data-sp-file accept="image/png,image/jpeg,image/webp,video/mp4,video/webm,.png,.jpg,.jpeg,.webp,.mp4,.webm"></label><button type=button class=g data-sp-media="'+id+'">Upload media</button></div>';
    h+='</div>';
  });
  $('sponsors').innerHTML=h;
  document.querySelectorAll('[data-sp-save]').forEach(function(b){
    b.onclick=function(){
      var box=b.closest('[data-sp]');
      api('sponsors',{
        id:b.getAttribute('data-sp-save'),
        business_location:box.querySelector('[data-loc]').value,
        service_area:box.querySelector('[data-area]').value,
        website:box.querySelector('[data-web]').value,
        is_online:box.querySelector('[data-online]').value
      }).then(function(x){
        flash(x.ok?'Sponsor saved.':(x.error||'Could not save.'),!x.ok);
        if(x.ok) loadSponsors();
      });
    };
  });
  document.querySelectorAll('[data-sp-media]').forEach(function(b){
    b.onclick=function(){
      var box=b.closest('[data-sp]');
      var f=box.querySelector('[data-sp-file]');
      if(!f||!f.files||!f.files[0]){flash('Choose a logo or short video first.',true);return;}
      var file=f.files[0], fd=new FormData();
      fd.append('id',b.getAttribute('data-sp-media'));
      fd.append('media',file);
      function send(dur){
        if(dur)fd.append('duration_s',String(dur));
        b.disabled=true;
        fetch('/api/show/admin/sponsor-media',{method:'POST',body:fd,credentials:'same-origin'}).then(function(r){return r.json()}).then(function(x){
          b.disabled=false;
          flash(x.ok?'Logo or video saved.':(x.error||'Could not upload.'),!x.ok);
          if(x.ok) loadSponsors();
        }).catch(function(){b.disabled=false;flash('Could not upload.',true)});
      }
      if((file.type||'').indexOf('video/')===0){
        var v=document.createElement('video');v.preload='metadata';
        v.onloadedmetadata=function(){var d=v.duration;URL.revokeObjectURL(v.src);if(d>30.5){flash('Keep the video to about 30 seconds or less.',true);return;}send(d)};
        v.onerror=function(){URL.revokeObjectURL(v.src);send()};
        v.src=URL.createObjectURL(file);
      }else send();
    };
  });
}
function loadSponsors(){api('sponsors').then(renderSponsors)}
function load(){
 loadSponsors();
 api('earnings').then(function(j){var h='<p><b>Total: '+$$(j.total||0)+'</b> (real payments only)'+(j.test&&j.test.n?' · test orders ignored: '+j.test.n:'')+'</p><table><tr><th>Product</th><th>Sold</th><th>Total</th></tr>';
  (j.rows||[]).forEach(function(r){h+='<tr><td>'+esc(r.kind+' / '+r.product)+'</td><td>'+r.n+'</td><td>'+$$(r.cents)+'</td></tr>'});h+='</table><p>By day: '+Object.keys(j.by_day||{}).sort().reverse().slice(0,10).map(function(d){return d+' '+$$(j.by_day[d])}).join(' · ')+'</p>';$('earn').innerHTML=h;
  var o='<table><tr><th>When</th><th>Order</th><th>Who</th><th>Amt</th><th>Ref</th><th>Status</th><th></th></tr>';(j.recent||[]).forEach(function(r){o+='<tr><td>'+ct(r.created_ms)+'</td><td>'+esc(r.kind+'/'+r.product)+'</td><td>'+esc(r.name||'')+'<br>'+esc(r.email)+'</td><td>'+$$(r.cents)+'</td><td>'+esc(r.ref||'')+'</td><td>'+esc(r.status)+(r.kind==='coach'?' · '+esc(r.delivery)+(r.delivery_err?' ('+esc(r.delivery_err)+')':''):'')+'</td><td>'+(r.status==='pending'?'<button class=g data-mp="'+r.id+'">Mark paid</button>':'')+(r.kind==='coach'&&r.status==='paid'?'<button class=g data-rs="'+r.id+'">Resend</button>':'')+'</td></tr>'});$('orders').innerHTML=o+'</table>';
  document.querySelectorAll('[data-mp]').forEach(function(b){b.onclick=function(){if(confirm('Mark this order paid (only if Square shows it paid)?'))api('markpaid',{id:b.dataset.mp}).then(load)}});
  document.querySelectorAll('[data-rs]').forEach(function(b){b.onclick=function(){api('resend',{id:b.dataset.rs}).then(function(){flash('Will resend within a minute.')})}})});
 api('queue').then(function(j){var c=j.cfg||{};$('s_name').value=c.show_name||'';$('s_tag').value=c.tagline||'';$('s_time').value=c.show_time||'';$('s_end').value=c.end_time||'';$('s_lock').value=c.lock_min||'';$('s_extra').value=((c.extra_cents||500)/100);$('s_on').value=c.enabled?1:0;
  var s='<h3>Shows</h3><table><tr><th>Show</th><th>Start</th><th>Length</th><th>Status</th></tr>';(j.shows||[]).forEach(function(r){s+='<tr><td>'+esc(r.id)+'</td><td>'+ct(r.start_ms)+'</td><td>'+Math.round(r.dur_ms/60000)+' min</td><td>'+esc(r.status)+'</td></tr>'});$('shows').innerHTML=s+'</table>';
  var q='<h3>Songs</h3><table><tr><th>Song</th><th>Artist / email</th><th>Spot</th><th>Status</th><th></th></tr>';(j.subs||[]).forEach(function(r){q+='<tr><td><b>'+esc(r.title)+'</b>'+(r.explicit?' <small>[E]</small>':'')+'<br><small>'+Math.round(r.duration_s||0)+'s · '+ct(r.created_ms)+'</small></td><td>'+esc(r.artist)+'<br><small>'+esc(r.email)+'</small></td><td>'+esc(r.tier)+(r.kind==='extra'?' + extra':'')+(r.paid_cents?'<br>'+$$(r.paid_cents):'')+'</td><td>'+esc(r.status)+(r.status==='played'?'<br>'+(r.vote_count?Number(r.avg_score).toFixed(1)+' ('+r.vote_count+')':'no votes'):'')+'</td><td>'+(r.status!=='played'?'<button class=r data-rm="'+r.id+'">Remove</button>':'')+(r.status!=='pending'?' <a href="/api/show/audio/'+r.id+'" target=_blank>▶</a>':'')+'</td></tr>'});$('queue').innerHTML=q+'</table>';
  document.querySelectorAll('[data-rm]').forEach(function(b){b.onclick=function(){if(confirm('Remove this song from the show?'))api('remove',{id:b.dataset.rm}).then(function(x){flash(x.ok?'Removed.':x.error,!x.ok);load()})}})});
 api('mails').then(function(j){var m='<table><tr><th>When</th><th>To</th><th>Subject</th><th>Status</th></tr>';(j.mails||[]).forEach(function(r){m+='<tr><td>'+ct(r.ts)+'</td><td>'+esc(r.to_addr)+'</td><td>'+esc(r.subject)+'</td><td>'+esc(r.status)+'</td></tr>'});$('mails').innerHTML=m+'</table>'})}
function chat(){api('chat',{op:'list'}).then(function(j){if(!j.ok){$('chatbox').innerHTML='<p class=bad>'+esc(j.error||'Chat service unavailable')+'</p>';return}
  $('chatn').textContent='('+j.viewers+' connected)';
  var users=j.users;
  if(!users&&j.nicks){var g={};(j.nicks||[]).forEach(function(r){var k=r.nick||'';if(!g[k])g[k]={nick:k,emails:[],current_emails:[]};if(r.email&&g[k].emails.indexOf(r.email)<0)g[k].emails.push(r.email);g[k].current_emails=g[k].emails.slice()});users=Object.keys(g).map(function(k){return g[k]})}
  var u='<h3>Usernames and emails</h3>';
  if(!(users||[]).length)u+='<p>None yet.</p>';
  else{u+='<table><tr><th>Username</th><th>Email(s) tied to this name</th></tr>';(users||[]).forEach(function(r){u+='<tr><td><b>'+esc(r.nick)+'</b></td><td>'+esc((r.emails||[]).join(', '))+'</td></tr>'});u+='</table>'}
  $('chatnicks').innerHTML=u;
  var h='<table><tr><th>When</th><th>Who</th><th>Message</th><th></th></tr>';(j.msgs||[]).slice(0,80).forEach(function(m){h+='<tr'+(m.del?' style="opacity:.45"':'')+'><td>'+ct(m.ts)+'</td><td>'+esc(m.nick)+(m.email?'<br><small>'+esc(m.email)+'</small>':'')+'<br><small>'+esc(m.vid)+' / '+esc(m.iph)+'</small></td><td>'+esc(m.text)+(m.del?' <small>(deleted)</small>':'')+'</td><td>'+(m.del?'':'<button class=r data-cd="'+m.id+'">Delete</button> <button class=r data-cb="'+m.id+'">Ban</button>')+'</td></tr>'});$('chatbox').innerHTML=h+'</table>';
  var b='<h3>Banned devices / IPs</h3>'+((j.bans||[]).length?'<table><tr><th>Type</th><th>ID</th><th>Since</th><th></th></tr>'+j.bans.map(function(x){return '<tr><td>'+esc(x.kind)+'</td><td><small>'+esc(String(x.val).slice(0,12))+'</small></td><td>'+ct(x.ts)+'</td><td><button class=g data-ub="'+esc(x.kind)+'|'+esc(x.val)+'">Unban</button></td></tr>'}).join('')+'</table>':'<p>None.</p>');$('chatbans').innerHTML=b;
  document.querySelectorAll('[data-cd]').forEach(function(x){x.onclick=function(){api('chat',{op:'delete',id:+x.dataset.cd}).then(chat)}});
  document.querySelectorAll('[data-cb]').forEach(function(x){x.onclick=function(){if(confirm('Ban this device and IP from chat and delete their messages?'))api('chat',{op:'ban',id:+x.dataset.cb}).then(chat)}});
  document.querySelectorAll('[data-ub]').forEach(function(x){x.onclick=function(){var a=x.dataset.ub.split('|');api('chat',{op:'unban',kind:a[0],val:a[1]}).then(chat)}})})}
$('chatrefresh').onclick=chat;$('chatclear').onclick=function(){if(confirm('Clear the whole chat for everyone?'))api('chat',{op:'clear'}).then(chat)};
$('save').onclick=function(){api('settings',{show_name:$('s_name').value,tagline:$('s_tag').value,show_time:$('s_time').value,end_time:$('s_end').value,lock_min:$('s_lock').value,extra_dollars:$('s_extra').value,enabled:$('s_on').value==='1'}).then(function(x){flash(x.ok?'Saved.':x.error,!x.ok);load()})};
$('testgo').onclick=function(){api('settings',{test_start_in_s:$('t_in').value,test_len_min:$('t_len').value}).then(function(x){flash(x.ok?'Test show scheduled. Needs at least one song or host song in the library.':x.error,!x.ok)})};
$('tick').onclick=function(){fetch('/api/show/tick',{method:'POST',credentials:'same-origin'}).then(function(r){return r.json()}).then(function(){flash('Done.');load()})};
load();chat();setInterval(chat,15000);

function showTab(name){
  ['show','meg','cohost'].forEach(function(t){
    var el=$('tab-'+t); if(el)el.hidden=(t!==name);
    var b=document.querySelector('.tab[data-tab="'+t+'"]');
    if(b)b.className='tab'+(t===name?' on':'');
  });
  if(name==='meg') history.replaceState({},'',location.pathname+'#megs-dashboard');
  else if(name==='cohost') history.replaceState({},'',location.pathname+'#cohost-settings');
  else history.replaceState({},'',location.pathname);
}
document.querySelectorAll('.tab[data-tab]').forEach(function(b){b.onclick=function(){showTab(b.dataset.tab)}});
(function(){
  var h=(location.hash||'').replace('#','');
  if(h==='megs-dashboard'||h==='meg') showTab('meg');
  else if(h==='cohost-settings'||h==='cohost') showTab('cohost');
})();

function fillOfficial(p){
  if(!p)return;
  $('c_name').value=p.display_name||'';
  $('c_badge_text').value=p.badge_text||'';
  $('c_badge_emoji').value=p.badge_emoji||'';
  $('c_badge_color').value=p.badge_color||'#7b3ff2';
  $('c_title').value=p.title_on_air||'';
  $('c_ref').value=p.sponsor_ref||'meg';
  $('c_perk').value=p.submission_perk||'unlimited_free';
  $('c_share_num').value=p.share_num||1;
  $('c_share_den').value=p.share_den||3;
  $('c_enabled').value=p.enabled===false?'0':'1';
  $('c_emails').value=(p.perk_emails||[]).join(', ');
  $('c_artists').value=(p.perk_artists||[]).join(', ');
}
function officialBody(){
  return {
    action:'save',
    display_name:$('c_name').value,
    badge_text:$('c_badge_text').value,
    badge_emoji:$('c_badge_emoji').value,
    badge_color:$('c_badge_color').value,
    title_on_air:$('c_title').value,
    sponsor_ref:$('c_ref').value,
    submission_perk:$('c_perk').value,
    share_num:+$('c_share_num').value,
    share_den:+$('c_share_den').value,
    enabled:$('c_enabled').value==='1',
    perk_emails:$('c_emails').value.split(',').map(function(s){return s.trim()}).filter(Boolean),
    perk_artists:$('c_artists').value.split(',').map(function(s){return s.trim()}).filter(Boolean)
  };
}
fetch('/api/show/admin/cohost-settings',{credentials:'same-origin'}).then(function(r){return r.json()}).then(function(j){if(j&&j.ok)fillOfficial(j.profile)});
$('c_save').onclick=function(){
  api('cohost-settings',officialBody()).then(function(j){
    flash(j.ok?'Co-host settings saved.':(j.error||'Failed'),!j.ok);
    if(j.profile)fillOfficial(j.profile);
  });
};
$('c_revoke').onclick=function(){
  if(!confirm("Revoke the co-host sign-in? The old link will stop working."))return;
  api('cohost-token',{action:'revoke'}).then(function(j){flash(j.ok?"The co-host pass was revoked.":(j.error||'Failed'),!j.ok);$('c_tok').textContent=''});
};
$('c_regen').onclick=function(){
  if(!confirm("Make a new co-host pass? The old link stops working. The new link is shown once below."))return;
  api('cohost-token',{action:'regenerate'}).then(function(j){
    if(j&&j.ok&&j.url){$('c_tok').innerHTML='New sign-in (copy now, it will not be shown again): <input style="width:100%" readonly value="'+esc(j.url)+'">'}
    else flash((j&&j.error)||'Failed',true);
  });
};
$('c_replace').onclick=function(){
  if(!confirm("Replace the co-host with this new name and a new pass? The old pass stops working. Their payout method is cleared so the new person can set their own. Payout amounts already sent stay in the history."))return;
  var b=officialBody(); b.action='replace';
  api('cohost-settings',b).then(function(j){
    if(j&&j.ok){
      flash('Co-host replaced. Copy the new sign-in now.');
      if(j.profile)fillOfficial(j.profile);
      if(j.url)$('c_tok').innerHTML='New sign-in (copy now, it will not be shown again): <input style="width:100%" readonly value="'+esc(j.url)+'">';
    } else flash((j&&j.error)||'Failed',true);
  });
};

</script></body></html>`;
