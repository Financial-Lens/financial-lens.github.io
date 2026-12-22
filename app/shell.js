/* Financial Lens shell: legal notices, privacy panel, API-key storage choice, backup reminder, Pro accessibility patches.
 * Loaded by bridge.js for both designs. Uses only this browser's storage; sends nothing anywhere. */
(function () {
  "use strict";
  var ACK = "fl-ack-v1", BK = "fl-last-backup", SEEN = "fl-first-data-seen", SNOOZE = "fl-backup-snooze", KEYMODE = "fl-key-mode";
  var KEYS = ["portfolio-ledger-api-key-v1", "portfolio-ledger-market-key-v1"];
  var UPDATED = "December 21, 2026";
  var FL = window.FLCombined || {};
  var L = window.localStorage, S = window.sessionStorage;
  function lget(k) { try { return L.getItem(k); } catch (e) { return null; } }
  function lset(k, v) { try { L.setItem(k, v); } catch (e) {} }

  /* ---------- 1. API keys: session-only by default, optional "remember on this device" ---------- */
  var proto = Storage.prototype, oGet = proto.getItem, oSet = proto.setItem, oRem = proto.removeItem;
  function isKey(self, k) { return self === L && KEYS.indexOf(k) >= 0; }
  function remember() { return oGet.call(L, KEYMODE) === "device"; }
  proto.getItem = function (k) {
    if (isKey(this, k)) { var v = oGet.call(S, k); return v !== null ? v : oGet.call(L, k); }
    return oGet.apply(this, arguments);
  };
  proto.setItem = function (k, v) {
    if (isKey(this, k)) {
      if (remember()) { oSet.call(L, k, v); oRem.call(S, k); } else { oSet.call(S, k, v); oRem.call(L, k); }
      return;
    }
    return oSet.apply(this, arguments);
  };
  proto.removeItem = function (k) {
    if (isKey(this, k)) { oRem.call(S, k); oRem.call(L, k); return; }
    return oRem.apply(this, arguments);
  };
  function setKeyMode(device) {
    oSet.call(L, KEYMODE, device ? "device" : "session");
    KEYS.forEach(function (k) {
      var v = oGet.call(S, k); if (v === null) v = oGet.call(L, k);
      if (v === null) return;
      if (device) { oSet.call(L, k, v); oRem.call(S, k); } else { oSet.call(S, k, v); oRem.call(L, k); }
    });
  }
  function removeKeys() { KEYS.forEach(function (k) { oRem.call(S, k); oRem.call(L, k); }); }
  function hasKeys() { return KEYS.some(function (k) { return !!(oGet.call(S, k) || oGet.call(L, k)); }); }

  /* ---------- helpers ---------- */
  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    if (attrs) for (var k in attrs) { if (k === "text") e.textContent = attrs[k]; else if (k === "class") e.className = attrs[k]; else e.setAttribute(k, attrs[k]); }
    (kids || []).forEach(function (c) { e.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return e;
  }
  function p(t) { return el("p", { text: t }); }
  function h(t) { return el("h3", { text: t }); }
  function ul(items) { return el("ul", null, items.map(function (t) { return el("li", { text: t }); })); }

  var css = el("style");
  css.textContent = [
    "#fl-about{margin:40px 0 24px;padding:20px 0 0;border-top:1px solid rgba(128,128,128,.3);max-width:640px}#fl-about h2{font-size:13px;letter-spacing:.12em;text-transform:uppercase;margin:0 0 6px;opacity:.7}#fl-about p{margin:0 0 12px;font-size:14px;opacity:.85}#fl-info{appearance:none;border:1px solid currentColor;background:transparent;color:inherit;padding:9px 16px;border-radius:10px;cursor:pointer;font:inherit;font-weight:600;font-size:14px}#fl-info:hover{opacity:.75}#fl-info:focus-visible{outline:3px solid #4FD1B5;outline-offset:2px}",
    ".fl-back{position:fixed;inset:0;z-index:2147483200;background:rgba(10,16,15,.62);display:flex;align-items:center;justify-content:center;padding:16px}",
    ".fl-dlg{background:#FFFDF8;color:#14201F;max-width:640px;width:100%;max-height:88vh;overflow:auto;border-radius:14px;box-shadow:0 20px 60px rgba(0,0,0,.45);font:15px/1.55 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;padding:22px 24px}",
    ".fl-dlg h2{margin:0 0 4px;font-size:21px}.fl-dlg h3{margin:18px 0 4px;font-size:15px}.fl-dlg p{margin:6px 0}.fl-dlg ul{margin:6px 0 6px 20px;padding:0}.fl-dlg li{margin:3px 0}",
    ".fl-dlg .fl-sub{color:#5A6762;font-size:13px}",
    ".fl-tabs{display:flex;gap:6px;flex-wrap:wrap;margin:12px 0 4px;border-bottom:1px solid #E1DBCB;padding-bottom:8px}",
    ".fl-tabs button,.fl-btn{appearance:none;border:1px solid #0B6B5C;background:#fff;color:#0B6B5C;border-radius:8px;padding:8px 14px;font:600 14px system-ui,sans-serif;cursor:pointer}",
    ".fl-tabs button[aria-selected=true],.fl-btn.fl-primary{background:#0B6B5C;color:#fff}",
    ".fl-btn.fl-danger{border-color:#A3262F;color:#A3262F}",
    ".fl-dlg button:focus-visible,.fl-banner button:focus-visible,.fl-skip:focus{outline:3px solid #3A47A3;outline-offset:2px}",
    ".fl-row{display:flex;gap:10px;flex-wrap:wrap;margin-top:16px;align-items:center}",
    ".fl-keywarn{font:12px/1.45 system-ui,sans-serif;color:#5A6762;margin:6px 0 0;max-width:46ch}.fl-keywarn button{appearance:none;border:0;background:none;color:#0B6B5C;text-decoration:underline;cursor:pointer;padding:0;font:inherit}",
    ".fl-banner{position:fixed;z-index:2147482900;left:50%;top:56px;transform:translateX(-50%);max-width:min(620px,94vw);background:#14201F;color:#fff;padding:10px 14px;border-radius:12px;font:14px/1.4 system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.35);display:flex;gap:10px;align-items:center;flex-wrap:wrap}",
    ".fl-banner button{appearance:none;border:1px solid rgba(255,255,255,.5);background:transparent;color:#fff;border-radius:8px;padding:6px 10px;font:600 13px system-ui,sans-serif;cursor:pointer}",
    ".fl-skip{position:absolute;left:8px;top:-60px;z-index:2147483300;background:#fff;color:#14201F;padding:10px 14px;border-radius:8px;font:600 14px system-ui,sans-serif}.fl-skip:focus{top:8px}",
    "@media (max-width:760px){.fl-banner{top:44px}}@media print{.fl-back,.fl-banner{display:none}}"
  ].join("");
  document.head.appendChild(css);

  /* ---------- 2. Legal and privacy content ---------- */
  var DOCS = {
    disclaimer: function () {
      return [
        h("Not financial advice"),
        p("Financial Lens is an educational tool for looking at your own investments. It is not a financial advisor, broker, tax preparer or fiduciary, and nothing in it is personalized investment, tax, legal or accounting advice or a recommendation to buy, sell or hold anything."),
        h("What the numbers are"),
        ul([
          "Totals, returns, income, fees, overlap, tax and retirement figures are estimates built from the files and numbers you provide plus reference data that can be out of date or incomplete.",
          "Rebalancing amounts, tax views, projections and Monte Carlo ranges are illustrations under simple assumptions. They do not predict results. Past performance does not guarantee future results.",
          "Check anything that matters against your official brokerage statements and tax forms, and speak with a qualified professional before acting."
        ]),
        h("AI features"),
        p("AI answers and reports are generated by a third-party model, can be wrong or out of date, and are not advice. You are responsible for decisions you make.")
      ];
    },
    privacy: function () {
      return [
        p("Last updated " + UPDATED + ". Short version: your portfolio stays in this browser. There is no Financial Lens account and no Financial Lens server that receives your data."),
        h("Stays on this device"),
        ul([
          "Your holdings, history, targets, notes and settings are saved in this browser's local storage.",
          "Files you import (CSV or Excel) are read in the browser and are not uploaded.",
          "Backups you export are files saved by your browser to your computer. Use an encrypted backup if you store it anywhere shared."
        ]),
        h("What can leave your device, only when you use these features"),
        ul([
          "AI assistant, insights and reports: what you ask and the portfolio details needed to answer (such as holdings and values) are sent directly from your browser to the AI service you choose (for example Anthropic, OpenAI, OpenRouter or Google, or a local model on your own computer). That provider's terms and privacy policy apply.",
          "Importing a file with a layout the app does not recognise: the column headers and a few masked sample rows are sent to the AI service to work out the columns.",
          "Live market data and news, if you turn them on: ticker symbols are sent to the data provider (financialmodelingprep.com) with your own key, and news links open Yahoo Finance or Google News.",
          "Fonts are bundled with the app. The app does not use analytics or advertising trackers."
        ]),
        h("Your API keys"),
        p("Keys you enter for AI or market data are used only from this browser. By default they are kept for this browser tab only and disappear when you close it. You can choose to remember them on this device in the Storage tab. Anyone who can use this browser profile, or any browser extension with access to this site's data, could read a remembered key, so use a key with a spending limit and remove it when you no longer need it."),
        h("Deleting your data"),
        p("Use Data & settings, Clear all data, or clear this site's data in your browser. We cannot recover data for you, so export a backup first."),
        h("Hosting"),
        p("The page itself is served by a static web host, which may keep ordinary server logs such as IP address and request time. Those logs do not contain your portfolio.")
      ];
    },
    terms: function () {
      return [
        p("Last updated " + UPDATED + ". By using Financial Lens you agree to these terms."),
        h("The service"),
        p("Financial Lens is provided free, \"as is\" and \"as available\", without warranties of any kind, including accuracy, completeness, fitness for a particular purpose or uninterrupted availability. Features may change or be removed."),
        h("Your responsibility"),
        ul([
          "You are responsible for the information you enter and for any decision you make using the app. See the Disclaimer tab: this is not financial, tax or legal advice.",
          "You are responsible for backing up your data. Data is stored only in your browser and can be lost if you clear site data, use private browsing or change browser or device.",
          "If you use AI or market-data services, you are responsible for your own keys, costs and each provider's terms."
        ]),
        h("Limits of liability"),
        p("To the fullest extent permitted by law, the creators of Financial Lens are not liable for any loss or damage, including investment losses, lost data or indirect or consequential damages, arising from use of the app or reliance on its figures."),
        h("Acceptable use"),
        p("Do not use the app unlawfully, attempt to disrupt it, or present its output as professional advice to others."),
        h("Changes"),
        p("These terms may be updated. Continued use after an update means you accept the new terms.")
      ];
    },
    storage: function (box) {
      var cb = el("input", { type: "checkbox", id: "fl-remember" });
      cb.checked = remember();
      cb.addEventListener("change", function () { setKeyMode(cb.checked); status.textContent = cb.checked ? "Keys will be remembered on this device." : "Keys are now kept for this tab only."; });
      var status = el("div", { role: "status", class: "fl-sub" });
      var rm = el("button", { type: "button", class: "fl-btn fl-danger", text: "Remove saved keys" });
      rm.addEventListener("click", function () { removeKeys(); status.textContent = "All saved AI and market-data keys were removed from this browser."; });
      return [
        h("API keys"),
        p("Your own AI or market-data keys are used straight from this browser. By default a key is kept only for this browser tab and is forgotten when you close it."),
        el("label", { for: "fl-remember" }, [cb, " Remember my keys on this device (convenient, but anyone using this browser profile or a browser extension could read them)"]),
        el("div", { class: "fl-row" }, [rm]),
        status,
        h("Your data"),
        p("Your portfolio is saved only in this browser. Clearing site data, private browsing or switching browsers removes it. Export a backup from Data & settings regularly."),
        p("Last backup: " + (lget(BK) ? new Date(+lget(BK)).toLocaleDateString() : "never from this browser."))
      ];
    }
  };
  var TITLES = [["disclaimer", "Disclaimer"], ["privacy", "Privacy"], ["terms", "Terms"], ["storage", "Storage & keys"]];

  var openEl = null, lastFocus = null;
  function closeDialog(quiet) { if (openEl) { openEl.remove(); openEl = null; document.removeEventListener("keydown", trap, true); if (quiet !== true && !lget(ACK)) setTimeout(showFirstRun, 0); else if (lastFocus && lastFocus.focus) lastFocus.focus(); } }
  function trap(e) {
    if (!openEl) return;
    if (e.key === "Escape" && !openEl.getAttribute("data-modal")) { e.preventDefault(); closeDialog(); return; }
    if (e.key !== "Tab") return;
    var f = [].slice.call(openEl.querySelectorAll("button,input,a[href],[tabindex]:not([tabindex='-1'])")).filter(function (x) { return !x.disabled && x.offsetParent !== null; });
    if (!f.length) return;
    var first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    else if (!openEl.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
  }
  function mount(dlg, modal) {
    closeDialog(true);
    lastFocus = document.activeElement;
    var back = el("div", { class: "fl-back" }, [dlg]);
    if (modal) back.setAttribute("data-modal", "1");
    else back.addEventListener("mousedown", function (e) { if (e.target === back) closeDialog(); });
    document.body.appendChild(back); openEl = back;
    document.addEventListener("keydown", trap, true);
    var f = dlg.querySelector("button"); if (f) f.focus();
  }
  function showInfo(which) {
    var dlg = el("div", { class: "fl-dlg", role: "dialog", "aria-modal": "true", "aria-label": "Legal and privacy" });
    var title = el("h2", { text: "Legal, privacy and storage" });
    var tabs = el("div", { class: "fl-tabs", role: "tablist" });
    var body = el("div");
    function select(k) {
      [].forEach.call(tabs.children, function (b) { b.setAttribute("aria-selected", b.getAttribute("data-k") === k ? "true" : "false"); });
      body.textContent = "";
      DOCS[k](body).forEach(function (n) { body.appendChild(n); });
    }
    TITLES.forEach(function (t) {
      var b = el("button", { type: "button", role: "tab", "data-k": t[0], text: t[1], "aria-selected": "false" });
      b.addEventListener("click", function () { select(t[0]); });
      tabs.appendChild(b);
    });
    var close = el("button", { type: "button", class: "fl-btn fl-primary", text: "Close" });
    close.addEventListener("click", function () { closeDialog(); });
    dlg.appendChild(title); dlg.appendChild(tabs); dlg.appendChild(body);
    dlg.appendChild(el("div", { class: "fl-row" }, [close]));
    mount(dlg, false); select(which || "disclaimer");
  }
  window.FLShell = { showInfo: showInfo };

  /* ---------- 3. First-run acknowledgement ---------- */
  function showFirstRun() {
    var dlg = el("div", { class: "fl-dlg", role: "dialog", "aria-modal": "true", "aria-label": "Before you start" });
    dlg.appendChild(el("h2", { text: "Before you start" }));
    dlg.appendChild(el("p", { class: "fl-sub", text: "Financial Lens helps you understand your own portfolio." }));
    dlg.appendChild(ul([
      "It is educational and not financial, tax or legal advice. Figures are estimates and can be wrong or out of date.",
      "Your portfolio stays in this browser. Nothing is uploaded unless you use the AI or market-data features, which send data to the provider you choose.",
      "Your data lives only in this browser, so export a backup from Data & settings now and then."
    ]));
    var go = el("button", { type: "button", class: "fl-btn fl-primary", text: "I understand, continue" });
    go.addEventListener("click", function () { lset(ACK, new Date().toISOString()); closeDialog(true); });
    var row = el("div", { class: "fl-row" }, [go]);
    [["disclaimer", "Disclaimer"], ["privacy", "Privacy"], ["terms", "Terms"]].forEach(function (t) {
      var b = el("button", { type: "button", class: "fl-btn", text: "Read: " + t[1] });
      b.addEventListener("click", function () { showInfo(t[0]); });
      row.appendChild(b);
    });
    dlg.appendChild(row);
    mount(dlg, true);
  }

  /* ---------- 4. Backup reminder and persistent storage ---------- */
  var origClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    try { if (this.download && /backup/i.test(this.download)) lset(BK, String(Date.now())); } catch (e) {}
    return origClick.apply(this, arguments);
  };
  function hasRealData() {
    function holdings(k) { try { var d = JSON.parse(lget(k) || "null"); if (!d) return false; if (d.demo || (d.meta && d.meta.demo)) return false; return !!(d.holdings && d.holdings.length); } catch (e) { return false; } }
    return holdings("pl:portfolio-ledger-v1") || holdings("financial-lens-v2-data");
  }
  var banner = null;
  function checkBackup() {
    if (banner || openEl || !lget(ACK) || !hasRealData()) return;
    if (!lget(SEEN)) lset(SEEN, String(Date.now()));
    var last = +lget(BK) || 0, snooze = +lget(SNOOZE) || 0, now = Date.now(), DAY = 864e5;
    var due = last ? now - last > 30 * DAY : now - (+lget(SEEN)) > 10 * 60 * 1000;
    if (!due || now < snooze) return;
    banner = el("div", { class: "fl-banner", role: "status" }, [el("span", { text: last ? "It has been over a month since your last backup." : "Your data lives only in this browser. Save a backup so you can't lose it." })]);
    var open = el("button", { type: "button", text: "Open Data & settings" });
    open.addEventListener("click", function () {
      var t = [].slice.call(document.querySelectorAll("button,a,[role=tab]")).filter(function (b) { return /^\s*Data & settings\s*$/i.test(b.textContent); })[0];
      if (t) t.click();
      banner.remove(); banner = null; lset(SNOOZE, String(Date.now() + 2 * DAY));
    });
    var later = el("button", { type: "button", text: "Later" });
    later.addEventListener("click", function () { banner.remove(); banner = null; lset(SNOOZE, String(Date.now() + 7 * DAY)); });
    banner.appendChild(open); banner.appendChild(later); document.body.appendChild(banner);
  }
  function persist() { try { if (navigator.storage && navigator.storage.persist && hasRealData()) navigator.storage.persist(); } catch (e) {} }

  /* ---------- 5. Accessibility patches (mainly Pro) and key-field note ---------- */
  var busy = false;
  function patch() {
    if (busy) return; busy = true;
    try {
      if (!document.querySelector("main,[role=main]")) {
        var m = document.querySelector(".pl-main") || document.querySelector(".pl-content");
        if (m) { m.setAttribute("role", "main"); if (!m.id) m.id = "fl-main"; if (m.tabIndex < 0) m.tabIndex = -1; }
      }
      if (!document.querySelector(".fl-skip") && !document.querySelector("a.skip")) {
        var tgt = document.querySelector("[role=main]");
        if (tgt) {
          if (!tgt.id) tgt.id = "fl-main"; tgt.setAttribute("tabindex", "-1");
          var a = el("a", { class: "fl-skip", href: "#" + tgt.id, text: "Skip to main content" });
          a.addEventListener("click", function (e) { e.preventDefault(); tgt.focus(); });
          document.body.insertBefore(a, document.body.firstChild);
        }
      }
      // animated totals: stop announcing every step of the count-up
      [].forEach.call(document.querySelectorAll(".pu-hero-num[aria-live]"), function (n) { n.removeAttribute("aria-live"); });
      // very small text up to a readable minimum
      [].forEach.call(document.querySelectorAll(".mono,[style*='font-size']"), function (n) {
        if (n.getAttribute("data-fl-fs")) return;
        var fs = parseFloat(getComputedStyle(n).fontSize);
        if (fs && fs < 11 && n.textContent.trim()) { n.style.fontSize = "11px"; }
        n.setAttribute("data-fl-fs", "1");
      });
      // About section at the bottom of Data & settings (holds the Legal button)
      (function () {
        var main = document.querySelector("main,[role=main]"), old = document.getElementById("fl-about");
        var h1 = main && main.querySelector("h1"), txt = h1 ? h1.textContent : "";
        var onData = !!main && (/^Data & settings/i.test(txt) || /Your data stays on this device/i.test(txt));
        if (!onData) { if (old && old.parentNode) old.parentNode.removeChild(old); return; }
        var host = main;
        if (main.querySelector(".pl-top")) { // Pro: the content column is the last child of the main area
          var kids = [].filter.call(main.children, function (k) { return k.id !== "fl-about"; });
          host = kids[kids.length - 1] || main;
        }
        if (old && old.parentNode === host && host.lastElementChild === old) return;
        if (old && old.parentNode) old.parentNode.removeChild(old);
        var box = el("section", { id: "fl-about", "aria-labelledby": "fl-about-h" });
        box.appendChild(el("h2", { id: "fl-about-h", text: "About" }));
        box.appendChild(el("p", { text: "Financial Lens is an educational tool for looking at your own investments. Your data stays in this browser." }));
        var b = el("button", { type: "button", id: "fl-info", text: "Legal, privacy and terms", "aria-label": "Disclaimer, privacy and terms" });
        b.addEventListener("click", function () { showInfo("disclaimer"); });
        box.appendChild(b);
        host.appendChild(box);
      })();
      // key fields: tell people where the key is kept
      [].forEach.call(document.querySelectorAll("input[type=password]"), function (i) {
        if (i.getAttribute("data-fl-key")) return;
        var tag = (i.getAttribute("aria-label") || "") + " " + (i.placeholder || "");
        if (/pass(code|word)/i.test(tag) && !/key/i.test(tag)) return;
        i.setAttribute("data-fl-key", "1");
        var w = el("p", { class: "fl-keywarn" });
        w.appendChild(document.createTextNode(remember() ? "This key is remembered on this device; anyone using this browser could read it. Use a key with a spending limit. " : "This key is kept for this browser tab only and is forgotten when you close it. "));
        var b = el("button", { type: "button", text: "Storage options" }); b.addEventListener("click", function () { showInfo("storage"); });
        w.appendChild(b);
        if (i.parentNode) i.parentNode.insertBefore(w, i.nextSibling);
      });
    } catch (e) {}
    busy = false;
  }
  var t = null;
  new MutationObserver(function () { if (t) return; t = setTimeout(function () { t = null; patch(); }, 400); }).observe(document.documentElement, { childList: true, subtree: true });

  /* ---------- 6. Mount ---------- */
  FL.afterMount = function () {
    if (!lget(ACK)) showFirstRun();
    patch(); persist();
    setTimeout(checkBackup, 4000); setInterval(checkBackup, 5 * 60 * 1000);
  };
})();
