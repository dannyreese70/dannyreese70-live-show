// Shared Co-Host Desk markup and studio CSS. Used by /cohost/ and Danny's Meg's Dashboard tab.
export const DASH_CSS = `
:root{--studio-bg:#0b0c10;--studio-panel:#14161c;--studio-panel2:#1a1d26;--studio-line:#2a2e38;--studio-gold:#ffc107;--studio-purple:#c9a0ff;--studio-text:#e8e6e1;--studio-muted:#9aa0a6;--studio-live:#3ddc97;--studio-off:#6b6e76;--studio-danger:#ff6b6b;--studio-tap:46px}
*{box-sizing:border-box}
body.staff-dash{background:var(--studio-bg);color:var(--studio-text);margin:0;font:16px/1.45 "Segoe UI",system-ui,-apple-system,sans-serif}
.studio{max-width:1100px;margin:0 auto;padding:16px 14px 72px}
.banner-view{background:#3a2a00;border:2px solid var(--studio-gold);color:var(--studio-gold);font-weight:800;text-align:center;padding:10px 12px;border-radius:10px;margin:0 0 14px;letter-spacing:.3px}
.banner-view.hidden,.hidden,[hidden]{display:none!important}
.studio-top{display:flex;gap:16px;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;margin:0 0 16px;padding-bottom:14px;border-bottom:1px solid var(--studio-line)}
.brand-kicker{color:var(--studio-gold);font-weight:700;letter-spacing:.08em;text-transform:uppercase;font-size:11px;margin:0 0 4px}
.studio-top h1{color:var(--studio-purple);font-size:26px;margin:0 0 6px;font-weight:800;letter-spacing:.2px}
.who-line{margin:0;color:var(--studio-muted)}
.who-line b{color:var(--studio-text)}
.badge{display:inline-block;background:#3b2158;color:#e6d4ff;border:1px solid var(--studio-purple);border-radius:999px;padding:2px 10px;font-size:12px;font-weight:800;margin-left:6px;vertical-align:middle}
.top-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.onair{display:inline-flex;align-items:center;gap:8px;min-height:var(--studio-tap);padding:0 14px;border-radius:999px;border:1px solid var(--studio-line);background:#101218;font-weight:800;letter-spacing:.04em;text-transform:uppercase;font-size:13px}
.onair .dot{width:10px;height:10px;border-radius:50%;background:var(--studio-off);box-shadow:0 0 0 3px rgba(107,110,118,.2)}
.onair.live{border-color:var(--studio-live);color:var(--studio-live)}
.onair.live .dot{background:var(--studio-live);box-shadow:0 0 0 4px rgba(61,220,151,.25);animation:pulse 1.4s ease-in-out infinite}
@keyframes pulse{0%,100%{opacity:1}50%{opacity:.45}}
.tap,a.tap{appearance:none;display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:var(--studio-tap);padding:8px 14px;border-radius:10px;border:1px solid var(--studio-line);background:var(--studio-panel2);color:var(--studio-text);font:inherit;font-weight:700;text-decoration:none;cursor:pointer;text-align:center}
.tap:hover,a.tap:hover{border-color:var(--studio-gold)}
.tap.primary{background:var(--studio-gold);color:#111;border-color:var(--studio-gold)}
.tap.ghost{background:transparent;color:var(--studio-gold);border-color:var(--studio-gold)}
.tap.danger{background:#2a1212;color:var(--studio-danger);border-color:#5a2020}
.tap:disabled{opacity:.5;cursor:not-allowed}
.tap-row{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}
.grid{display:grid;grid-template-columns:1.2fr .8fr;gap:14px}
@media(max-width:840px){.grid{grid-template-columns:1fr}.studio-top h1{font-size:22px}.tap,a.tap{flex:1 1 calc(50% - 8px);min-height:48px}.top-actions .tap,#go-show-site{flex:1 1 100%}.compose{flex-wrap:wrap}.compose input,.compose .tap{flex:1 1 100%}#share-message{font-size:16px}}
.panel{background:var(--studio-panel);border:1px solid var(--studio-line);border-radius:14px;padding:16px 16px 18px;margin:0 0 14px;box-shadow:0 8px 24px rgba(0,0,0,.25)}
.panel h2{margin:0 0 10px;color:var(--studio-gold);font-size:15px;letter-spacing:.12em;text-transform:uppercase}
.panel h3{margin:14px 0 8px;color:var(--studio-purple);font-size:15px}
.note{color:var(--studio-muted);font-size:13px;margin:6px 0}
.dash-now{display:flex;gap:14px;align-items:flex-start;margin:0 0 12px}
.dash-now img{width:120px;height:120px;object-fit:cover;border-radius:10px;background:#0d0f14;border:1px solid var(--studio-line);flex:none}
.dash-now .meta{flex:1;min-width:0}
.dash-now .seg{color:var(--studio-gold);font-size:12px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;margin:0 0 4px}
.dash-now b{display:block;font-size:18px}
.dash-now .title{color:var(--studio-muted);display:block;margin:2px 0 8px}
.dash-bar{height:6px;background:#0d0f14;border:1px solid var(--studio-line);border-radius:99px;overflow:hidden}
.dash-bar i{display:block;height:100%;width:0;background:var(--studio-gold);border-radius:99px}
.dash-audio{position:absolute;width:1px;height:1px;opacity:0;pointer-events:none}
.dash-log{height:280px;overflow:auto;background:#0d0f14;border:1px solid var(--studio-line);border-radius:10px;padding:8px 10px;font-size:14px}
.dash-log .row{padding:6px 8px;border-radius:8px;cursor:pointer;margin:0 0 4px}
.dash-log .row:hover{background:#1c2029}
.dash-log .row.sel{background:#2a2340;outline:1px solid var(--studio-purple)}
.dash-log .row.host b{color:var(--studio-gold)}
.dash-log .row.cohost b{color:var(--studio-purple)}
.dash-log i{font-style:normal;color:#777;font-size:11px;margin-left:6px}
.dash-log .sys{color:#888;text-align:center;font-style:italic}
.compose{display:flex;gap:8px;margin:10px 0 4px}
.compose input{flex:1;min-height:var(--studio-tap);padding:8px 12px;border-radius:10px;border:1px solid var(--studio-line);background:#0d0f14;color:#fff;font:inherit}
label.field{display:grid;gap:4px;font-weight:650;margin:8px 0;font-size:14px}
input[type=text],input[type=email],select,textarea{font:inherit;padding:10px 12px;border-radius:10px;border:1px solid var(--studio-line);background:#0d0f14;color:#fff;width:100%}
textarea{min-height:70px;resize:vertical}
#share-message{min-height:150px}
.money{display:flex;gap:10px;flex-wrap:wrap}
.money div{flex:1;min-width:130px;background:#0d0f14;border:1px solid var(--studio-line);border-radius:12px;padding:12px}
.money b{display:block;font-size:22px;color:var(--studio-gold)}
.money small{color:var(--studio-muted)}
.promo{border:1px solid var(--studio-line);border-radius:12px;padding:12px;margin:10px 0;background:#101218}
.promo h3{margin:0 0 6px;color:var(--studio-purple);font-size:15px;letter-spacing:0;text-transform:none}
.promo pre{white-space:pre-wrap;font:14px/1.4 "Segoe UI",system-ui,sans-serif;margin:0 0 8px;color:var(--studio-text)}
.sites{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 8px}
table{width:100%;border-collapse:collapse;font-size:14px}
td,th{border-bottom:1px solid var(--studio-line);padding:8px 6px;text-align:left}
code,kbd{background:#0d0f14;border:1px solid var(--studio-line);border-radius:8px;padding:4px 8px;font-size:13px}
.toast{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);background:#111;color:#fff;border:1px solid var(--studio-gold);border-radius:999px;padding:10px 18px;font-weight:700;z-index:80;box-shadow:0 8px 24px rgba(0,0,0,.4)}
.toast.bad{border-color:var(--studio-danger);color:var(--studio-danger)}
.toast.hidden{display:none}
.qpicks{display:flex;flex-direction:column;gap:6px}
.qpicks label{display:flex;gap:8px;align-items:center;font-weight:600;margin:0;min-height:36px}
.color-row{display:flex;gap:8px;align-items:center}
.color-row input[type=color]{width:46px;height:46px;border:0;background:transparent;padding:0}
.tips li{margin:6px 0}
body.theme-gold{--studio-panel:#1a1508;--studio-panel2:#241c0a}
body.theme-midnight{--studio-panel:#0e1218;--studio-purple:#8ab4ff}
.react-row{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0 4px}
.react-row button{min-width:46px;min-height:46px;font-size:24px;line-height:1;border:1px solid var(--studio-line);background:var(--studio-panel2);border-radius:10px;cursor:pointer;padding:0;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
.react-row button:hover,.react-row button:focus-visible{border-color:var(--studio-gold);background:#222;outline:none}
.fun-box{margin:8px 0 12px;border:1px solid var(--studio-line);border-radius:12px;background:#101218;overflow:hidden}
.fun-tabs{display:flex;gap:0;border-bottom:1px solid var(--studio-line)}
.fun-tab{flex:1;min-height:46px;border:0;border-bottom:3px solid transparent;background:transparent;color:var(--studio-muted);font:inherit;font-weight:800;cursor:pointer;-webkit-tap-highlight-color:transparent}
.fun-tab.on{color:var(--studio-gold);border-bottom-color:var(--studio-gold)}
.fun-box .note{margin:8px 10px 0}
.fun-panel{padding:10px;max-height:min(280px,42vh);overflow-y:auto}
.fun-panel .g{margin:0 0 10px}
.fun-panel .g:last-child{margin:0}
.fun-panel b{display:block;color:var(--studio-muted);font-size:11px;letter-spacing:.6px;text-transform:uppercase;margin:0 4px 4px}
.fun-emo{display:grid;grid-template-columns:repeat(auto-fill,minmax(44px,1fr));gap:4px}
.fun-emo button{min-width:44px;min-height:44px;font-size:24px;line-height:1;border:0;background:transparent;border-radius:8px;cursor:pointer;padding:0;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
.fun-emo button:hover,.fun-emo button:focus-visible,.fun-stickers button:hover,.fun-stickers button:focus-visible,.fun-shouts button:hover,.fun-shouts button:focus-visible{background:#2a2a2a;outline:none}
.fun-stickers{display:grid;grid-template-columns:repeat(auto-fill,minmax(72px,1fr));gap:8px}
.fun-stickers button{min-height:76px;border:1px solid var(--studio-line);background:#0d0f14;border-radius:12px;padding:6px;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
.fun-stickers img{width:56px;height:56px;object-fit:contain;display:block;margin:0 auto;pointer-events:none}
.fun-shouts{display:flex;flex-direction:column;gap:6px}
.fun-shouts button{text-align:left;min-height:44px;padding:8px 10px;border:1px solid var(--studio-line);background:#0d0f14;color:var(--studio-text);border-radius:10px;font:inherit;font-weight:650;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
img.chat-sticker{display:block;width:80px;height:80px;object-fit:contain;margin:4px 0;border-radius:12px}
@media(max-width:840px){.fun-tab{min-height:48px;font-size:15px}.react-row button{min-width:48px;min-height:48px}}
.mysong{border:1px solid var(--studio-line);border-radius:12px;padding:12px;margin:10px 0;background:#101218}
.mysong b{display:block;font-size:17px}
.mysong .tap, .mysong a.tap{flex:1 1 calc(50% - 8px);min-height:48px}
.mysong .in-lineup{display:inline-block;color:var(--studio-gold);font-weight:800;font-size:12px;letter-spacing:.06em;text-transform:uppercase;margin:4px 0 0}
#mysong-list{margin-top:8px}
input[type=file]{font:inherit;color:var(--studio-text);width:100%;padding:8px 0}
`;

