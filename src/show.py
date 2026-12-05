# DANNYREESE70 LIVE: The Music Review Show. Pages: /show/, /show/submit/, /show/coaching/, /show/terms/, /show/thanks/, /vote/.
# Backend: functions/api/show/[[path]].js (D1 SHOWDB + KV SHOWAUDIO). Browser code: src/js/show-*.js
import os, shutil, json
NAME = "DANNYREESE70 LIVE: The Music Review Show"
TAG = "Your Song. Live On Air. The People Vote."
HOURS = "every day, 4:00 PM to midnight CT"
EXPLICIT = "May contain explicit lyrics. 18+ / listener discretion advised."
V = "20261202a"

TIP_STICKY = '<div class="tip-sticky-inhead"><button type="button" class="btn tip-open tip-open-sm">Tip the Hosts</button><p class="small tip-opt">Tips are optional, no obligation. Submissions stay free.</p></div>'
TIP_TOP = '<div class="tip-top"><button type="button" class="btn tip-open">Tip the Hosts</button><p class="small tip-opt">Tips are optional, no obligation. Submissions stay free.</p></div>'
TIP_CTA = '<div class="cta-row tip-hosts"><button type="button" class="btn tip-open">Tip the Hosts</button><p class="small tip-opt">Tips are optional, no obligation. Submissions stay free.</p></div>'
TIP_CHAT = '<p class="chat-tip-row"><button type="button" class="btn tip-open tip-open-chat">Tip the Hosts</button></p>'
TIP_PANEL = '<section id="tip-panel" hidden aria-hidden="true">\n<div class="tip-panel-bar"><b>Tip the Hosts</b><button type="button" class="btn" id="tip-panel-close">Close</button></div>\n<form id="tip-form" class="tip-form">\n<p class="small tip-opt">Tips are optional, no obligation. Submissions stay free.</p>\n<p>If you\'d like to leave a tip for Danny and Meg, pick an amount below.</p>\n<div class="tip-amts" role="group" aria-label="Tip amount">\n<button type="button" class="btn tip-amt" data-cents="200">$2</button>\n<button type="button" class="btn tip-amt" data-cents="500">$5</button>\n<button type="button" class="btn tip-amt" data-cents="1000">$10</button>\n<button type="button" class="btn tip-amt" data-cents="2000">$20</button>\n<button type="button" class="btn tip-amt" data-cents="custom">Custom</button>\n</div>\n<label class="tip-custom-wrap" id="tip-custom-wrap" hidden>Custom amount (US dollars)\n<input id="tip-custom" type="number" min="1" max="500" step="1" inputmode="decimal" placeholder="1 to 500">\n</label>\n<label>Your name (optional) <input id="tip-name" maxlength="80" autocomplete="name" placeholder="Name"></label>\n<label>A short message (optional) <textarea id="tip-msg" maxlength="160" rows="3" placeholder="Thanks for the show"></textarea></label>\n<label>Email (optional, for a receipt) <input id="tip-email" type="email" maxlength="80" autocomplete="email" placeholder="you@email.com"></label>\n<input type="text" name="hp_website" id="tip-hp" class="tip-hp" tabindex="-1" autocomplete="off">\n<button type="submit" class="btn big red" id="tip-go">Continue to checkout</button>\n<p class="small" id="tip-err" role="status"></p>\n</form>\n</section>'
SHOW_CSS = """
/* ---- DANNYREESE70 LIVE show ---- */
.show-page .sticky{display:none!important}
.sh-head{background:#0b0b0b;border-bottom:3px solid var(--gold);position:sticky;top:0;z-index:50}
.sh-bar{max-width:1180px;margin:0 auto;padding:8px 14px;display:flex;align-items:center;gap:18px;flex-wrap:wrap}
.sh-logo{display:flex;align-items:center;gap:10px;text-decoration:none;color:#fff}
.sh-logo img{width:46px;height:46px;border-radius:50%;display:block}
.sh-name{display:flex;flex-direction:column;line-height:1.1}.sh-name b{font-family:Impact,Arial Black,sans-serif;letter-spacing:2px;color:#ff3b30;font-size:25px;white-space:nowrap}.sh-name small{color:var(--gold);font-size:13px;letter-spacing:.5px;font-weight:700}
.brand-big{font-family:Impact,Arial Black,sans-serif;letter-spacing:3px;font-size:clamp(22px,5.4vw,44px);color:#ff3b30;margin:.1em 0 .15em;line-height:1.1}.brandline{font-family:Impact,Arial Black,sans-serif;letter-spacing:2px;color:#ff3b30;font-size:20px;margin:0 0 6px}
.sh-nav{display:flex;gap:6px;flex-wrap:wrap;margin-left:auto}
.sh-nav a{color:#f2efe9;text-decoration:none;padding:8px 13px;border-radius:999px;font-weight:700;font-size:15px;border:1px solid transparent}
.sh-nav a:hover{border-color:var(--gold)}.sh-nav a.on{background:var(--gold);color:#000}.sh-nav a.cta{background:#d40000;color:#fff}
@media(max-width:700px){.sh-name b{font-size:15px;letter-spacing:1px}.sh-name small{font-size:11px}.sh-logo img{width:38px;height:38px}.sh-bar{gap:8px}.sh-nav{margin-left:0;width:100%;overflow-x:auto;flex-wrap:nowrap;padding-bottom:2px}.sh-nav a{white-space:nowrap;font-size:14px;padding:7px 11px}}
.sh-foot{background:#0b0b0b;border-top:3px solid var(--gold);margin-top:40px;padding:26px 14px;text-align:center;color:#b9b2a5;font-size:14px}.sh-foot a{color:var(--gold)}.sh-foot p{margin:.4em 0}
.livegrid{display:grid;grid-template-columns:minmax(0,1fr) 370px;gap:20px;align-items:start}
@media(max-width:940px){.livegrid{grid-template-columns:minmax(0,1fr)}}
.chat{background:var(--panel);border:2px solid var(--line);border-radius:14px;padding:12px;margin:14px 0}
.chat h2{margin:0 0 8px;font-size:20px;display:flex;justify-content:space-between;align-items:baseline}.chat h2 small{font-size:13px;color:var(--muted,#b9b2a5);font-weight:600}
.chat-log{height:430px;overflow-y:auto;background:#0d0d0d;border:1px solid var(--line);border-radius:10px;padding:8px 10px;font-size:15px;line-height:1.35;word-break:break-word}
@media(max-width:940px){.chat-log{height:320px}}
.chat-log div{margin:0 0 6px}.chat-log b{color:var(--gold)}.chat-log .me b{color:#7fd1ff}.chat-log i{font-style:normal;color:#777;font-size:11px;margin-left:6px}
.chat-log .sys{color:#999;font-style:italic;text-align:center}
.chat-err{color:#ff8a80;font-size:13px;min-height:1.3em;margin:4px 0}
.chat-mod{display:flex;gap:8px;align-items:flex-start;background:linear-gradient(180deg,#2a2008,#1a1408);border:1px solid var(--gold);border-radius:10px;padding:8px 10px;margin:0 0 8px;color:#f2efe9;box-shadow:0 0 0 1px rgba(255,193,7,.15),0 4px 12px rgba(0,0,0,.35)}
.chat-mod-ico{font-size:18px;line-height:1.2;flex:none;filter:drop-shadow(0 0 4px rgba(255,193,7,.45))}
.chat-mod p{margin:0;font-size:13px;line-height:1.35;font-weight:600}
.chat-mod b{color:var(--gold);font-weight:800;letter-spacing:.3px}

.chat-log .role-host b{color:#ffc107}
.chat-log .role-cohost b{color:#d7b3ff}
.chat-badge{display:inline-block;font-size:11px;font-weight:800;letter-spacing:.3px;border-radius:999px;padding:1px 7px;margin-left:4px;vertical-align:middle}
.chat-badge.host{background:#5a4300;color:#ffc107;border:1px solid #ffc107}
.chat-badge.cohost{background:#3b2158;color:#e6d4ff;border:1px solid #c9a0ff}
.chat-log a{color:#7fd1ff;word-break:break-all}
.chat-msg-tools{display:inline-flex;gap:4px;margin-left:8px;flex-wrap:wrap}
.chat-msg-tools button{font:11px system-ui,sans-serif;background:#222;color:#ffc107;border:1px solid #555;border-radius:6px;padding:2px 6px;cursor:pointer}
#chat-view-banner{display:none;background:#3a2a00;border:2px solid #ffc107;color:#ffc107;font-weight:800;text-align:center;padding:6px 8px;border-radius:8px;margin:0 0 8px}
#chat-view-banner[data-on="1"],#chat-view-banner:not([hidden]){display:block}
#chat-quick-posts{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 8px}
#chat-quick-posts[hidden],#chat-staff[hidden],#chat-host-tools[hidden],#chat-desk-link[hidden],#chat-view-banner[hidden]{display:none}
#chat-quick-posts button{font:13px system-ui,sans-serif;font-weight:700;background:#1a1a1a;color:#ffc107;border:1px solid #ffc107;border-radius:8px;padding:6px 8px;cursor:pointer}
#chat-staff{margin:8px 0;padding:8px;border:1px solid #333;border-radius:8px}
#chat-host-tools input{width:100%;margin:4px 0}
#chat-desk-link{display:inline-block;margin:6px 0;font-weight:700;color:#c9a0ff}
.chat form{display:flex;flex-direction:column;gap:6px}
.chat form input,.chat-compose input{padding:10px;border-radius:8px;border:1px solid var(--line);background:#1a1a1a;color:#fff;font-size:16px;min-width:0}
.chat form #chat-nick{width:100%}
.chat form .btn{padding:10px 18px}
.chat-quick{display:flex;gap:6px;margin:2px 0 8px;flex-wrap:nowrap}
.chat-quick button{flex:1;min-width:44px;min-height:44px;border-radius:10px;border:1px solid var(--line);background:#1a1a1a;font-size:22px;line-height:1;cursor:pointer;padding:0;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
.chat-quick button:hover,.chat-quick button:focus-visible{border-color:var(--gold);background:#222;outline:none}
.chat-compose{display:grid;grid-template-columns:44px minmax(0,1fr) auto;gap:6px;position:relative;align-items:stretch}
.chat-emoji-btn{min-width:44px;min-height:44px;border-radius:10px;border:1px solid var(--line);background:#1a1a1a;font-size:22px;line-height:1;cursor:pointer;padding:0;color:#fff;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
.chat-emoji-btn[aria-expanded="true"],.chat-emoji-btn:hover,.chat-emoji-btn:focus-visible{border-color:var(--gold);background:#222;outline:none}
.chat-emoji-pick{display:none;position:absolute;left:0;right:0;bottom:calc(100% + 6px);background:#141414;border:1px solid var(--gold);border-radius:12px;padding:8px;max-height:min(280px,50vh);overflow-y:auto;z-index:30;box-shadow:0 10px 28px rgba(0,0,0,.6)}
.chat-emoji-pick.open{display:block}
.chat-emoji-pick .g{margin:0 0 8px}.chat-emoji-pick .g:last-child{margin:0}
.chat-emoji-pick b{display:block;color:#8d877c;font-size:11px;letter-spacing:.6px;text-transform:uppercase;margin:0 4px 4px;font-weight:700;font-family:inherit}
.chat-emoji-pick .row{display:grid;grid-template-columns:repeat(auto-fill,minmax(44px,1fr));gap:4px}
.chat-emoji-pick button{min-width:44px;min-height:44px;font-size:24px;line-height:1;border:0;background:transparent;border-radius:8px;cursor:pointer;padding:0;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
.chat-emoji-pick button:hover,.chat-emoji-pick button:focus-visible{background:#2a2a2a;outline:none}
.chat-log .emo span{font-size:22px;letter-spacing:1px}

.tip-sticky-inhead{display:flex;align-items:center;justify-content:center;gap:10px;flex-wrap:wrap;padding:4px 12px 8px;background:#141414;border-top:1px solid #2a2a2a}
.tip-sticky-inhead .tip-open-sm{min-height:36px;padding:4px 14px;font-size:14px;width:auto;flex:0 0 auto}
.tip-sticky-inhead .tip-opt{margin:0;font-weight:600}
@media(max-width:700px){.tip-sticky-inhead .tip-opt{display:none}}
.tip-top{display:flex;flex-direction:column;align-items:center;gap:6px;text-align:center;padding:12px 14px 0;margin:0 auto;max-width:640px;width:100%}
.tip-top .tip-open,.tip-hosts .tip-open{min-height:48px;width:100%;max-width:420px}
.tip-hosts{display:flex;flex-direction:column;align-items:center;gap:6px;margin:10px auto 0;max-width:640px;width:100%;text-align:center}
.tip-hosts-sub{margin:18px auto 8px;padding:14px 12px;border:1px dashed var(--line,#444);border-radius:12px;background:#141414}
.tip-hosts-sub .tip-open-sm{min-height:40px;padding:6px 16px;font-size:15px;width:auto;max-width:100%}
.tip-opt{margin:0;color:var(--muted,#b9b2a5);font-weight:600}
.chat-tip-row{margin:8px 0 0;text-align:right}
.chat-tip-row .tip-open-chat{min-height:36px;padding:4px 12px;font-size:13px;width:auto}
#tip-panel{margin:16px auto;max-width:640px;width:100%;background:var(--panel,#161616);border:2px solid var(--gold,#ffcc00);border-radius:14px;padding:0 0 16px;scroll-margin-top:180px}
#tip-panel[hidden]{display:none!important}
.tip-panel-bar{display:flex;align-items:center;gap:12px;padding:10px 12px;border-bottom:1px solid var(--gold,#ffcc00)}
.tip-panel-bar b{flex:1;font-size:18px}
.tip-form{padding:14px 16px 0;display:flex;flex-direction:column;gap:12px}
.tip-form p{margin:0}
.tip-form label{display:flex;flex-direction:column;gap:6px;font-weight:700;font-size:14px}
#tip-custom-wrap[hidden]{display:none!important}
.tip-form input,.tip-form textarea{font:16px system-ui,sans-serif;padding:10px 12px;border-radius:10px;border:1px solid #555;background:#0d0d0d;color:#fff;width:100%;box-sizing:border-box}
.tip-amts{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.tip-amts .btn{min-height:48px}
.tip-amts .btn.sel{background:#ffcc00;color:#000;border-color:#000;box-shadow:0 0 0 3px #ffcc00,0 3px 0 #8a6a00;font-weight:800}
.tip-hp{position:absolute;left:-9999px;height:0;width:0;opacity:0}
#tip-go{min-height:52px;width:100%}
#tip-err{color:#ff8a80;min-height:1.3em}

.qrbox>div{min-width:0}.qrbox b,.caption,.lead{overflow-wrap:anywhere}
.chat .who{margin:0 0 8px;font-size:14px;color:#cfc8ba}.chat .who b{color:#7fd1ff}.chat .linkbtn{background:none;border:0;color:var(--gold);text-decoration:underline;cursor:pointer;font-size:13px;padding:0 4px}
.chat .note{font-size:12px;color:#8d877c;margin:6px 0 0}

.onair{display:inline-flex;align-items:center;gap:10px;background:#444;color:#ddd;font-weight:900;letter-spacing:3px;text-transform:uppercase;padding:8px 18px;border-radius:8px;font-size:20px;font-family:Impact,Arial Black,sans-serif}
.onair i{width:14px;height:14px;border-radius:50%;background:#999;display:inline-block}
.onair.on{background:#d40000;color:#fff;animation:onairpulse 1.1s ease-in-out infinite;box-shadow:0 0 0 0 rgba(255,0,0,.7)}
.onair.on i{background:#fff;animation:onairdot 1.1s ease-in-out infinite}
.onair.big{font-size:clamp(28px,7vw,54px);padding:12px 26px}
@keyframes onairpulse{0%{box-shadow:0 0 0 0 rgba(255,40,40,.75)}70%{box-shadow:0 0 0 18px rgba(255,40,40,0)}100%{box-shadow:0 0 0 0 rgba(255,40,40,0)}}
@keyframes onairdot{50%{opacity:.25}}
.onairband{background:linear-gradient(135deg,#2a0606,#111 60%,#2a0606);border-top:3px solid #d40000;border-bottom:3px solid #d40000;padding:26px 0;text-align:center}
.onairband h2{margin:.4em 0 .2em;font-size:clamp(26px,5vw,40px)}.onairband p{max-width:760px;margin:.4em auto}
.xnote{background:#222;border:2px solid #c0392b;color:#ffd9d4;border-radius:10px;padding:10px 14px;margin:12px 0;font-weight:600;font-size:15px}
.airrow{display:flex;align-items:center;gap:14px;flex-wrap:wrap;justify-content:flex-start;text-align:left;margin:0 0 10px}.nextcd{display:inline-flex;flex-direction:column;background:#111;border:2px solid #d40000;border-radius:8px;padding:6px 14px;line-height:1.1}.nextcd small{color:#ffcc33;font-weight:800;text-transform:uppercase;letter-spacing:1px;font-size:13px}.nextcd b{color:#fff;font-size:clamp(20px,4vw,30px);font-family:Impact,Arial Black,sans-serif;letter-spacing:1px;font-variant-numeric:tabular-nums}
.show-hero{text-align:center;padding:26px 0 10px}.show-hero h1{margin:.3em 0 .1em}
.cta-row{display:flex;gap:12px;flex-wrap:wrap;justify-content:center;margin:14px 0}.cta-row .btn{font-size:20px}
.btn.red{background:#d40000;color:#fff}.btn.red:hover{background:#ff2b2b}
.stage{position:relative;max-width:340px;margin:10px auto;background:#000;border:3px solid var(--gold);border-radius:16px;overflow:hidden}
.stage img{display:block;width:100%;aspect-ratio:1/1;object-fit:cover;background:#111}
.stage video{position:absolute;left:0;top:0;width:100%;height:100%;object-fit:contain;background:#000;z-index:0}
.stage video[hidden]{display:none!important}
.sponsor-media{max-width:340px;margin:8px auto 0;text-align:center}.sponsor-media[hidden]{display:none!important}.sponsor-media img,.sponsor-media video{display:block;margin:0 auto;max-width:100%;max-height:160px;object-fit:contain;background:#000;border:2px solid var(--gold,#ffc107);border-radius:12px}.sponsor-media small{display:block;margin-top:6px;color:var(--gold,#ffc107);font-weight:700}
.stage .seg,.stage .badges,.stage .info,.stage .tm,.stage .bar{z-index:1}
.stage .seg{position:absolute;left:10px;top:10px;background:rgba(0,0,0,.75);color:var(--gold);padding:5px 12px;border-radius:6px;font-weight:800;letter-spacing:2px;text-transform:uppercase;font-size:14px}
.stage .badges{position:absolute;right:10px;top:10px;display:flex;flex-direction:column;gap:6px;align-items:flex-end}
.xbadge{background:#b00;color:#fff;font-weight:900;padding:4px 10px;border-radius:5px;letter-spacing:2px;font-size:14px;border:2px solid #fff}
.tbadge{background:rgba(0,0,0,.75);color:#fff;padding:3px 10px;border-radius:5px;font-size:13px}
.stage .info{position:absolute;left:0;right:0;bottom:0;background:linear-gradient(transparent,rgba(0,0,0,.92) 45%);padding:40px 14px 22px;text-align:center}
.stage .info b{display:block;font-size:clamp(18px,4vw,24px);font-family:Impact,Arial Black,sans-serif;color:#fff;line-height:1.1}.stage .info span{font-size:clamp(14px,3vw,17px);color:var(--gold)}
.stage .bar{position:absolute;left:0;bottom:0;height:8px;background:var(--gold);width:0;transition:width .3s linear}
.stage .tm{position:absolute;right:10px;bottom:14px;font-size:13px;color:#ddd}
.caption{max-width:620px;margin:6px auto;text-align:center;font-size:19px;color:var(--text);min-height:2.6em;font-style:italic}
#vote-box{max-width:620px;margin:10px auto;background:var(--panel);border:2px solid var(--line);border-radius:14px;padding:14px;text-align:center}
#vote-box.on{border-color:#d40000;box-shadow:0 0 18px rgba(212,0,0,.45)}
#vote-btns{display:grid;grid-template-columns:repeat(5,1fr);gap:8px;margin:10px 0}
#vote-btns button,#v-btns button{font:inherit;font-size:26px;font-weight:800;padding:16px 0;border-radius:10px;border:2px solid var(--gold);background:#000;color:var(--gold);cursor:pointer}
#vote-btns button:disabled,#v-btns button:disabled{opacity:.35;cursor:not-allowed}
#vote-btns button.sel,#v-btns button.sel{background:var(--gold);color:#000}
.vstat{display:flex;gap:18px;justify-content:center;align-items:flex-end}.vstat b{font-size:42px;color:var(--gold);font-family:Impact,sans-serif}
#vote-hist{display:flex;gap:3px;align-items:flex-end;height:44px}#vote-hist i{display:block;width:12px;background:var(--gold);border-radius:2px 2px 0 0}
.board{list-style:none;padding:0;margin:8px 0;max-width:720px;margin-left:auto;margin-right:auto}
.board li{display:flex;gap:10px;align-items:center;padding:9px 6px;border-bottom:1px solid var(--line)}.board li.cur{background:#2a1a00;border-left:4px solid var(--gold)}
.board .n{width:28px;height:28px;border-radius:50%;background:var(--gold);color:#000;font-weight:800;display:flex;align-items:center;justify-content:center;flex:none}
.board .who{flex:1}.board .who i{color:var(--mute)}.board .tg{font-size:12px;color:var(--mute)}.board .sc{font-weight:800;color:var(--gold)}
em.xp{background:#b00;color:#fff;font-style:normal;font-size:11px;padding:1px 5px;border-radius:3px}
.countbox{text-align:center;margin:12px auto;max-width:560px;background:var(--panel);border:2px solid var(--gold);border-radius:14px;padding:16px}
.countbox #count{font-family:Impact,sans-serif;font-size:clamp(34px,9vw,60px);color:var(--gold)}
.joinbox{text-align:center;margin:12px 0}.joinbox .btn{font-size:24px;padding:18px 30px}
.qrbox{display:flex;gap:16px;align-items:center;justify-content:center;flex-wrap:wrap;background:var(--panel);border:2px solid var(--line);border-radius:14px;padding:14px;max-width:620px;margin:14px auto}
.qrbox img{background:#fff;padding:6px;border-radius:8px}.qrbox b{font-size:24px;color:var(--gold)}
.sform{display:grid;gap:14px;max-width:640px;margin:0 auto}.sform label{display:grid;gap:4px;font-weight:600}
.sform input[type=text],.sform input[type=email],.sform input[type=url],.sform textarea,.sform select{font:inherit;font-size:18px;padding:12px;border-radius:8px;border:2px solid var(--line);background:#000;color:#fff;width:100%;box-sizing:border-box}
.sform .chk{display:flex;gap:10px;align-items:flex-start;font-weight:500}.sform .chk input{width:22px;height:22px;flex:none;margin-top:3px}
.sform .hp{position:absolute;left:-9999px}
.tierpick{display:grid;gap:10px}.tierpick label{display:flex;gap:10px;align-items:flex-start;background:var(--panel);border:2px solid var(--line);border-radius:12px;padding:12px;cursor:pointer}.tierpick label.sel{border-color:var(--gold);box-shadow:0 0 0 3px rgba(255,193,7,.3)}
.tierpick input{width:22px;height:22px;margin-top:3px}.tierpick b{color:var(--gold)}
#pprev{display:none;width:140px;height:140px;object-fit:cover;border-radius:10px;border:2px solid var(--gold)}
.pcards{list-style:none;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:14px}.pcards li{margin:0}
.vote-page{max-width:480px;margin:0 auto;text-align:center;padding:10px 12px 40px}
.vote-page #v-img{width:70%;max-width:280px;aspect-ratio:1/1;object-fit:cover;border-radius:14px;border:3px solid var(--gold);background:#111}
.vote-page h1{font-size:28px;margin:.3em 0 .1em}
#v-btns{display:grid;grid-template-columns:repeat(5,1fr);gap:10px;margin:14px 0}
#v-btns button{padding:22px 0;font-size:30px}
.vstate{font-weight:800;color:#ffd0cc;margin:8px 0;min-height:1.4em}

.radio-now{background:linear-gradient(180deg,#2a2008,#14100a);border:2px solid var(--gold);border-radius:14px;padding:16px 18px;margin:16px auto;max-width:760px;text-align:center;box-shadow:0 0 0 1px rgba(255,193,7,.18),0 6px 18px rgba(0,0,0,.35)}
.radio-now p{margin:.35em 0;font-size:17px;line-height:1.4}
.radio-now .btn.radio-nolink{margin-top:6px;cursor:default;pointer-events:none}
.radio-now[hidden]{display:none!important}
.stage .stage-radio{display:block;margin-top:8px;color:#fff;font-weight:800;font-size:clamp(14px,3vw,18px);text-shadow:0 1px 4px #000}
.stage .stage-radio[hidden]{display:none}
"""

