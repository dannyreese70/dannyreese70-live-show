(function(){
  var panel, form, err, customWrap, chosen = 0;
  function $(id){ return document.getElementById(id); }
  function setErr(t){ if(err) err.textContent = t || ""; }
  function openTip(e){
    if(e){ e.preventDefault(); }
    if(!panel) return;
    panel.hidden = false;
    panel.setAttribute("aria-hidden", "false");
    function placePanel(){
      if(!panel || panel.hidden) return;
      try{
        var head = document.querySelector(".sh-head");
        var hh = head ? head.getBoundingClientRect().height : 0;
        var top = panel.getBoundingClientRect().top;
        var y = top + window.pageYOffset - hh - 8;
        if(Math.abs(top - (hh + 8)) > 4) window.scrollTo({ top: Math.max(0, y), behavior: "smooth" });
      }catch(err2){ try{ panel.scrollIntoView({ behavior: "smooth", block: "start" }); }catch(err3){ panel.scrollIntoView(true); } }
    }
    placePanel();
    setTimeout(placePanel, 200);
    setTimeout(placePanel, 600);
    var first = panel.querySelector(".tip-amt");
    if(first){ try{ first.focus({ preventScroll: true }); }catch(err4){ first.focus(); } }
  }
  function closeTip(){
    if(!panel) return;
    panel.hidden = true;
    panel.setAttribute("aria-hidden", "true");
    setErr("");
  }
  function selectAmt(btn){
    document.querySelectorAll("#tip-panel .tip-amt").forEach(function(b){ b.classList.toggle("sel", b === btn); });
    var v = btn && btn.getAttribute("data-cents");
    if(v === "custom"){
      chosen = 0;
      if(customWrap) customWrap.hidden = false;
      var inp = $("tip-custom");
      if(inp) inp.focus();
    } else {
      chosen = parseInt(v, 10) || 0;
      if(customWrap) customWrap.hidden = true;
    }
  }
  function centsFromForm(){
    if(chosen >= 100) return chosen;
    var raw = $("tip-custom") && $("tip-custom").value;
    var n = raw == null || raw === "" ? NaN : Number(raw);
    if(!isFinite(n)) return null;
    return Math.round(n * 100);
  }
  function boot(){
    panel = $("tip-panel");
    form = $("tip-form");
    err = $("tip-err");
    customWrap = $("tip-custom-wrap");
    if(!panel || !form) return;
    document.querySelectorAll(".tip-open").forEach(function(b){
      b.addEventListener("click", openTip);
    });
    var closeBtn = $("tip-panel-close");
    if(closeBtn) closeBtn.addEventListener("click", closeTip);
    document.querySelectorAll("#tip-panel .tip-amt").forEach(function(b){
      b.addEventListener("click", function(){ selectAmt(b); });
    });
    form.addEventListener("submit", function(e){
      e.preventDefault();
      setErr("");
      var cents = centsFromForm();
      if(!(cents >= 100 && cents <= 50000)){ setErr("Pick a tip from $1 to $500."); return; }
      var go = $("tip-go");
      if(go) go.disabled = true;
      setErr("Opening checkout…");
      fetch("/api/show/tip", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          cents: cents,
          name: ($("tip-name") && $("tip-name").value) || "",
          message: ($("tip-msg") && $("tip-msg").value) || "",
          email: ($("tip-email") && $("tip-email").value) || "",
          hp_website: ($("tip-hp") && $("tip-hp").value) || ""
        })
      }).then(function(r){ return r.json(); }).then(function(j){
        if(j && j.ok && j.pay_url){ location.href = j.pay_url; return; }
        if(go) go.disabled = false;
        setErr((j && j.error) || "Could not open checkout. Please try again.");
      }).catch(function(){
        if(go) go.disabled = false;
        setErr("Could not open checkout. Please try again.");
      });
    });
  }
  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