export function dashHTML(mode) {
  const admin = mode === "admin";
  return `
<div class="banner-view hidden" id="view-banner">Viewing as Meg (admin) <button type="button" class="tap ghost" id="exit-meg-view">Exit Meg view</button></div>
<header class="studio-top">
  <div>
    <p class="brand-kicker">LIVE ON AIR Radio Music Review</p>
    <h1>${admin ? "Meg's Dashboard" : "Co-Host Desk"} <span class="badge" id="badge">⭐ CO-HOST</span></h1>
    <p class="who-line">${admin ? "Everything on her desk, with your overrides (except her payout method)." : "Signed in as"} <b id="who">Meg Sable</b></p>
  </div>
  <div class="top-actions">
    <div id="onair-pill" class="onair off" role="status"><span class="dot"></span><span id="onair-label">Off air</span></div>
    <a class="tap primary" id="go-show-site" href="https://liveonairradiomusicreview.com/" target="_blank" rel="noopener">Go back to the live show website</a>
    ${admin ? '<button type="button" class="tap ghost" id="megview">View as Meg</button>' : ""}
  </div>
</header>
<div id="toast" class="toast hidden" role="status"></div>
<div class="grid">
  <div>
  <section class="panel" id="panel-show">
    <h2>Live show</h2>
    <div class="dash-now">
      <img id="dash-stage-img" src="https://liveonairradiomusicreview.com/img/show-logo.webp" width="120" height="120" alt="Now playing">
      <div class="meta">
        <p class="seg" id="dash-stage-seg">Loading…</p>
        <b id="dash-stage-name"></b>
        <span class="title" id="dash-stage-title"></span>
        <div class="dash-bar" aria-hidden="true"><i id="dash-stage-bar"></i></div>
        <p class="note" id="dash-stage-time"></p>
      </div>
    </div>
    <div class="tap-row">
      <button type="button" class="tap primary" id="dash-listen">Listen to the show</button>
      <button type="button" class="tap" id="dash-listen-stop" hidden>Stop</button>
    </div>
    <p class="note" id="dash-listen-note">Tap Listen to hear the show right here.</p>
    <audio id="dash-audio" class="dash-audio" preload="auto"></audio>
  </section>
  <section class="panel" id="panel-songs">
    <h2>My Songs</h2>
    <p class="note">Save your songs here. Tap Add to lineup on a song to put it on the show right away. No one has to approve it. If it is already waiting in the lineup, it will say In lineup.</p>
    <div id="mysong-write">
      <label class="field">Song title <input id="mysong-title" maxlength="80" placeholder="Title"></label>
      <label class="field">Audio file <input id="mysong-file" type="file" accept="audio/*,.mp3,.wav,.m4a,.aac,.flac,.ogg,.opus,.aiff,.wma"></label>
      <p class="note">Or paste a direct link to the song file (Dropbox or Google Drive share links work).</p>
      <label class="field">Song link <input id="mysong-link" maxlength="400" placeholder="https://"></label>
      <div class="tap-row"><button type="button" class="tap primary" id="mysong-add">Add song to my list</button></div>
    </div>
    <p class="note hidden" id="mysong-viewonly">View only — you can see her list, but adding or removing is done from her signed-in desk.</p>
    <div id="mysong-list"><p class="note">Loading…</p></div>
  </section>
  <section class="panel" id="panel-chat">
    <h2>Live chat</h2>
    <div id="dash-chat-log" class="dash-log" aria-live="polite"><div class="sys">Connecting to live chat…</div></div>
    <p class="note" id="dash-chat-err"></p>
    <div class="compose">
      <input id="dash-chat-text" maxlength="400" placeholder="Say something in the live chat…" aria-label="Chat message">
      <button type="button" id="dash-chat-send" class="tap primary">Send</button>
    </div>
    <p class="note" id="react-label">Quick reactions — same as the live show chat. Tap one to send it right away.</p>
    <div class="react-row" id="dash-chat-react" role="group" aria-label="Quick reactions"></div>
    <div class="fun-box" id="dash-fun">
      <div class="fun-tabs" role="tablist" aria-label="Chat extras">
        <button type="button" class="fun-tab on" data-tab="emoji" role="tab" aria-selected="true">Emojis</button>
        <button type="button" class="fun-tab" data-tab="stickers" role="tab" aria-selected="false">Stickers</button>
        <button type="button" class="fun-tab" data-tab="shouts" role="tab" aria-selected="false">Shout-outs</button>
      </div>
      <p class="note" id="fun-hint">Tap an emoji to add it to your message, then press Send.</p>
      <div class="fun-panel" id="fun-panel-emoji" role="tabpanel"></div>
      <div class="fun-panel hidden" id="fun-panel-stickers" role="tabpanel" hidden></div>
      <div class="fun-panel hidden" id="fun-panel-shouts" role="tabpanel" hidden></div>
    </div>
    <h3>Moderate selected message</h3>
    <p class="note" id="selected-note">Tap a message in the log to select it, then delete or mute.</p>
    <div class="tap-row" id="mod-taps">
      <button type="button" class="tap danger" id="btn-del">Delete selected message</button>
    </div>
    <h3>One-tap posts</h3>
    <div class="tap-row" id="quick-taps"></div>
    <div class="tap-row">
      <button type="button" class="tap" id="btn-welcome">Welcome new listener</button>
      <button type="button" class="tap" id="btn-next">Pin / announce next song</button>
      <button type="button" class="tap" id="btn-rules">Remind of rules</button>
    </div>
  </section>
  </div>
  <div>
    <section class="panel" id="panel-sponsor">
      <h2>Sponsor</h2>
      <p>Your personal sponsor link. You get credit when someone uses it to sponsor the show.</p>
      <p><code id="ref-link">https://liveonairradiomusicreview.com/sponsor/?ref=meg</code></p>
      <p><b id="ref-sales">0 sales</b> <span class="note">through your link</span></p>
      <div class="tap-row">
        <button type="button" class="tap primary" id="copy-sponsor">Copy sponsor link</button>
        <button type="button" class="tap" id="copy-submit">Copy submit link</button>
      </div>
      <p class="note">Unlimited free song submissions are already set for you. Use the same name or email you were given.</p>
      <h3>Sponsors on the air and upcoming</h3>
      <p class="note">Use these lines when you mention a sponsor. They include the service area and if the business is online.</p>
      <div id="onair-sponsor-list"><p class="note">Loading…</p></div>
    </section>
    <section class="panel" id="panel-payouts">
      <h2>My Payouts</h2>
      <p>You get one third of what the show site takes in (after refunds), starting with the first money that comes in.</p>
      <div class="money">
        <div><small>Your share so far</small><b id="m-share">$0.00</b></div>
        <div><small>Already sent to you</small><b id="m-paid">$0.00</b></div>
        <div><small>Balance owed</small><b id="m-owed">$0.00</b></div>
      </div>
      <div id="method-box">
        <h3>How you get paid</h3>
        <p class="note">Save a PayPal email or paypal.me, a Cash App $cashtag, a Venmo handle, a Zelle email or phone, or a short note. Do not enter bank account, routing, card numbers or passwords.</p>
        <label class="field">Method
          <select id="pay-method">
            <option value="paypal">PayPal (email or paypal.me)</option>
            <option value="cashapp">Cash App ($cashtag)</option>
            <option value="venmo">Venmo (@handle)</option>
            <option value="zelle">Zelle (email or phone)</option>
            <option value="other">Other (short note)</option>
          </select>
        </label>
        <label class="field">Handle or note <input id="pay-handle" maxlength="120" placeholder="paypal.me/yourname, $cashtag, @handle…"></label>
        <button type="button" class="tap primary" id="save-pay">Save payout method</button>
      </div>
      <div id="admin-pay" class="hidden">
        <div class="tap-row">
          <a class="tap primary" id="megpay" href="#" target="_blank" rel="noopener">Pay Meg</a>
          <button type="button" class="tap ghost" id="megmark">Mark paid</button>
        </div>
        <p class="note" id="megpay-note">Pay Meg opens her PayPal, Cash App or Venmo. Her handle is not shown on this page.</p>
      </div>
      <h3>Payout history</h3>
      <div id="pay-hist"><p class="note">None yet.</p></div>
    </section>
    <section class="panel" id="panel-tips">
      <h2>Tips</h2>
      <p>Tips from listeners are split down the middle, separate from your one-third share. The PayPal fee to send your half is taken out once each time you're paid for tips.</p>
      <div class="money">
        <div><small>Tips total</small><b id="t-total">$0.00</b></div>
        <div><small>Your half</small><b id="t-share">$0.00</b></div>
        <div><small>Send fee</small><b id="t-fee">$0.00</b></div>
        <div><small>Tips already sent</small><b id="t-paid">$0.00</b></div>
        <div><small>Tips owed</small><b id="t-owed">$0.00</b></div>
      </div>
      <div id="admin-tips" class="hidden">
        <div class="tap-row">
          <a class="tap primary" id="megpaytips" href="#" target="_blank" rel="noopener">Pay Meg Tips</a>
          <button type="button" class="tap ghost" id="megmarktips">Mark tips paid</button>
        </div>
        <p class="note" id="megpaytips-note">Pay Meg Tips opens her PayPal, Cash App or Venmo for the tip amount after the send fee. Her handle is not shown on this page.</p>
      </div>
      <h3>Tip payout history</h3>
      <div id="tip-hist"><p class="note">None yet.</p></div>
    </section>
  <section class="panel" id="panel-share">
    <h2>Share the radio station</h2>
    <p>Send this to friends so they can listen, vote, chat, and submit a song.</p>
    <div class="tap-row">
      <button type="button" class="tap primary" id="share-station">Share</button>
      <button type="button" class="tap" id="share-copy-link">Copy link</button>
      <a class="tap" id="share-fb" target="_blank" rel="noopener">Facebook</a>
      <a class="tap" id="share-x" target="_blank" rel="noopener">X</a>
      <a class="tap" id="share-sms">Text / SMS</a>
    </div>
    <label class="field">Share message
      <textarea id="share-message" rows="7">Tune in to LIVE ON AIR Radio Music Review - DANNYREESE70 LIVE every day at 4 PM Central. Go to liveonairradiomusicreview.com, tap Listen to hear the show live, vote 1-10 on every song while it plays (or go to liveonairradiomusicreview.com/vote), chat with us in the live chat, and submit your own song free at liveonairradiomusicreview.com/submit (up to 10 a day).</textarea>
    </label>
    <div class="tap-row">
      <button type="button" class="tap" id="share-copy-msg">Copy message</button>
    </div>
  </section>
  </div>
</div>
<section class="panel" id="panel-promo">
  <h2>Promo</h2>
  <p>Copy a line for the site you're posting on, then paste. Space posts out, vary the wording, and stop at any warning.</p>
  <div class="sites" id="promo-sites"></div>
  <div id="promos"></div>
  <h3>Stay safe, don't get blocked</h3>
  <ul class="tips" id="tips"></ul>
</section>
<section class="panel" id="panel-settings">
  <h2>My Settings</h2>
  <p class="note">${admin ? "Changes here save right away and go live on her desk. You cannot see or change how she gets paid." : "Changes save right away. No one has to approve them."}</p>
  <label class="field">Chat name <input id="chat-name" maxlength="20"></label>
  <label class="field">Badge emoji <input id="badge-emoji" maxlength="8" placeholder="⭐"></label>
  <label class="field">Badge color
    <span class="color-row"><input id="badge-color" type="color" value="#7b3ff2"><input id="badge-color-hex" maxlength="7" placeholder="#7b3ff2"></span>
  </label>
  <label class="field">Brought-to-you-by wording <textarea id="spot-wording" maxlength="240"></textarea></label>
  <label class="field">Spot song (optional) <input id="spot-song" maxlength="80" placeholder="Song title, if you have one"></label>
  <p class="note">Quick-post buttons (drag order by moving the checks — first checked is first in the row)</p>
  <div class="qpicks" id="quick-picks"></div>
  <label class="field">Mute lengths
    <select id="mute-lengths" multiple size="5">
      <option value="5">5 minutes</option>
      <option value="10">10 minutes</option>
      <option value="15">15 minutes</option>
      <option value="30">30 minutes</option>
      <option value="60">60 minutes</option>
    </select>
  </label>
  <label class="field">On tonight?
    <select id="tonight-on"><option value="1">On tonight</option><option value="0">Off tonight</option></select>
  </label>
  <label class="field">Theme
    <select id="theme"><option value="studio">Studio</option><option value="gold">Gold</option><option value="midnight">Midnight</option></select>
  </label>
  <button type="button" class="tap primary" id="save-settings">Save settings</button>
</section>
`;
}

export function cohostPage() {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>Co-Host Desk | LIVE ON AIR Radio Music Review</title>
<style>${DASH_CSS}</style>
</head>
<body class="staff-dash">
<div class="studio" data-mode="cohost">
${dashHTML("cohost")}
</div>
<script src="https://liveonairradiomusicreview.com/js/show-common.js?v=20261125n"></script>
<script src="https://liveonairradiomusicreview.com/js/show-rt.js?v=20261125n"></script>
<script src="https://liveonairradiomusicreview.com/js/cohost-dash.js?v=20261125n"></script>
</body>
</html>`;
}