NOTICE = f'<p class="xnote">⚠ {EXPLICIT} Some songs on the show may contain strong language. Hate speech and threats are never allowed.</p>'


NEWD = "https://liveonairradiomusicreview.com"
PUB = {"/show/": "/", "/votelive/": "/vote/", "/show/submit/": "/submit/", "/show/coaching/": "/coaching/", "/show/terms/": "/terms/", "/show/thanks/": "/thanks/", "/show/sponsor/": "/sponsor/"}
NAVITEMS = [("/", "Live Show"), ("/submit/", "Submit Your Song"), ("/vote/", "Vote"), ("/coaching/", "Coaching"), ("/sponsor/", "Sponsor"), ("/terms/", "Terms")]
def fixlinks(h):
    for a, b in [("https://dannyreese70.com/votelive/", NEWD + "/vote/"), ("dannyreese70.com/votelive", "liveonairradiomusicreview.com/vote"), ("dannyreese70.com/show", "liveonairradiomusicreview.com"),
                 ("/show/submit/", "/submit/"), ("/show/coaching/", "/coaching/"), ("/show/terms/", "/terms/"), ("/show/thanks/", "/thanks/"), ("/show/sponsor/", "/sponsor/"), ('href="/show/"', 'href="/"'), ("/votelive/", "/vote/")]:
        h = h.replace(a, b)
    return h

