// Real-time connection (WebSocket): live chat and the shared show-state push. Falls back to polling if it cannot connect.
// Chat always lives on the show domain, even if this page was opened on dannyreese70.com.
(function(){
var SHOW_CHAT='https://liveonairradiomusicreview.com';
var R=DR70.rt={h:{},q:{},fresh:0,ws:null,open:false};
R.on=function(t,f){
  R.h[t]=f;
  var q=R.q[t];
  if(q&&q.length){var n=q.slice();R.q[t]=[];n.forEach(function(m){try{f(m)}catch(e){}})}
};
R.send=function(o){if(R.ws&&R.open){try{R.ws.send(JSON.stringify(o));return true}catch(e){}}return false};
var back=1000;
function url(){
  var origin=window.DR70_CHAT_ORIGIN||SHOW_CHAT;
  var u=String(origin||'').replace(/\/$/,'');
  var base=u?u.replace(/^http/,'ws'):((location.protocol==='https:'?'wss:':'ws:')+'//'+location.host);
  var s='';
  try{s=sessionStorage.getItem('dr70staffsess')||''}catch(e){}
  var wantChat=!!(document.getElementById('chat')||document.getElementById('dash-chat-log'));
  var onDesk=/(^|\/)cohost\/?$/.test(location.pathname||'');
  return base+'/chat/ws?v='+encodeURIComponent(DR70.voter())+'&c='+(wantChat?1:0)+(s?'&s='+encodeURIComponent(s):'')+(onDesk?'&view=1':'')
}
function deliver(m){
  var f=R.h[m.t];
  if(f){try{f(m)}catch(e){}return}
  if(m.t==='hist'){R.q.hist=[m];return}
  if(m.t==='msg'||m.t==='del'||m.t==='clear'||m.t==='err'){
    var q=R.q[m.t]||(R.q[m.t]=[]);
    q.push(m);
    if(q.length>200)q.shift();
  }
}
function retry(){setTimeout(connect,back);back=Math.min(back*2,20000)}
function connect(){
  var ws;try{ws=new WebSocket(url())}catch(e){return retry()}
  R.ws=ws;
  ws.onopen=function(){R.open=true;back=1000;if(R.h.open)R.h.open()};
  ws.onmessage=function(ev){var m;try{m=JSON.parse(ev.data)}catch(e){return}if(m.t==='state')R.fresh=Date.now();deliver(m)};
  ws.onclose=function(){R.open=false;if(R.h.close)R.h.close();retry()};
  ws.onerror=function(){try{ws.close()}catch(e){}};
}
connect();
})();
