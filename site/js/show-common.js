/* Shared helpers for the show pages: song analysis (length, tempo, loudness) and photo resize, all in the browser. */
(function(){
var W=window;
W.DR70={
  esc:function(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})},
  voter:function(){var v=null;try{v=localStorage.getItem('dr70voter')}catch(e){}if(!v){var m=document.cookie.match(/(?:^|; )dr70v=([a-z0-9-]+)/);if(m)v=m[1]}if(!v){v=(crypto.randomUUID?crypto.randomUUID():String(Math.random()).slice(2)+Date.now().toString(36)).toLowerCase();try{localStorage.setItem('dr70voter',v)}catch(e){}}document.cookie='dr70v='+v+'; Max-Age=31536000; Path=/; SameSite=Lax; Secure';return v},
  fmt:function(s){s=Math.max(0,Math.round(s));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')},
  resizePhoto:function(file,max){
    return new Promise(function(res,rej){
      var img=new Image(),u=URL.createObjectURL(file);
      img.onload=function(){
        var r=Math.min(1,max/Math.max(img.width,img.height)),w=Math.round(img.width*r),h=Math.round(img.height*r);
        var c=document.createElement('canvas');c.width=w;c.height=h;var x=c.getContext('2d');x.fillStyle='#111';x.fillRect(0,0,w,h);x.drawImage(img,0,0,w,h);
        var q=.86;(function go(){c.toBlob(function(b){if(b&&b.size>1400000&&q>.4){q-=.12;go()}else{URL.revokeObjectURL(u);b?res(b):rej(new Error('photo'))}},'image/jpeg',q)})();
      };
      img.onerror=function(){URL.revokeObjectURL(u);rej(new Error('That photo could not be read. Try a JPG or PNG.'))};
      img.src=u;
    });
  },
  analyze:async function(file){
    /* returns {duration,rms,peak,tempo,tempoConf,range,clip,lead,tail,channels} or {duration} if decode fails */
    var out={},AC=W.AudioContext||W.webkitAudioContext;
    try{var a=new Audio();a.preload='metadata';var u=URL.createObjectURL(file);a.src=u;
      await new Promise(function(r){a.onloadedmetadata=r;a.onerror=r;setTimeout(r,4000)});
      if(isFinite(a.duration))out.duration=a.duration;URL.revokeObjectURL(u)}catch(e){}
    if(!AC||file.size>14*1048576)return out;
    try{
      var ctx=new AC({sampleRate:22050}),buf=await ctx.decodeAudioData(await file.arrayBuffer());try{ctx.close()}catch(e){}
      var sr=buf.sampleRate,n=buf.length,ch=buf.numberOfChannels,d0=buf.getChannelData(0),d1=ch>1?buf.getChannelData(1):null;
      out.duration=n/sr;out.channels=ch;
      var sum=0,peak=0,clip=0,hop=512,frames=Math.floor(n/hop),en=new Float32Array(frames);
      for(var f=0;f<frames;f++){var e=0;for(var i=f*hop,j=i+hop;i<j;i++){var v=d1?(d0[i]+d1[i])*.5:d0[i],av=Math.abs(v);e+=v*v;if(av>peak)peak=av;if(av>=.999)clip++}sum+=e;en[f]=e/hop}
      out.rms=10*Math.log10(Math.max(sum/(frames*hop),1e-10));out.peak=20*Math.log10(Math.max(peak,1e-6));out.clip=clip/(frames*hop);
      var fps=sr/hop,blk=Math.round(fps),bl=[];for(var b=0;b+blk<=frames;b+=blk){var s=0;for(var k=b;k<b+blk;k++)s+=en[k];bl.push(10*Math.log10(Math.max(s/blk,1e-10)))}
      var act=bl.filter(function(x){return x>-60}).sort(function(a,b){return a-b});
      if(act.length>5)out.range=act[Math.floor(act.length*.95)]-act[Math.floor(act.length*.1)];
      var thr=Math.pow(10,-50/10),lead=0;for(lead=0;lead<frames&&en[lead]<thr;lead++);out.lead=lead/fps;
      var tail=0;for(tail=0;tail<frames&&en[frames-1-tail]<thr;tail++);out.tail=tail/fps;
      var on=new Float32Array(frames),mean=0;for(var q=1;q<frames;q++){var dd=Math.sqrt(en[q])-Math.sqrt(en[q-1]);on[q]=dd>0?dd:0;mean+=on[q]}mean/=frames;for(q=0;q<frames;q++)on[q]=Math.max(0,on[q]-mean);
      var best=0,bl2=0,tot=0,cnt=0,L=Math.min(frames-1,Math.round(fps*60/55));
      var ac=function(lag){var s=0;for(var i=0;i+lag<frames;i++)s+=on[i]*on[i+lag];return s/(frames-lag)};
      var a0=ac(0)||1;
      for(var bpm=70;bpm<=180;bpm++){var lag=Math.round(fps*60/bpm),val=ac(lag)/a0;var w=1-Math.abs(Math.log2(bpm/110))*.18;val*=w;tot+=val;cnt++;if(val>best){best=val;bl2=bpm}}
      if(bl2){out.tempo=bl2;out.tempoConf=Math.min(1,Math.max(0,(best/(tot/cnt)-1)/4))}
    }catch(e){}
    return out;
  }
};
})();