def esc(t): return t.replace("&", "&amp;").replace('"', "&quot;").replace("<", "&lt;")

BRANDT = "Live On Air Radio Music Review"
TITLES = {"/show/": BRANDT + " | Submit Music FREE for Live Radio Airplay | DANNYREESE70 LIVE", "/votelive/": BRANDT + " | Vote Now", "/show/submit/": BRANDT + " | Submit Your Song FREE for Radio Airplay", "/show/coaching/": BRANDT + " | Artist Coaching", "/show/terms/": BRANDT + " | Submission Terms", "/show/thanks/": BRANDT + " | Thank You", "/show/sponsor/": BRANDT + " | Become a Sponsor"}

# Restored on the live show page only. A mid-day rebuild once dropped these
# because they lived only in the built HTML, not in this generator.
SHOW_PAGE_CSS = """<style>
body.sub-ov-open{overflow:hidden}
.sub-ov{position:fixed;inset:0;z-index:2000;display:flex;align-items:stretch;justify-content:center;background:rgba(0,0,0,.78);padding:0}
.sub-ov[hidden]{display:none!important}
.sub-ov-panel{display:flex;flex-direction:column;width:100%;height:100%;background:#111;color:#fff}
.sub-ov-bar{flex:none;display:flex;align-items:center;gap:12px;padding:10px 12px;background:#1a1a1a;border-bottom:2px solid #ffcc00}
.sub-ov-bar b{flex:1;font-size:16px;letter-spacing:.02em}
.sub-ov-bar .btn{padding:8px 14px;min-height:44px;font-size:16px}
.sub-ov iframe{flex:1;width:100%;border:0;background:#111;min-height:0}
@media(min-width:760px){
  .sub-ov{padding:3vh 4vw;align-items:center}
  .sub-ov-panel{width:min(740px,100%);height:min(92vh,980px);border:2px solid #ffcc00;border-radius:16px;overflow:hidden;box-shadow:0 20px 60px rgba(0,0,0,.6)}
}
.sound-ban{position:fixed;top:0;left:0;right:0;z-index:4000;background:#ffe14a;color:#000;font-weight:900;text-align:center;padding:12px 14px;font-size:clamp(17px,4.6vw,24px);line-height:1.2;letter-spacing:.01em;border-bottom:4px solid #111;box-shadow:0 6px 18px rgba(0,0,0,.45);cursor:pointer;-webkit-tap-highlight-color:transparent}
.sound-ban[hidden]{display:none!important}
body.sound-off{padding-top:var(--sound-ban-h,56px)}
body.sound-off .sh-head{top:var(--sound-ban-h,56px)}
</style>
"""
SOUND_BAN = """<div id="sound-ban" class="sound-ban" hidden role="status">🔇 Sound is off — click anywhere for sound</div>
"""
SUB_OV = """<div id="sub-ov" class="sub-ov" hidden aria-hidden="true">
<div class="sub-ov-panel" role="dialog" aria-modal="true" aria-labelledby="sub-ov-title">
<div class="sub-ov-bar"><b id="sub-ov-title">Submit Your Song</b><button type="button" class="btn" id="sub-ov-close">Close</button></div>
<iframe id="sub-ov-frame" title="Submit your song" src="about:blank"></iframe>
</div>
</div>
"""

