/* Financial Lens combined: mode switch + data bridge.
 * Runs before either app loads. Everything here uses only this browser's local storage; nothing is sent anywhere.
 *
 * Classic (original) stores its portfolio under "pl:portfolio-ledger-*" keys.
 * Lite stores it as one JSON blob under "financial-lens-v2-data" (plus prefs under "financial-lens-v2-prefs").
 * Before the chosen app starts, this script copies whichever side changed most recently into the other,
 * so both always open on the same positions, history, targets and yield overrides. Settings that exist in only
 * one app (Classic's journal/notes/checking, Lite's retirement sliders) stay where they are and are not touched.
 */
(function () {
  "use strict";
  var MODE_KEY = "fl-combined-mode", SYNC_KEY = "fl-combined-sync", SEEN_KEY = "fl-combined-seen";
  var C = { // Classic keys (stored with the "pl:" prefix by Classic's own storage shim)
    data: "pl:portfolio-ledger-v1", history: "pl:portfolio-ledger-history-v1", targets: "pl:portfolio-ledger-targets-v1",
    snaps: "pl:portfolio-ledger-snapshots-v1", yld: "pl:portfolio-ledger-yield-overrides-v1", hide: "pl:portfolio-ledger-hide-values-v1",
    demoDone: "fi-auto-demo-done"
  };
  var L = { data: "financial-lens-v2-data", prefs: "financial-lens-v2-prefs" };

  // One storage shim for both apps (Classic's own would use "pl:" keys; Lite's would use bare keys). Use "pl:" for both.
  if (!window.storage) {
    window.storage = {
      get: function (k) { return Promise.resolve().then(function () { var v = localStorage.getItem("pl:" + k); return v === null ? null : { key: k, value: v }; }); },
      set: function (k, v) { return Promise.resolve().then(function () { localStorage.setItem("pl:" + k, v); return { key: k, value: v }; }); },
      delete: function (k) { return Promise.resolve().then(function () { localStorage.removeItem("pl:" + k); return { key: k, deleted: true }; }); },
      list: function (p) { return Promise.resolve().then(function () { var r = [], pre = "pl:" + (p || ""); for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && k.indexOf(pre) === 0) r.push(k.slice(3)); } return { keys: r }; }); }
    };
  }

  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function pj(k, fb) { var v = get(k); if (v === null || v === "") return fb; try { var o = JSON.parse(v); return o === null || o === undefined ? fb : o; } catch (e) { return fb; } }
  function setItem(k, v) { localStorage.setItem(k, v); }
  function del(k) { localStorage.removeItem(k); }

  function normMeta(m) {
    m = m || {}; var o = { fileName: m.fileName || null, uploadedAt: m.uploadedAt || null, snapshotDate: m.snapshotDate || null };
    if (m.demo) o.demo = true; return o;
  }
  function empty(p) { return !p.holdings.length && !Object.keys(p.snapshots).length && !p.history.length; }

  function readClassic() {
    var d = pj(C.data, null), present = d !== null;
    d = d || {};
    return { present: present, holdings: d.holdings || [], meta: normMeta(d), history: pj(C.history, []), snapshots: pj(C.snaps, {}),
      targets: pj(C.targets, {}), yieldOv: pj(C.yld, {}), hide: get(C.hide) === "1" };
  }
  function readLite() {
    var d = pj(L.data, null), present = d !== null, pr = pj(L.prefs, {});
    d = d || {};
    return { present: present, holdings: d.holdings || [], meta: normMeta(d.meta), history: d.history || [], snapshots: d.snapshots || {},
      targets: d.targets || {}, yieldOv: d.yieldOv || {}, hide: !!pr.hide };
  }
  function stable(o) {
    if (o === null || typeof o !== "object") return JSON.stringify(o);
    if (Array.isArray(o)) return "[" + o.map(stable).join(",") + "]";
    return "{" + Object.keys(o).sort().map(function (k) { return JSON.stringify(k) + ":" + stable(o[k]); }).join(",") + "}";
  }
  function fp(p) {
    var s = stable({ h: p.holdings, m: p.meta, y: p.history, s: p.snapshots, t: p.targets, o: p.yieldOv, x: p.hide });
    var h1 = 5381, h2 = 52711; for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i); h1 = ((h1 << 5) + h1 + c) | 0; h2 = ((h2 << 5) ^ h2 ^ c) | 0; }
    return s.length + ":" + (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36);
  }

  function writeClassic(p) {
    var meta = {}; for (var k in p.meta) if (p.meta[k] !== null) meta[k] = p.meta[k];
    if (empty(p)) {
      [C.data, C.history, C.targets, C.snaps, C.yld].forEach(del);
    } else {
      var rec = { holdings: p.holdings }; for (var k2 in meta) rec[k2] = meta[k2];
      setItem(C.data, JSON.stringify(rec));
      setItem(C.history, JSON.stringify(p.history)); setItem(C.snaps, JSON.stringify(p.snapshots));
      setItem(C.targets, JSON.stringify(p.targets)); setItem(C.yld, JSON.stringify(p.yieldOv));
    }
    setItem(C.hide, p.hide ? "1" : "0");
    setItem(C.demoDone, "1");
  }
  function writeLite(p) {
    var d = pj(L.data, {}); if (typeof d !== "object" || !d) d = {};
    d.holdings = p.holdings; d.snapshots = p.snapshots; d.history = p.history; d.meta = p.meta; d.targets = p.targets; d.yieldOv = p.yieldOv;
    setItem(L.data, JSON.stringify(d));
    var pr = pj(L.prefs, {}); pr.hide = !!p.hide; setItem(L.prefs, JSON.stringify(pr));
  }

  function when(p) { return (p.meta.uploadedAt || "") + "|" + (p.meta.snapshotDate || ""); }

  var FL = window.FLCombined = { mode: "classic", note: "", ready: false };

  FL.sync = function (wantMode) {
    var c = readClassic(), l = readLite(), fc = fp(c), fl = fp(l);
    var st = pj(SYNC_KEY, {}) || {};
    var cCh = fc !== st.c, lCh = fl !== st.l, src = null; // src: which side's data wins
    if (fc === fl) src = null;
    else if (cCh && !lCh) src = "classic";
    else if (lCh && !cCh) src = "lite";
    else if (empty(c) && !empty(l)) src = "lite";
    else if (empty(l) && !empty(c)) src = "classic";
    else if (st.last === "classic" || st.last === "lite") src = st.last;
    else src = when(l) > when(c) ? "lite" : "classic";
    var res = { src: src, ok: true };
    try {
      if (src === "classic") writeLite(c); else if (src === "lite") writeClassic(l);
    } catch (e) {
      res.ok = false; res.error = e && e.message ? e.message : String(e);
    }
    return res;
  };

  FL.boot = function () {
    var q = ""; try { q = new URLSearchParams(location.search).get("mode") || ""; } catch (e) {}
    var mode = q === "lite" || q === "classic" ? q : (get(MODE_KEY) === "lite" ? "lite" : "classic");
    var r = { ok: true };
    try { r = FL.sync(mode); } catch (e) { r = { ok: false, error: String(e) }; }
    if (!r.ok) { // couldn't copy (browser storage full): open on the side that holds the freshest data
      mode = r.src || mode; FL.note = "Couldn't copy your data into the other design (browser storage is full), so it is unchanged there. You are viewing the " + (mode === "lite" ? "Essentials" : "Pro") + " design that has your latest data.";
    }
    try { setItem(MODE_KEY, mode); } catch (e) {}
    FL.mode = mode;
    var c = readClassic(), l = readLite();
    try { setItem(SYNC_KEY, JSON.stringify({ c: fp(c), l: fp(l), last: mode })); } catch (e) {}
    var anyData = !empty(c) || !empty(l);
    if (anyData) { try { setItem(SEEN_KEY, "1"); } catch (e) {} }
    // sample data opens only on a true first visit (never again after the person has had, or cleared, data)
    window.__AUTO_DEMO__ = !anyData && get(SEEN_KEY) !== "1" && !l.present;
    FL.ready = true;
    return mode;
  };

  // remember "has had data" and "which side is freshest" when the page goes away
  function leaving() {
    try {
      var c = readClassic(), l = readLite();
      if (!empty(c) || !empty(l)) setItem(SEEN_KEY, "1");
      var st = pj(SYNC_KEY, {}) || {}; st.last = FL.mode; setItem(SYNC_KEY, JSON.stringify(st));
    } catch (e) {}
  }
  window.addEventListener("pagehide", leaving);

  FL.switchTo = function (mode) {
    if (mode === FL.mode) return;
    try { setItem(MODE_KEY, mode); } catch (e) {}
    setTimeout(function () { // let the app finish saving, then open the other design
      try { var u = new URL(location.href); u.searchParams.delete("mode"); u.searchParams.delete("theme"); history.replaceState(null, "", u.toString()); } catch (e) {}
      location.reload();
    }, 250);
  };

  FL.mountToggle = function () {
    if (document.getElementById("fl-toggle")) return;
    var css = document.createElement("style");
    css.textContent = [
      "#fl-toggle{position:fixed;z-index:2147483000;left:50%;top:10px;transform:translateX(-50%);display:flex;gap:2px;padding:3px;border-radius:999px;background:#14201F;box-shadow:0 6px 24px rgba(0,0,0,.35);font:600 13px/1 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;border:1px solid rgba(255,255,255,.18)}",
      "#fl-toggle button{appearance:none;border:0;background:transparent;color:#C9D6D0;padding:9px 16px;border-radius:999px;cursor:pointer;font:inherit;letter-spacing:.01em}",
      "#fl-toggle button:hover{color:#fff}",
      "#fl-toggle button[aria-pressed=true]{background:#F3F0E8;color:#14201F;cursor:default}",
      "#fl-toggle button:focus-visible{outline:3px solid #4FD1B5;outline-offset:1px}",
      "#fl-note{position:fixed;z-index:2147483000;left:50%;top:56px;transform:translateX(-50%);max-width:min(560px,92vw);background:#A94A06;color:#fff;padding:10px 14px;border-radius:10px;font:14px/1.35 system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.35)}",
      "@media (max-width:760px){#fl-toggle{top:4px;left:auto;right:8px;transform:none;padding:2px}#fl-toggle button{padding:6px 12px;font-size:12px}}",
      "@media print{#fl-toggle,#fl-note{display:none}}"
    ].join("");
    document.head.appendChild(css);
    var box = document.createElement("div"); box.id = "fl-toggle"; box.setAttribute("role", "group"); box.setAttribute("aria-label", "Choose design");
    [["classic", "Pro"], ["lite", "Essentials"]].forEach(function (m) {
      var b = document.createElement("button"); b.type = "button"; b.textContent = m[1]; b.setAttribute("data-mode", m[0]);
      b.setAttribute("aria-pressed", FL.mode === m[0] ? "true" : "false");
      b.title = m[0] === "classic" ? "The full Financial Lens (Pro)" : "The simpler Essentials design";
      b.addEventListener("click", function () { FL.switchTo(m[0]); });
      box.appendChild(b);
    });
    document.body.appendChild(box);
    if (FL.note) {
      var n = document.createElement("div"); n.id = "fl-note"; n.setAttribute("role", "alert"); n.textContent = FL.note;
      n.addEventListener("click", function () { n.remove(); }); document.body.appendChild(n);
    }
  };

  FL.load = function () {
    var mode = FL.boot();
    function done() {
      FL.mountToggle();
      var sh = document.createElement("script"); sh.src = "shell.js?v=1";
      sh.onload = function () {
        try { if (FL.afterMount) FL.afterMount(); } catch (e) {}
        var ad = document.createElement("script"); ad.src = "advisor.js?v=1"; document.body.appendChild(ad);
      };
      document.body.appendChild(sh);
    }
    if (mode === "lite") { var l = document.createElement("link"); l.rel = "stylesheet"; l.href = "lite/app.css"; document.head.appendChild(l); }
    var s = document.createElement("script"); s.src = (mode === "lite" ? "lite/app.js" : "classic/app.js") + "?v=1"; s.onload = done;
    s.onerror = function () { var r = document.getElementById("root"); if (r) r.textContent = "Couldn't load the " + mode + " design files."; done(); };
    document.body.appendChild(s);
  };
})();
