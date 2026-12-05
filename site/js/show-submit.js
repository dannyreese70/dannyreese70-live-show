(function(){
var f=document.getElementById('sf');if(!f)return;
var $=function(i){return document.getElementById(i)},msg=$('smsg'),btn=$('sbtn'),mode=f.dataset.mode||'show';
var photoBlob=null,pendingPhoto=null;
function say(t,err){msg.className='gmsg'+(err?' err':'');msg.style.display='block';msg.textContent=t;msg.scrollIntoView({block:'nearest'})}
fetch('/api/show/state').then(function(r){return r.json()}).then(function(j){
  document.querySelectorAll('[data-showtime]').forEach(function(e){e.textContent=j.show_label});
  document.querySelectorAll('[data-lock]').forEach(function(e){e.textContent=j.lock_min});
  document.querySelectorAll('[data-extra]').forEach(function(e){e.textContent='$'+(j.extra_price/100).toFixed(j.extra_price%100?2:0)});
}).catch(function(){});
var ph=$('photo');
if(ph)ph.onchange=async function(){
  photoBlob=null;var p=$('pprev');p.style.display='none';if(!ph.files[0])return;
  try{photoBlob=await DR70.resizePhoto(ph.files[0],900);p.src=URL.createObjectURL(photoBlob);p.style.display='block'}catch(e){say(e.message||'Photo problem',true);ph.value=''}
};
document.querySelectorAll('input[name=tier]').forEach(function(r){r.onchange=function(){document.querySelectorAll('.tierpick label').forEach(function(l){l.classList.toggle('sel',l.querySelector('input').checked)})}});
f.addEventListener('submit',async function(e){
  e.preventDefault();btn.disabled=true;say('Checking your song…');
  try{
    var fd=new FormData(f),kind=fd.get('kind');
    var file=$('audio')&&$('audio').files[0];
    if(file&&file.size>24*1048576){throw new Error('That song file is over 24 MB. Export a smaller file or paste a link.')}
    var a={};
    if(file){say('Reading your song (a few seconds)…');try{a=await DR70.analyze(file)}catch(ex){a={}}fd.set('analysis',JSON.stringify(a));if(a.duration)fd.set('duration',String(a.duration));fd.delete('audio');fd.append('audio',file,file.name)}
    else fd.delete('audio');
    var vid=$('video')&&$('video').files[0];
    if(vid){if(vid.size>24*1048576)throw new Error('That music video is over 24 MB. Export a smaller file.');fd.set('video',vid,vid.name)}
    else fd.delete('video');
    var needPhoto=(kind==='show'||kind==='extra'||fd.get('product')==='bundle');
    if(photoBlob)fd.set('photo',photoBlob,'photo.jpg');else{fd.delete('photo');if(needPhoto)throw new Error('Please add an artist photo.')}
    ['rights','terms','explicit'].forEach(function(k){fd.set(k,f.elements[k]&&f.elements[k].checked?'1':'')});
    say('Uploading… please keep this page open.');
    var j=await new Promise(function(res,rej){var x=new XMLHttpRequest();x.open('POST','/api/show/order');x.responseType='json';
      x.upload.onprogress=function(ev){if(ev.lengthComputable)say('Uploading… '+Math.round(100*ev.loaded/ev.total)+'%')};
      x.onload=function(){res(x.response||{ok:false,error:'Unexpected reply.'})};x.onerror=function(){rej(new Error('Network problem. Please try again.'))};x.send(fd)});
    if(!j.ok){
      if(j.free_limit){
        say(j.error||"You've used your 10 free spots today. Cut the Line or come back tomorrow!",true);
        var row=document.createElement('p');row.className='cta-row';row.style.marginTop='10px';
        var em=(function(){try{return window.top!==window||/embed=1/.test(location.search)}catch(e){return /embed=1/.test(location.search)}})()?'&embed=1':'';
        row.innerHTML='<a class="btn cut-sm red" href="/submit/?tier=cut'+em+'">Cut the Line</a> <a class="btn ghost cut-sm" href="/submit/?tier=super'+em+'">Super Cut (Get Played Next)</a>';
        msg.appendChild(row);btn.disabled=false;return;
      }
      throw new Error(j.error||'Something went wrong.');
    }
    if(j.paid&&j.pay_url){say('Opening secure checkout…');try{if(window.top!==window){window.top.location.href=j.pay_url;return}}catch(e){}location.href=j.pay_url}
    else{var em=(function(){try{return window.top!==window||/embed=1/.test(location.search)}catch(e){return /embed=1/.test(location.search)}})();location.href='/thanks/?id='+j.id+'&t='+j.token+(em?'&embed=1':'')}
  }catch(err){say(err.message||String(err),true);btn.disabled=false}
});
})();