def showlayout(oldpath, title, desc, body, bodyclass="show-page", noindex=False):
    live = oldpath == "/show/"
    show_css = SHOW_PAGE_CSS if live else ""
    sound_ban = SOUND_BAN if live else ""
    sub_ov = SUB_OV if live else ""
    tip_head = ""  # homepage cleanup: Tip the Hosts appears once in the hero
    pub = PUB.get(oldpath, oldpath); canon = NEWD + pub
    title = TITLES.get(oldpath, title)
    nav = "".join(f'<a href="{p}"{" class=\"on\"" if p == pub else ""}>{n}</a>' for p, n in NAVITEMS)
    robots = "noindex,nofollow" if noindex else "index,follow,max-image-preview:large"
    return f'''<!doctype html>
<html lang="en-US" class="nojs">
<head>
<script>document.documentElement.className='js';</script>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{esc(title)}</title>
<meta name="description" content="{esc(desc)}">
<link rel="canonical" href="{canon}"><meta name="robots" content="{robots}"><meta name="theme-color" content="#111111">
<meta property="og:type" content="website"><meta property="og:site_name" content="{BRANDT}"><meta property="og:title" content="{esc(title)}"><meta property="og:description" content="{esc(desc)}"><meta property="og:url" content="{canon}">
<meta property="og:image" content="{NEWD}/img/show-logo.png"><meta property="og:image:width" content="1000"><meta property="og:image:height" content="1000">
<meta name="twitter:card" content="summary"><meta name="twitter:title" content="{esc(title)}"><meta name="twitter:description" content="{esc(desc)}"><meta name="twitter:image" content="{NEWD}/img/show-logo.png">
<link rel="icon" href="/img/show-logo-sm.png" type="image/png"><link rel="apple-touch-icon" href="/img/show-icon-512.png">
<link rel="stylesheet" href="/style.css?v={V}">
{show_css}</head>
<body class="{bodyclass}">
{sound_ban}<header class="sh-head"><div class="sh-bar"><a class="sh-logo" href="/" aria-label="{NAME} home"><img src="/img/show-logo-sm.webp" width="46" height="46" alt=""><span class="sh-name"><b>LIVE ON AIR RADIO MUSIC REVIEW</b><small>DANNYREESE70 LIVE: The Music Review Show</small></span></a><nav class="sh-nav" aria-label="Main">{nav}</nav></div>{tip_head}</header>
<main id="main">
{fixlinks(body)}
</main>
<footer class="sh-foot"><p><b class="brandline">LIVE ON AIR RADIO MUSIC REVIEW</b><br><b>{NAME}</b><br>{TAG}</p><p>{EXPLICIT}</p><p><a href="/">Live Show</a> · <a href="https://free.my-control-panel.eu/public/free_live_on_air_radio_music_review_24c66" target="_blank" rel="noopener">24/7 Radio</a> · <a href="/submit/">Submit Your Song</a> · <a href="/vote/">Vote</a> · <a href="/coaching/">Coaching</a> · <a href="/sponsor/">Sponsor</a> · <a href="/terms/">Terms</a> · <a href="https://www.facebook.com/groups/1863685811426069" target="_blank" rel="noopener">Facebook Group</a> · <a href="https://www.youtube.com/@GetYourSongPlayedLIVE" target="_blank" rel="noopener">YouTube</a> · <a href="https://www.reddit.com/r/GetYourSongPlayedLive/" target="_blank" rel="noopener">Reddit</a> · <a href="https://www.tiktok.com/@getyoursongplayedl" target="_blank" rel="noopener">TikTok</a></p><p>&copy; 2026 DANNYREESE70. Live daily, {HOURS}.</p></footer>
{sub_ov}</body></html>'''