DR70.qr=function(el,text,size){try{var q=qrcode(0,'M');q.addData(text);q.make();el.innerHTML=q.createImgTag(Math.max(2,Math.floor(size/(q.getModuleCount()+8))),4);var i=el.firstChild;if(i){i.style.width=size+'px';i.style.height=size+'px';i.alt='QR code: vote at liveonairradiomusicreview.com/vote'}}catch(e){}};

DR70.radioLive=false;
DR70.radioListen='https://free.my-control-panel.eu/public/free_live_on_air_radio_music_review_24c66';
(function(){
  function apply(live){
    DR70.radioLive=!!live;
    var el=document.getElementById('radio-now');
    if(el)el.hidden=!DR70.radioLive;
    document.querySelectorAll('[data-radio-live]').forEach(function(x){x.hidden=!DR70.radioLive});
  }
  function poll(){
    fetch('https://liveonairradiomusicreview.com/api/show/radio',{cache:'no-store'}).then(function(r){return r.json()}).then(function(j){
      if(j&&j.listen)DR70.radioListen=j.listen;
      apply(j&&j.live);
    }).catch(function(){apply(false)});
  }
  poll();
  setInterval(poll,8000);
})();

(function(){
  var opts=[
    ['https://liveonairradiomusicreview.com/submit/?tier=cut','Cut the Line','$10','Your song plays ahead of all the free songs.'],
    ['https://liveonairradiomusicreview.com/submit/?tier=super','Super Cut the Line','$40','Your song jumps to the very front and plays first.'],
    ['https://liveonairradiomusicreview.com/coaching/?p=bundle','Super Cut Bundle','$99','Super Cut the Line, plus a Full Review and a Get Heard Plan.'],
    ['https://liveonairradiomusicreview.com/submit/','Free Spot','Free','Your song waits its turn in the free line.']
  ];
  function build(){
    var d=document.createElement('div');d.id='tier-pop';d.className='tier-pop';d.hidden=true;d.setAttribute('role','dialog');d.setAttribute('aria-modal','true');d.setAttribute('aria-label','Pick your spot');
    d.innerHTML='<div class="tier-card"><button type="button" class="tier-x" aria-label="Close">✕</button><h2>Pick your spot</h2><p class="small">Every song plays in full, LIVE ON AIR, and the people vote.</p><div class="tier-list">'+opts.map(function(o){return '<a class="tier-opt" href="'+o[0]+'"><span class="tier-n">'+o[1]+'</span><span class="tier-p">'+o[2]+'</span><span class="tier-d">'+o[3]+'</span></a>'}).join('')+'</div></div>';
    document.body.appendChild(d);
    d.addEventListener('click',function(e){if(e.target===d||e.target.className==='tier-x')d.hidden=true});
    document.addEventListener('keydown',function(e){if(e.key==='Escape')d.hidden=true});
    return d;
  }
  document.addEventListener('click',function(e){
    var a=e.target.closest&&e.target.closest('a.btn');if(!a)return;
    var h=a.getAttribute('href')||'';if(!/[?&]tier=(cut|super)\b/.test(h))return;
    e.preventDefault();var d=document.getElementById('tier-pop')||build();d.hidden=false;var f=d.querySelector('.tier-opt');if(f)f.focus();
  });
})();

(function(){
  var BASE='https://liveonairradiomusicreview.com/img/';
  var LIST=[
    {id:'guitar',file:'show-sticker-guitar.svg',alt:'Guitar'},
    {id:'mic',file:'show-sticker-mic.svg',alt:'Microphone'},
    {id:'headphones',file:'show-sticker-headphones.svg',alt:'Headphones'},
    {id:'drums',file:'show-sticker-drums.svg',alt:'Drums'},
    {id:'keys',file:'show-sticker-keys.svg',alt:'Piano keys'},
    {id:'sax',file:'show-sticker-sax.svg',alt:'Saxophone'},
    {id:'horn',file:'show-sticker-horn.svg',alt:'Horn'},
    {id:'vinyl',file:'show-sticker-vinyl.svg',alt:'Vinyl record'},
    {id:'radio',file:'show-sticker-radio.svg',alt:'Radio'},
    {id:'notes',file:'show-sticker-notes.svg',alt:'Music notes'},
    {id:'fire',file:'show-sticker-fire.svg',alt:'Fire'},
    {id:'heart',file:'show-sticker-heart.svg',alt:'Heart'},
    {id:'star',file:'show-sticker-star.svg',alt:'Star'},
    {id:'clap',file:'show-sticker-clap.svg',alt:'Clap'},
    {id:'thumb',file:'show-sticker-thumb.svg',alt:'Thumbs up'},
    {id:'rock',file:'show-sticker-rock.svg',alt:'Rock on'},
    {id:'cowboy',file:'show-sticker-cowboy.svg',alt:'Cowboy hat'},
    {id:'truck',file:'show-sticker-truck.svg',alt:'Truck'},
    {id:'party',file:'show-sticker-party.svg',alt:'Party'},
    {id:'cake',file:'show-sticker-cake.svg',alt:'Birthday cake'},
    {id:'trophy',file:'show-sticker-trophy.svg',alt:'Trophy'},
    {id:'sparkle',file:'show-sticker-sparkle.svg',alt:'Sparkle'},
    {id:'vote',file:'show-sticker-vote.svg',alt:'Vote'},
    {id:'water',file:'show-sticker-water.svg',alt:'Water'},
    {id:'wave',file:'show-sticker-wave.svg',alt:'Welcome wave'}
  ];
  var MAP={};
  LIST.forEach(function(s){MAP[s.id]=s});
  function tokenOk(id){return /^[a-z0-9_-]+$/.test(String(id||''))}
  DR70.CHAT_STICKERS=LIST;
  DR70.chatSticker=function(id){
    id=String(id||'').toLowerCase();
    if(!tokenOk(id))return null;
    var s=MAP[id]; if(!s)return null;
    return {id:s.id, src:BASE+s.file, alt:s.alt, token:'[sticker:'+s.id+']'};
  };
  DR70.hasChatSticker=function(text){return /\[sticker:[a-z0-9_-]+\]/.test(String(text||''))};
  DR70.formatChatText=function(text, allowLinks){
    var esc=DR70.esc;
    var html=esc(text);
    if(allowLinks){
      html=html.replace(/https:\/\/[^\s<]+/g,function(u){
        var clean=u.replace(/[.,;:!?)]+$/,'');
        var tail=u.slice(clean.length);
        return '<a href="'+clean+'" target="_blank" rel="noopener noreferrer">'+clean+'</a>'+tail;
      });
    }
    html=html.replace(/\[sticker:([a-z0-9_-]+)\]/g,function(_,id){
      var s=DR70.chatSticker(id);
      if(!s)return '[sticker:'+id+']';
      return '<img class="chat-sticker" src="'+esc(s.src)+'" alt="'+esc(s.alt)+'" width="96" height="96" loading="lazy">';
    });
    return html;
  };
  if(!document.getElementById('dr70-chat-sticker-css')){
    var st=document.createElement('style');
    st.id='dr70-chat-sticker-css';
    st.textContent='.chat-log img.chat-sticker,.dash-log img.chat-sticker{display:block;width:96px;height:96px;max-width:min(96px,40%);object-fit:contain;margin:4px 0;border-radius:16px;background:transparent;border:0}.dash-log img.chat-sticker{width:80px;height:80px;max-width:80px}';
    document.documentElement.appendChild(st);
  }
})();