def onair(big=False, on=False):
    return f'<span class="onair{" big" if big else ""}{" on" if on else ""}" id="onair"><i></i><span id="onair-t">LIVE ON AIR</span></span>'


RADIO = "https://liveonairradiomusicreview.ismyradio.com"
def radio_banner():
    # Hidden until /api/show/radio says the Caster stream is actually connected.
    # Wording and look stay the same, but nothing here is a link to the radio.
    return f'''<div class="radio-now" id="radio-now" hidden role="region" aria-label="Live on the radio">
<p>📻 Live on the radio right now: <b>LIVE ON AIR RADIO MUSIC REVIEW</b> — listen at liveonairradiomusicreview.ismyradio.com</p>
<p><span class="btn radio-nolink">Listen on the radio</span></p>
</div>'''

def home_band():
    return f'''<section class="onairband reveal" aria-labelledby="show-h"><div class="wrap">
<span class="onair big on"><i></i><span>LIVE ON AIR</span></span>
<h2 id="show-h">{NAME}</h2>
<p><b>{TAG}</b></p>
<p>Get your song played live, {HOURS}. Send in your music, the crowd votes on every song, and the winner tops the leaderboard. Free to enter. <b>Cut the Line from $10.</b></p>
<p class="cta-row"><a class="btn big red" href="{NEWD}/">Watch &amp; Vote</a> <a class="btn big" href="{NEWD}/submit/">Submit Your Song</a> <a class="btn ghost" href="{NEWD}/submit/?tier=cut">Cut the Line</a> <a class="btn ghost" href="{NEWD}/coaching/">Artist Coaching</a></p>
<p class="small">{EXPLICIT}</p></div></section>'''

def build(_mainlayout, add, E, url, OUT):
    layout = lambda path, title, desc, body, og=None, bodyclass="show-page": showlayout(path, title, desc, body, bodyclass)
    # host clips + images
    src = os.path.join(os.path.dirname(os.path.abspath(__file__)), "show_host")
    if os.path.isdir(src):
        os.makedirs(os.path.join(OUT, "show", "host"), exist_ok=True)
        for f in os.listdir(src): shutil.copy(os.path.join(src, f), os.path.join(OUT, "show", "host", f))
    jsrc = os.path.join(os.path.dirname(os.path.abspath(__file__)), "js")
    jdst = os.path.join(OUT, "js")
    os.makedirs(jdst, exist_ok=True)
    if os.path.isdir(jsrc):
        for f in os.listdir(jsrc):
            if f.endswith((".js", ".json")):
                shutil.copy(os.path.join(jsrc, f), os.path.join(jdst, f))
    open(os.path.join(OUT, "js", "show-ver.txt"), "w").write(V)
    scripts = lambda *n: "".join(f'<script src="/js/{x}?v={V}" defer></script>' for x in n)
    og = "/img/og-custom-songs.jpg"

    # ---------- /show/ ----------
    body = f'''<div id="join-wrap" class="joinbox" style="display:none"><button class="btn big red" id="join" type="button">🔊 TAP HERE TO HEAR THE SHOW LIVE</button><p class="small">The show is LIVE ON AIR right now. Tap once so your phone can play the sound.</p></div>
<section class="show-hero"><div class="wrap">
<p class="airrow">{onair(True)}<span class="nextcd" id="nextcd" style="display:none"><small id="nextcd-l">Next show in</small><b id="nextcd-t"></b></span></p>
<p class="brand-big">LIVE ON AIR RADIO MUSIC REVIEW</p>
<h1 data-showname>{NAME}</h1>
<p class="lead" data-tagline>{TAG}</p>
<p class="show-sched"><b>Live {HOURS}.</b> Daily show starts at <span id="lbl-time">4:00 PM CT</span>. Vote on every song. <a href="/votelive/">Vote from your phone: dannyreese70.com/votelive</a></p>
<div class="show-stats" aria-live="polite">
<p id="listeners" class="stat-pill" style="display:none"></p>
<p id="today-stats" class="stat-pill" hidden></p>
</div>
<div class="hero-ctas">
<a class="btn song-cta" href="/show/submit/">🎤 SUBMIT YOUR SONG FREE</a>
<p class="cut-row"><a class="btn cut-sm red" href="/show/submit/?tier=cut">Cut the Line</a> <a class="btn ghost cut-sm" href="/show/submit/?tier=super">Super Cut (Get Played Next)</a></p>
<div class="sec-row"><a class="btn btn-sec" href="/show/sponsor/">Become a Sponsor</a><button type="button" class="btn tip-open btn-sec">Tip the Hosts</button></div>
<p class="small tip-opt">Tips are optional, no obligation. Submissions stay free.</p>
</div>
</div></section>
<section class="wrap">
<div class="livegrid"><div class="livemain">
<div id="live-wrap" style="display:none">
<p class="radio-live-line" data-radio-live hidden><span>📻 NOW PLAYING LIVE ON THE RADIO · LIVE ON AIR RADIO MUSIC REVIEW · Listen here</span></p>
<div class="nowrow"><div class="nowpic"><div class="stage" id="stage"><img id="stage-img" src="/img/show-logo.webp" alt="Now playing on {NAME}" width="900" height="900">
<video id="stage-vid" muted playsinline preload="metadata" hidden></video>
<div class="seg" id="stage-seg">Welcome</div><div class="badges" id="stage-badges"></div>
<div class="info"><b id="stage-name"></b><span id="stage-title"></span><span class="stage-radio" id="stage-radio" hidden></span></div><div class="tm" id="stage-time"></div><div class="bar" id="stage-bar"></div></div>
<p class="caption" id="caption"></p>
<div id="sponsor-media" class="sponsor-media" hidden><img id="sponsor-media-img" alt="" hidden><video id="sponsor-media-vid" muted playsinline loop hidden></video><small id="sponsor-media-name"></small></div>
<p class="sponsors-line" id="onair-sponsors" style="display:none"></p></div>
<div id="vote-box"><div class="vstat"><div><small>Crowd score</small><br><b id="vote-avg">–</b></div><div id="vote-hist"></div><div><small id="vote-n"></small></div></div>
<div id="vote-btns">{"".join(f'<button type="button" data-s="{i}">{i}</button>' for i in range(1,11))}</div><p id="vote-msg" class="small"></p></div></div>
</div>
<div id="up-wrap"><div class="countbox"><p class="brandline">LIVE ON AIR RADIO MUSIC REVIEW</p><p id="count-label" style="margin:0">Next show in</p><div id="count">…</div><p class="small" style="margin:6px 0 0">Live daily {HOURS}. Songs are played in order: Super Cut, Cut, Free, then Extra songs.</p></div>
</div></div><aside class="chat" id="chat" aria-label="Live chat"><h2>Live Chat <small id="chat-n">connecting…</small></h2><div id="chat-view-banner" hidden>Viewing as Meg (admin)</div><p class="who">Chatting as <b id="chat-me"></b> <span id="chat-badge" class="chat-badge" hidden></span> <button type="button" id="chat-change" class="linkbtn">Change name</button></p><p><a id="chat-desk-link" href="/cohost/" hidden>Open your Co-Host Desk</a></p><div class="chat-mod" role="status"><span class="chat-mod-ico" aria-hidden="true">🛡️</span><p><b>ChatCheck</b> is watching: <span id="chat-mod-text">cussing is OK, but no slurs, hate, threats or links. Break the rules and you&apos;re out.</span></p></div><div class="chat-log" id="chat-log" aria-live="polite"><div class="sys">Connecting to chat…</div></div><div class="chat-err" id="chat-err"></div><div class="chat-quick" id="chat-quick" role="group" aria-label="Quick reactions"></div>
<div id="chat-quick-posts" hidden role="group" aria-label="Quick posts"></div>
<div id="chat-staff" hidden>
<div id="chat-host-tools" hidden>
<button type="button" id="chat-clear" class="btn">Clear chat</button>
<label>Rules text <input id="chat-rules-input" maxlength="200" placeholder="Update the chat rules line"></label>
<button type="button" id="chat-rules-save" class="btn">Update rules</button>
<label>Unmute device id <input id="chat-unmute-id" placeholder="vid"></label>
<button type="button" id="chat-unmute" class="btn">Unmute</button>
<label>Ban or unmute email <input id="chat-ban-email" type="email" placeholder="email"></label>
<button type="button" id="chat-ban-email-btn" class="btn">Ban email</button>
<button type="button" id="chat-unmute-email-btn" class="btn">Unmute email</button>
</div>
</div>
<form id="chat-form" autocomplete="off"><label id="chat-email-wrap" class="chat-email-wrap">Your email <span class="chat-email-note">(only the host can see this)</span><input id="chat-email" type="email" maxlength="80" placeholder="you@email.com" autocomplete="email" aria-label="Your email"></label><p id="chat-nick-notice" class="chat-nick-notice" hidden>Pick your username carefully. It stays your username from now on.</p><input id="chat-nick" maxlength="20" placeholder="Pick a username" aria-label="Username" style="display:none"><div class="chat-compose"><button type="button" class="chat-emoji-btn" id="chat-emoji-btn" aria-label="Add emoji" aria-expanded="false" aria-controls="chat-emoji-pick" title="Add emoji">😀</button><input id="chat-text" maxlength="200" placeholder="Say something to the room…" aria-label="Message"><button class="btn" type="submit">Send</button><div id="chat-emoji-pick" class="chat-emoji-pick" hidden role="dialog" aria-label="Emoji picker"></div></div>{TIP_CHAT}</form><p class="note">Everyone listening is in the chat. Be cool: strong language is fine here; slurs, hate, threats and links are not.</p></aside></div>
<div class="qrbox"><div id="qr"></div><div><b>Vote from anywhere</b><br>Scan or go to <b>dannyreese70.com/votelive</b><br><span class="small">No account needed. One vote each time a song plays, including replays.</span></div></div>
<div id="lineup-wrap" style="display:none"><h2 id="lineup-title">Lineup</h2><ol class="board" id="lineup"></ol></div>
<div id="queue-wrap" style="display:none"><h2>Waiting in the queue (<span id="qcount">0</span>)</h2><ol class="board" id="queue"></ol></div>
<div id="board-wrap" style="display:none"><h2 id="board-title">Leaderboard</h2><p id="winner" class="lead center"></p><ol class="board" id="board"></ol></div>
<div class="prose"><h2>How the show works</h2><ul><li>Submit a song free, or pay to Cut the Line ($10) or Super Cut the Line ($40). Submissions are open 24/7, even during the live show.</li><li>Every song plays in full. The crowd votes 1 to 10 the whole time a song plays.</li><li>Each artist can submit up to 10 free songs a day. Cut the Line and Super Cut the Line are unlimited. You can also add one optional paid Extra Song (<span data-extra>$5</span>).</li><li>Everyone in the day's queue gets played, even if the show runs past midnight.</li></ul>
<p><a href="/show/terms/">Submission Terms</a> · <a href="/show/coaching/">Artist coaching</a> · <a href="/votelive/">Mobile vote page</a></p></div>
{NOTICE}
{radio_banner()}
</section>
{TIP_PANEL}
<script src="/js/qrcode.min.js"></script>{scripts("show-common.js","show-rt.js","show-chat.js","show-live.js","show-tip.js")}
<script>window.addEventListener('load',function(){{DR70.qr(document.getElementById('qr'),'https://liveonairradiomusicreview.com/vote/',150)}});</script>'''
    add("/show/", layout("/show/", f"{NAME} | Live Daily | Get Your Song Played", f"{TAG} Submit your song to DANNYREESE70 LIVE, a live music review show every day 4 PM to midnight CT. Free, or Cut the Line from $10.", body, og=og, bodyclass="show-page"))

    # ---------- /vote/ ----------
    vb = f'''<div class="vote-page"><p>{onair(True)}</p><p class="brand-big">LIVE ON AIR RADIO MUSIC REVIEW</p><h1 data-showname>{NAME}</h1>
<div id="v-wait"><div class="countbox"><p class="brandline">LIVE ON AIR RADIO MUSIC REVIEW</p><p style="margin:0">Next show in</p><div id="v-count" style="font-family:Impact;font-size:44px;color:var(--gold)">…</div><p class="small">Live {HOURS}. Come back and vote!</p></div>
<p><a class="btn big" href="/show/submit/">Submit Your Song</a></p></div>
<div id="v-live" style="display:none"><img id="v-img" src="/img/show-logo.webp" alt="Now playing"><p><span class="xbadge" id="v-x" style="display:none">EXPLICIT</span></p><h1 id="v-title" style="margin:.2em 0 0"></h1><p id="v-artist" class="lead" style="margin:.1em"></p>
<p class="vstate" id="v-state"></p>
<div style="display:flex;gap:14px;justify-content:center;align-items:baseline"><span>Crowd score</span><b id="v-avg" style="font-size:40px;color:var(--gold);font-family:Impact">–</b><span id="v-n"></span></div>
<div id="v-btns">{"".join(f'<button type="button" data-s="{i}">{i}</button>' for i in range(1,11))}</div><p id="v-msg" class="small"></p>
<div id="v-lineup-wrap" style="display:none;text-align:left;margin-top:18px"><h2 style="text-align:center">Tonight's songs</h2><ol class="board" id="v-lineup"></ol></div></div>
<p class="cta-row"><a class="btn" href="/show/submit/">Submit Your Song</a> <a class="btn ghost" href="/show/submit/?tier=cut">Cut the Line</a></p>
<div class="qrbox"><div id="v-qr"></div><div><b>Watch the show</b><br>dannyreese70.com/show</div></div>
<p class="small">{EXPLICIT}</p><p class="small">One vote each time a song plays, including replays. No account needed.</p></div>
<script src="/js/qrcode.min.js"></script>{scripts("show-common.js","show-rt.js","show-vote.js")}'''
    add("/votelive/", layout("/votelive/", f"Vote Now | {NAME}", "Vote live on the song playing right now on DANNYREESE70 LIVE. No account needed.", vb, og=og, bodyclass="show-page"))

    # ---------- /show/submit/ ----------
    sb = f'''<section class="show-hero"><div class="wrap"><p>{onair(True, True)}</p><p class="brand-big">LIVE ON AIR RADIO MUSIC REVIEW</p><h1>Submit Your Songs FREE for Live Radio Airplay!</h1>
<p class="lead">Your whole song played live on the air, at no cost.</p>
<p>Live {HOURS}. Submissions are open 24/7, even while the show is on.</p>{NOTICE}
{radio_banner()}
</div></section>
<section class="wrap"><form class="sform" id="sf" data-mode="show" novalidate>
<input type="hidden" name="kind" value="show">
<div class="tierpick" id="kindpick"><label class="sel"><input type="radio" name="kind" value="show" checked><span><b>My song for today's show</b><br>Up to 10 free songs a day. Cut and Super Cut are unlimited.</span></label>
<label><input type="radio" name="kind" value="extra"><span><b>Extra Song (<span data-extra>$5</span>)</b><br>One extra song, same night. Plays after all main songs. Requires a main song already in the queue (same email).</span></label></div>
<div class="tierpick" id="tierpick"><label class="sel"><input type="radio" name="tier" value="free" checked><span><b>Free</b> · standard queue. Played in order after paid spots.</span></label>
<label><input type="radio" name="tier" value="cut"><span><b>Cut the Line</b> · played ahead of the free queue.</span></label>
<label><input type="radio" name="tier" value="super"><span><b>Super Cut the Line · $40</b> · played first.</span></label></div>
<label>Artist name<input type="text" name="artist" maxlength="60" required autocomplete="name"></label>
<label>Email (we send your spot, reminder and results)<input type="email" name="email" required autocomplete="email"></label>
<label>Song title<input type="text" name="title" maxlength="80" required></label>
<label>Genre (optional)<input type="text" name="genre" maxlength="80" placeholder="Country, rock, hip hop…"></label>
<label class="chk"><input type="checkbox" name="explicit" value="1"><span>This song has explicit lyrics (cuss words). It gets an EXPLICIT badge while it plays.</span></label>
<label>Artist photo (required, shows on screen while your song plays)<input type="file" id="photo" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"><small class="hint">JPG, PNG or WebP. Up to 1.5 MB.</small></label><img id="pprev" alt="Photo preview">
<label>Song file (required)<input type="file" id="audio" name="audio" accept="audio/mpeg,audio/mp3,audio/wav,audio/x-wav,audio/mp4,audio/m4a,audio/aac,audio/flac,audio/ogg,audio/opus,audio/aiff,audio/x-aiff,audio/x-ms-wma,.mp3,.wav,.m4a,.aac,.flac,.ogg,.opus,.aiff,.aif,.wma"><small class="hint">MP3, WAV, M4A, AAC, FLAC, OGG, OPUS, AIFF or WMA. Up to 24 MB, up to 7 minutes.</small></label>
<label>…or paste a direct link to your song file (Dropbox or Google Drive share links work)<input type="url" name="link" placeholder="https://"></label>
<label>Music video (optional)<input type="file" id="video" name="video" accept="video/mp4,video/quicktime,video/webm,video/x-m4v,video/avi,video/x-msvideo,video/x-matroska,video/x-ms-wmv,.mp4,.mov,.webm,.m4v,.avi,.mkv,.wmv"><small class="hint">MP4, MOV, WEBM, M4V, AVI, MKV or WMV. Up to 24 MB. Plays in the picture box while your song is on the air. Your photo still shows if the video cannot play yet.</small></label>
<label>Your YouTube channel link (optional - we'll subscribe to you!)<input type="url" name="youtube_url" maxlength="300" placeholder="https://youtube.com/@yourchannel" autocomplete="off"><small class="hint">A channel or video link is fine. You can skip this if you don't have one.</small></label>
<label class="chk"><input type="checkbox" name="rights" value="1" required><span>I own or control all rights to this song and give permission for it to be played, reviewed and voted on during {NAME}, including the live stream, radio and video broadcasts and replays. If I upload a music video, I own or control the rights to it and give permission for it to play on screen during the show. I understand each artist can submit up to 10 free songs a day, plus one optional paid Extra Song. Cut the Line and Super Cut the Line are unlimited.</span></label>
<label class="chk"><input type="checkbox" name="terms" value="1" required><span>I agree to the <a href="/show/terms/" target="_blank">Submission Terms</a> (no refunds once played; no hate speech or threats).</span></label>
<input class="hp" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
<button class="btn big red" id="sbtn" type="submit">Submit My Song</button><div class="gmsg" id="smsg" role="status"></div>
<p class="small">Free tier: you can submit up to 10 free songs a day, and each is queued right away. Paid Cut and Super Cut are unlimited: you go to secure Square checkout, then move up the line automatically. Everyone in the day's queue gets played. Songs submitted after midnight go to the next show (Super and Cut can still join a run-over). The show starts at <span data-showtime>4:00 PM CT</span>.</p>
</form>
</section>
{scripts("show-common.js","show-submit.js")}
<script>(function(){{var q=new URLSearchParams(location.search),t=q.get('tier');if(t){{var r=document.querySelector('input[name=tier][value='+t+']');if(r){{r.checked=true;r.dispatchEvent(new Event('change'))}}}}
function k(){{var ex=document.querySelector('#kindpick input[value=extra]').checked;document.getElementById('tierpick').style.display=ex?'none':'grid';document.querySelectorAll('#kindpick label').forEach(function(l){{l.classList.toggle('sel',l.querySelector('input').checked)}})}}
document.querySelectorAll('#kindpick input').forEach(function(i){{i.onchange=k}});
document.querySelectorAll('input[type=hidden][name=kind]').forEach(function(h){{h.remove()}});k();
}})();</script>'''
    add("/show/submit/", layout("/show/submit/", f"Submit Your Song | {NAME}", "Submit your song free for live radio airplay. Indie artists in all genres: your whole song played live on the air, plus a live music review. Free music promotion, live worldwide radio 24/7.", sb, og=og, bodyclass="show-page"))

    # ---------- /show/coaching/ ----------
    cb = f'''<section class="show-hero"><div class="wrap"><p class="brand-big">LIVE ON AIR RADIO MUSIC REVIEW</p><h1>DANNYREESE70 Artist Coaching</h1><p class="lead">Written feedback and promo plans for independent artists. No calls, delivered to your email.</p></div></section>
<section class="wrap"><ul class="pcards">
<li class="offer"><h3>Quick Song Check</h3><p class="op"><b>$25</b></p><p>A short written check of your song's length, tempo, loudness and your goals, with 3 things to try.</p></li>
<li class="offer"><h3>Full Review</h3><p class="op"><b>$50</b></p><p>A detailed written review: song details, what they mean for streaming and radio, answers to your questions, and a 10-day action list.</p></li>
<li class="offer"><h3>Get Heard Plan</h3><p class="op"><b>$75</b></p><p>A written 30-day promo plan built around your genre and goals, with free actions you can start this week.</p></li>
<li class="offer"><h3>Bundle</h3><p class="op"><b>$99</b></p><p>Super Cut the Line spot on the show ($40) + Full Review ($50) + Get Heard Plan ($75). A $165 value.</p></li></ul>
<form class="sform" id="sf" data-mode="coach" novalidate>
<div class="tierpick" id="pp"><label class="sel"><input type="radio" name="product" value="check" checked><span><b>Quick Song Check · $25</b></span></label>
<label><input type="radio" name="product" value="full"><span><b>Full Review · $50</b></span></label>
<label><input type="radio" name="product" value="plan"><span><b>Get Heard Plan · $75</b> (song optional)</span></label>
<label><input type="radio" name="product" value="bundle"><span><b>Bundle · $99</b> (Super Cut + Full Review + Get Heard Plan)</span></label></div>
<input type="hidden" name="kind" value="coach">
<label>Artist name<input type="text" name="artist" maxlength="60" required></label>
<label>Email (your coaching is sent here)<input type="email" name="email" required></label>
<label>Song title<input type="text" name="title" maxlength="80"></label>
<label>Genre<input type="text" name="genre" maxlength="80" placeholder="Country, rock, hip hop…"></label>
<label>Your goals (what do you want from your music right now?)<textarea name="goals" rows="3" maxlength="600"></textarea></label>
<label>What do you want feedback on?<textarea name="feedback" rows="3" maxlength="600"></textarea></label>
<label>Anything else we should know?<textarea name="extra_note" rows="2" maxlength="600"></textarea></label>
<label>Song file. Needed for Check, Review and Bundle.<input type="file" id="audio" name="audio" accept="audio/mpeg,audio/mp3,audio/wav,audio/x-wav,audio/mp4,audio/m4a,audio/aac,audio/flac,audio/ogg,audio/opus,audio/aiff,audio/x-aiff,audio/x-ms-wma,.mp3,.wav,.m4a,.aac,.flac,.ogg,.opus,.aiff,.aif,.wma"><small class="hint">MP3, WAV, M4A, AAC, FLAC, OGG, OPUS, AIFF or WMA. Up to 24 MB, up to 7 minutes.</small></label>
<label>…or a direct link to your song file<input type="url" name="link" placeholder="https://"></label>
<div id="bundlebox" style="display:none;gap:14px;display:none"><label>Artist photo (required for the Bundle: it shows on screen while your song plays)<input type="file" id="photo" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"><small class="hint">JPG, PNG or WebP. Up to 1.5 MB.</small></label><img id="pprev" alt="Photo preview">
<label>Music video (optional)<input type="file" id="video" name="video" accept="video/mp4,video/quicktime,video/webm,video/x-m4v,video/avi,video/x-msvideo,video/x-matroska,video/x-ms-wmv,.mp4,.mov,.webm,.m4v,.avi,.mkv,.wmv"><small class="hint">MP4, MOV, WEBM, M4V, AVI, MKV or WMV. Up to 24 MB. Plays in the picture box while your song is on the air.</small></label>
<label class="chk"><input type="checkbox" name="explicit" value="1"><span>This song has explicit lyrics.</span></label>
<label class="chk"><input type="checkbox" name="rights" value="1"><span>I own or control all rights to this song and give permission for it to be played, reviewed and voted on during {NAME}, including live stream, radio and video broadcasts and replays. If I upload a music video, I own or control the rights to it and give permission for it to play on screen during the show.</span></label></div>
<label class="chk"><input type="checkbox" name="terms" value="1" required><span>I agree to the <a href="/show/terms/" target="_blank">Terms</a>. Coaching is written feedback and planning based on your answers and measurable details of your file. It is guidance, not a guarantee of results.</span></label>
<input class="hp" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
<button class="btn big red" id="sbtn" type="submit">Continue to Secure Checkout</button><div class="gmsg" id="smsg" role="status"></div></form></section>
{scripts("show-common.js","show-submit.js")}
<script>(function(){{function k(){{var p=document.querySelector('#pp input:checked').value;document.getElementById('bundlebox').style.display=p==='bundle'?'grid':'none';document.querySelectorAll('#pp label').forEach(function(l){{l.classList.toggle('sel',l.querySelector('input').checked)}})}}
document.querySelectorAll('#pp input').forEach(function(i){{i.onchange=k}});var q=new URLSearchParams(location.search).get('p');if(q){{var r=document.querySelector('#pp input[value='+q+']');if(r)r.checked=true}}k()}})();</script>'''
    add("/show/coaching/", layout("/show/coaching/", "Artist Coaching: Song Check, Review & Promo Plan | DANNYREESE70", "Written song checks ($25), full reviews ($50), Get Heard promo plans ($75) and a $99 bundle with Super Cut the Line. Delivered by email.", cb, og=og, bodyclass="show-page"))

    # ---------- /show/terms/ ----------
    tb = f'''<section class="hero"><div class="wrap"><p class="brand-big">LIVE ON AIR RADIO MUSIC REVIEW</p><h1>Submission Terms</h1><p class="lead">{NAME}</p></div></section>
<section class="wrap prose"><p class="xnote">{EXPLICIT}</p>
<h2>Your rights</h2><p>By submitting a song you confirm that you own or control all rights to it (music, lyrics and recording), and that you give DANNYREESE70 permission to play, review and let listeners vote on it during {NAME}, including on the website, live streams, internet radio, video platforms and replays or clips of the show. If you upload a music video, you also confirm you own or control the rights to that video and give permission for it to play on screen during the show. You keep ownership of your song and video.</p>
<h2>Songs and limits</h2><ul><li>Each artist can submit up to 10 free songs a day. Cut the Line and Super Cut the Line submissions are unlimited. You may also add one optional paid Extra Song ($5 unless the price is changed), which plays after all main songs.</li>
<li>Songs are played in this order: Super Cut the Line, Cut the Line, Free, then Extra songs. Every song in the day's queue plays in full. The show may run past midnight to finish the queue. Songs submitted after midnight go to the next show, except Super and Cut the Line, which can still join the current run.</li>
<li>Song files: MP3, WAV, M4A, AAC, FLAC, OGG, OPUS, AIFF or WMA, up to 24 MB and 7 minutes. An artist photo (JPG, PNG or WebP, up to 1.5 MB) is required for show submissions. A music video is optional (MP4, MOV, WEBM, M4V, AVI, MKV or WMV, up to 24 MB) and plays in the picture box while your song is on the air.</li></ul>
<h2>Payments and refunds</h2><p>Paid spots and coaching are charged through Square. <b>No refunds once your song has been played.</b> If your song has not played yet and you need to cancel, email songs@dannyreese70.com. If something goes wrong on our side, we will make it right. Coaching is written guidance and is not refundable once delivered.</p>
<h2>Content rules</h2><ul><li>No hate speech, harassment, threats, or content that targets people for who they are.</li><li>Explicit language is allowed. Mark your song as explicit when you submit it.</li><li>Do not submit songs you do not have the rights to play.</li><li>We may remove any song that breaks these rules, with or without a refund at our discretion.</li></ul>
<h2>Voting and results</h2><p>Listeners vote 1 to 10 during a song's first play of the night, one vote per device. Only those first-play votes count toward the Top 5. A song may play once more as a replay; voting is closed on the replay, and a vote recorded then does not change the Top 5. Scores, rankings and the leaderboard are public. Results are emailed to the artist after the show.</p>
<h2>Privacy</h2><p>We use your email to confirm your song, email your spot and results, and deliver any coaching you buy. We do not sell your email.</p>
<h2>Questions</h2><p>songs@dannyreese70.com</p></section>'''
    add("/show/terms/", layout("/show/terms/", f"Submission Terms | {NAME}", "Terms for submitting songs to DANNYREESE70 LIVE: rights, refunds, content rules.", tb, og=og, bodyclass="show-page"))

    # ---------- /show/thanks/ ----------
    th = f'''<section class="hero"><div class="wrap"><p class="brand-big">LIVE ON AIR RADIO MUSIC REVIEW</p><h1 id="th-h">Checking your order…</h1><p class="lead" id="th-p"></p>
{radio_banner()}
</div></section>
<section class="wrap prose"><div id="th-up" style="display:none"><h2>Want to be played sooner?</h2><p class="cta-row"><button class="btn big" data-t="cut" type="button">Cut the Line</button><button class="btn big red" data-t="super" type="button">Super Cut (or $30 more from Cut)</button></p><p id="th-um" class="small"></p></div>
<p class="center"><a class="btn big" href="/show/">Watch the show</a> <a class="btn ghost" href="/votelive/">Vote page</a> <a class="btn ghost" href="/show/coaching/">Artist coaching</a></p></section>
{scripts("show-common.js")}
<script>(function(){{var q=new URLSearchParams(location.search),$=function(i){{return document.getElementById(i)}},tries=0;
var PN={{cut:'Cut the Line',super:'Super Cut the Line',extra:'Extra Song',check:'Quick Song Check',full:'Full Review',plan:'Get Heard Plan',bundle:'Bundle',tip:'Your tip'}};
function load(){{fetch('/api/show/status?'+q.toString()).then(function(r){{return r.json()}}).then(function(j){{
  var o=j.order,s=j.sub;
  if(o&&o.status==='pending'&&tries<8){{tries++;$('th-h').textContent='Confirming your payment…';$('th-p').textContent='This usually takes a few seconds.';setTimeout(load,3500);return}}
  if(o&&o.status==='pending'){{$('th-h').textContent='Payment not confirmed yet';$('th-p').innerHTML='If you completed checkout, give it a minute and refresh. '+(o.pay_url?'<a href="'+o.pay_url+'">Return to checkout</a>':'');return}}
  if(o&&o.status==='paid'){{$('th-h').textContent='Payment received. Thank you!';
    var m=PN[o.product]||'Your order';
    if(o.kind==='coach')$('th-p').textContent=m+' is being prepared and will be emailed to you in a few minutes.';
    else if(o.kind==='tip')$('th-p').textContent='Thank you for the tip!';
    else if(o.kind==='sponsor'){{var sid=(o.sponsor&&o.sponsor.id)||''; var href='/sponsor/?edit=1'+(sid?('&id='+encodeURIComponent(sid)):'')+(o.id?('&o='+encodeURIComponent(o.id)):''); $('th-p').innerHTML='Your sponsorship is confirmed. You can add or change your logo, short video, message, or website anytime (no extra payment): <a href="'+href+'">Update your sponsorship</a>.';}}
    else $('th-p').textContent=m+' is confirmed.';}}
  else if(s){{$('th-h').textContent='You\\'re in!'}}
  else{{$('th-h').textContent='Thank you';}}
  if(j.slot_text)$('th-p').textContent=($('th-p').textContent+' '+j.slot_text).trim();
  if(s&&s.kind==='main'&&s.tier==='free'&&s.status==='queued'){{$('th-up').style.display='block'}}
  if(s&&s.kind==='main'&&s.tier==='cut'&&s.status==='queued'){{$('th-up').style.display='block';document.querySelector('[data-t=cut]').style.display='none'}}
  document.querySelectorAll('[data-t]').forEach(function(b){{b.onclick=function(){{$('th-um').textContent='Opening checkout…';fetch('/api/show/pay',{{method:'POST',headers:{{'content-type':'application/json'}},body:JSON.stringify({{id:q.get('id'),t:q.get('t'),tier:b.dataset.t}})}}).then(function(r){{return r.json()}}).then(function(x){{if(x.ok)location.href=x.pay_url;else $('th-um').textContent=x.error||'Not available.'}})}}}});
}}).catch(function(){{$('th-h').textContent='Thank you';}})}}load()}})();</script>'''
    pg = layout("/show/thanks/", f"Thank You | {NAME}", "Your DANNYREESE70 LIVE order.", th, og=og, bodyclass="show-page")
    add("/show/thanks/", pg.replace('<meta name="robots" content="index,follow,max-image-preview:large">', '<meta name="robots" content="noindex,nofollow">'))

    # Sponsor page: keep the staged HTML next to the other show pages so a rebuild
    # does not drop it. Public path on the show domain is /sponsor/.
    sp_src = os.path.join(os.path.dirname(__file__), "..", "sponsor", "index.html")
    if os.path.isfile(sp_src):
        os.makedirs(os.path.join(OUT, "show", "sponsor"), exist_ok=True)
        shutil.copy(sp_src, os.path.join(OUT, "show", "sponsor", "index.html"))
