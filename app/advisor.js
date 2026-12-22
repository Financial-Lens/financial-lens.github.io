/* Financial Lens: Plan check-up.
 * Adds a "Plan" button to the Pro | Essentials switch. It opens a calm panel with a short profile (age, spending, accounts,
 * risk, goals...) and advisor-style checks that combine that profile with the positions already loaded in the app.
 * Works the same in both designs. Everything stays in this browser's local storage; nothing is sent anywhere.
 * Educational estimates only: not tax, legal, insurance or investment advice. */
(function () {
  "use strict";
  var PK = "fl-profile-v1";
  var FL = window.FLCombined || {};
  var TAX_YEAR = 2026;

  /* ---------- storage ---------- */
  function lget(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function pj(k, fb) { var v = lget(k); if (!v) return fb; try { var o = JSON.parse(v); return o == null ? fb : o; } catch (e) { return fb; } }
  var P = pj(PK, {}); if (typeof P !== "object" || Array.isArray(P)) P = {};
  P.acct = P.acct || {}; P.goals = P.goals || []; P.check = P.check || {}; P.mix = P.mix || {};
  var saveT = null;
  function save() { clearTimeout(saveT); saveT = setTimeout(function () { try { localStorage.setItem(PK, JSON.stringify(P)); } catch (e) {} }, 250); }

  function readHoldings() {
    var d, hide = false;
    if (FL.mode === "lite") {
      d = pj("financial-lens-v2-data", {}); hide = !!(pj("financial-lens-v2-prefs", {}) || {}).hide;
    } else {
      d = pj("pl:portfolio-ledger-v1", {}); hide = lget("pl:portfolio-ledger-hide-values-v1") === "1";
    }
    var hs = (d && d.holdings) || [];
    return { holdings: hs.filter(function (h) { return h && typeof h.value === "number" && h.value > 0; }), hide: hide };
  }

  /* ---------- helpers ---------- */
  function num(v) { if (v === "" || v == null) return null; var n = Number(v); return isFinite(n) ? n : null; }
  function has(v) { return v !== null && v !== undefined && v !== "" && isFinite(Number(v)); }
  function money(n) { if (!isFinite(n)) return "—"; var s = Math.abs(Math.round(n)).toLocaleString("en-US"); return (n < 0 ? "-$" : "$") + s; }
  function pct(n, d) { return (isFinite(n) ? n : 0).toFixed(d == null ? 1 : d) + "%"; }
  function sum(a, f) { return a.reduce(function (s, x) { return s + f(x); }, 0); }
  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    if (attrs) for (var k in attrs) { if (k === "text") e.textContent = attrs[k]; else if (k === "class") e.className = attrs[k]; else if (attrs[k] !== null && attrs[k] !== undefined) e.setAttribute(k, attrs[k]); }
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return e;
  }
  var hideOn = false;
  function mask(s) { return hideOn ? String(s).replace(/-?\$[\d,]+(\.\d+)?/g, "$•••") : s; }

  /* ---------- tax and plan tables (federal, approximate, tax year 2026) ---------- */
  var BR = {
    single: { std: 16100, b: [[12400, .10], [50400, .12], [105700, .22], [201775, .24], [256225, .32], [640600, .35], [Infinity, .37]] },
    joint: { std: 32200, b: [[24800, .10], [100800, .12], [211400, .22], [403550, .24], [512450, .32], [768700, .35], [Infinity, .37]] }
  };
  function marginal(taxable, f) { var b = BR[f].b; for (var i = 0; i < b.length; i++) if (taxable <= b[i][0]) return b[i][1]; return .37; }
  var NO_TAX_STATES = { AK: 1, FL: 1, NV: 1, NH: 1, SD: 1, TN: 1, TX: 1, WA: 1, WY: 1 };
  var STATES = "AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split(" ");
  var RMD_DIV = { 72: 27.4, 73: 26.5, 74: 25.5, 75: 24.6 };
  function rmdAge(birth) { return birth <= 1950 ? 72 : birth <= 1959 ? 73 : 75; }
  function fraOf(birth) { if (birth <= 1954) return 66; if (birth >= 1960) return 67; return 66 + (birth - 1954) * 2 / 12; }
  function ssFactor(claim, fra) {
    var m = Math.round((fra - claim) * 12);
    if (m >= 0) return 1 - Math.min(m, 36) * 5 / 900 - Math.max(0, m - 36) * 5 / 1200;
    return 1 + Math.min(-m, Math.round((70 - fra) * 12)) * (2 / 3) / 100;
  }
  var ASSUME = { stock: .07, reit: .065, bond: .04, cash: .025 }; // long-run nominal planning assumptions, not forecasts

  /* ---------- classify holdings and accounts ---------- */
  function cls(h) {
    var t = String(h.type || ""), c = String(h.category || ""), d = String(h.description || "");
    if (/^cash$/i.test(t) || /cash|money market/i.test(c) || /money market/i.test(d)) return "cash";
    if (/reit|real estate/i.test(c + " " + d)) return "reit";
    if (/bond|treasury|fixed|muni|income/i.test(c) || /^bond/i.test(t)) return "bond";
    return "stock";
  }
  function guessAcct(name) {
    name = String(name || "");
    if (/roth/i.test(name)) return "roth";
    if (/\bhsa\b/i.test(name)) return "hsa";
    if (/\bira\b|401|403|\bsep\b|simple|\btsp\b|pension|rollover|annuity/i.test(name)) return "traditional";
    return "taxable";
  }
  function acctType(name) { return P.acct[name] || guessAcct(name); }
  var ACCT_LABEL = { taxable: "Taxable", traditional: "Pre-tax (traditional IRA, 401(k))", roth: "Roth", hsa: "HSA" };

  /* ---------- the checks ---------- */
  function ctx() {
    var r = readHoldings(), hs = r.holdings; hideOn = r.hide;
    var total = sum(hs, function (h) { return h.value; });
    var c = { hs: hs, total: total, byCls: { stock: 0, bond: 0, cash: 0, reit: 0 }, accts: {} };
    hs.forEach(function (h) {
      var k = cls(h); c.byCls[k] += h.value;
      var a = acctType(h.accountName); c.accts[a] = (c.accts[a] || 0) + h.value;
    });
    c.age = has(P.age) ? Number(P.age) : null;
    c.retire = has(P.retireAge) ? Number(P.retireAge) : null;
    c.birth = c.age != null ? new Date().getFullYear() - c.age : null;
    c.f = P.filing === "joint" ? "joint" : "single";
    c.spend = has(P.spend) ? Number(P.spend) : null;
    c.retired = c.age != null && c.retire != null && c.age >= c.retire;
    c.infl = has(P.infl) ? Number(P.infl) / 100 : .025;
    c.horizon = has(P.horizon) ? Number(P.horizon) : (c.age != null && c.retire != null && c.retire > c.age ? c.retire - c.age : null);
    c.ss = has(P.ssFra) ? Number(P.ssFra) : null;
    c.claim = has(P.claim) ? Number(P.claim) : 67;
    c.other = has(P.other) ? Number(P.other) : 0;
    c.bracket = has(P.bracket) ? Number(P.bracket) / 100 : null;
    var gross = c.total ? (c.byCls.stock * ASSUME.stock + c.byCls.reit * ASSUME.reit + c.byCls.bond * ASSUME.bond + c.byCls.cash * ASSUME.cash) / c.total : null;
    c.gross = gross;
    var withER = hs.filter(function (h) { return has(h.expenseRatio); });
    c.er = withER.length ? sum(withER, function (h) { return h.value * Number(h.expenseRatio) / 100; }) / sum(withER, function (h) { return h.value; }) : 0;
    c.erKnown = withER.length ? sum(withER, function (h) { return h.value; }) / (c.total || 1) : 0;
    return c;
  }
  function grow(pv, contrib, r, n) { // future value, annual compounding
    if (!n) return pv;
    var g = Math.pow(1 + r, n);
    return pv * g + (Math.abs(r) < 1e-9 ? contrib * n : contrib * (g - 1) / r);
  }
  function need(title, what, tab) { return { title: title, status: "need", headline: "Add " + what + " in your profile to see this check.", tab: tab || "profile" }; }
  function noHoldings(title) { return { title: title, status: "need", headline: "Import or load your holdings first, then this check will run.", tab: "none" }; }

  var CHECKS = [];

  CHECKS.push(function emergency(c) {
    var T = "Emergency fund";
    if (!c.hs.length && !has(P.cashOut)) return noHoldings(T);
    if (c.spend == null && !has(P.monthly)) return need(T, "your annual spending");
    var monthly = has(P.monthly) ? Number(P.monthly) : c.spend / 12;
    var cashIn = sum(c.hs.filter(function (h) { return cls(h) === "cash" && acctType(h.accountName) === "taxable"; }), function (h) { return h.value; });
    var out = has(P.cashOut) ? Number(P.cashOut) : 0, cash = cashIn + out, mo = cash / monthly;
    var lo = c.retired ? 6 : 3, hi = c.retired ? 12 : 6;
    var st = mo >= lo ? "good" : mo >= lo / 2 ? "watch" : "act";
    var head = mo >= hi ? "Your cash covers about " + mo.toFixed(1) + " months of spending, comfortably past the " + lo + " to " + hi + " month range."
      : mo >= lo ? "Your cash covers about " + mo.toFixed(1) + " months of spending, inside the " + lo + " to " + hi + " month range."
      : "Your cash covers about " + mo.toFixed(1) + " months of spending. A common aim is " + lo + " to " + hi + ".";
    var b = [];
    if (mo < lo) b.push("Building up to " + lo + " months would take " + money(lo * monthly - cash) + " more. Most advisors do this before adding to investments.");
    if (mo > hi * 1.5) b.push("Cash well above " + hi + " months may be doing less for you than invested money, unless a big purchase is coming.");
    if (!c.retired && P.dependents) b.push("With dependents or one income, lean toward the upper end of the range.");
    if (c.retired) b.push("In retirement, a larger cash buffer lets you avoid selling investments in a down market.");
    return { title: T, status: st, headline: head, stats: [["Spending a month", money(monthly)], ["Accessible cash", money(cash), "taxable accounts + cash outside"], ["Months covered", mo.toFixed(1)]], bullets: b,
      how: ["Counts cash and money market holdings in taxable accounts, plus the cash outside this tool that you entered.", "Monthly spending is annual spending divided by 12 unless you entered a monthly figure."] };
  });

  CHECKS.push(function location(c) {
    var T = "Asset location";
    if (!c.hs.length) return noHoldings(T);
    var tax = c.hs.filter(function (h) { return acctType(h.accountName) === "taxable"; });
    var deferred = c.accts.traditional || 0, roth = c.accts.roth || 0, hsa = c.accts.hsa || 0;
    var rate = (c.bracket != null ? c.bracket : .22) + (has(P.stateRate) ? Number(P.stateRate) / 100 : 0);
    var flags = tax.map(function (h) {
      var k = cls(h), y = has(h.dividendYield) ? Number(h.dividendYield) / 100 : 0;
      var why = k === "bond" ? "Bond interest is taxed at ordinary rates." : k === "reit" ? "REIT payouts are mostly taxed at ordinary rates." : y >= .03 ? "A " + pct(y * 100) + " yield is taxed every year." : null;
      return why ? { h: h, why: why, drag: h.value * Math.max(y, k === "bond" ? .03 : 0) * rate } : null;
    }).filter(Boolean).sort(function (a, b) { return b.drag - a.drag; });
    var sheltered = deferred + roth + hsa;
    var st = !sheltered ? "info" : flags.length ? "watch" : "good";
    var head = !sheltered ? "No tax-sheltered account is tagged yet, so there is nowhere to move income-heavy holdings. Check the account tags in your profile."
      : flags.length ? flags.length + " taxable holding" + (flags.length > 1 ? "s" : "") + " throw off income that would be taxed less in an IRA or 401(k): about " + money(sum(flags, function (f) { return f.drag; })) + " a year in tax."
      : "Your tax-heavy holdings (bonds, REITs, high yielders) are already in sheltered accounts, or you hold none in taxable.";
    var b = flags.slice(0, 5).map(function (f) { return f.h.symbol + " (" + money(f.h.value) + ", " + f.h.accountName + "): " + f.why; });
    if (flags.length) b.push("You can't move holdings between accounts without selling. Easier routes: direct new contributions to the taxable-heavy side, or swap inside the IRA/401(k), where trades aren't taxed, so each account ends up holding the right pieces.");
    if (roth && deferred && c.hs.some(function (h) { return acctType(h.accountName) === "roth" && cls(h) === "bond"; })) b.push("You hold bonds in a Roth. Roth space is usually best spent on your highest-growth holdings; bonds fit better in the pre-tax account.");
    return { title: T, status: st, headline: head, stats: [["Taxable", money(c.accts.taxable || 0)], ["Pre-tax", money(deferred)], ["Roth + HSA", money(roth + hsa)]], bullets: b,
      how: ["Account types come from your profile tags (guessed from names until you change them).", "Estimated tax uses your federal bracket" + (c.bracket == null ? " (22% assumed until you enter yours)" : "") + " plus state rate if entered, on the yield of each flagged holding. Qualified dividends are taxed lower, so treat this as an upper bound."] };
  });

  CHECKS.push(function roth(c) {
    var T = "Roth conversion window";
    if (c.age == null || c.retire == null) return need(T, "your age and retirement age");
    var trad = c.accts.traditional || 0;
    if (!trad && c.hs.length) return { title: T, status: "info", headline: "No pre-tax (traditional) accounts are tagged, so there is nothing to convert. Tag your IRA or 401(k) accounts in the profile if that's wrong.", stats: [["Pre-tax balance", money(0)]], how: ["Roth conversions move pre-tax money into a Roth and are taxed as income that year."] };
    var T0 = BR[c.f], ra = rmdAge(c.birth), start = Math.max(c.retire, c.age), end = Math.min(c.claim, ra) - 1, yrs = Math.max(0, end - start + 1);
    var base = c.other - T0.std, room12 = Math.max(0, T0.b[1][0] - base), room22 = Math.max(0, T0.b[2][0] - base);
    var yrsToRmd = Math.max(0, ra - c.age), balAtRmd = trad * Math.pow(1.035, yrsToRmd), rmd = balAtRmd / (RMD_DIV[ra] || 24.6);
    var ssAnn = c.ss != null ? c.ss * 12 * ssFactor(c.claim, fraOf(c.birth)) : 0;
    var future = Math.max(0, rmd + c.other + ssAnn * .85 - T0.std), later = marginal(future, c.f);
    var cheap = later > .12;
    var st = yrs === 0 ? "info" : cheap ? "watch" : "good";
    var head = yrs === 0 ? "There's little or no gap between retiring and starting Social Security or RMDs, so a multi-year conversion window is short. A smaller yearly conversion may still help."
      : "Ages " + start + " to " + end + " look like a low-income window (" + yrs + " year" + (yrs > 1 ? "s" : "") + "). You could convert up to about " + money(room12) + " a year and stay in the 12% bracket"
        + (later > .12 ? ", versus roughly " + Math.round(later * 100) + "% on RMDs later." : ".");
    var b = [];
    if (yrs > 0) b.push("Filling the 22% bracket instead would allow about " + money(room22) + " a year; worth it only if you expect higher rates later.");
    if (c.retire > c.age) b.push("The window opens when you retire at " + c.retire + ". Any year before then with unusually low income (a sabbatical, a gap between jobs) can work too.");
    b.push("Pay the tax from a taxable account or cash, not from the converted money, or the benefit shrinks.");
    b.push("Big conversions can raise Medicare premiums (IRMAA, looked at two years later), reduce ACA subsidies and add state tax. Check before you convert.");
    return { title: T, status: st, headline: head, stats: [["Pre-tax balance", money(trad)], ["Room at 12%", money(room12) + "/yr"], ["Est. rate on later RMDs", Math.round(later * 100) + "%", "first RMD about " + money(rmd)]], bullets: b,
      how: ["Window = years after you stop working and before you claim Social Security or reach RMD age (" + ra + ").", "Uses " + TAX_YEAR + " federal brackets and the standard deduction (" + money(T0.std) + ") and assumes pension/other income is your only income in those years.", "Future RMD assumes your pre-tax balance grows about 3.5% a year after inflation. State taxes ignored."] };
  });

  CHECKS.push(function socialsec(c) {
    var T = "Social Security timing";
    if (c.birth == null) return need(T, "your age");
    if (c.ss == null) return need(T, "your Social Security estimate (from ssa.gov)");
    var fra = fraOf(c.birth), opts = [62, fra, 70].filter(function (a) { return a >= Math.max(62, c.age) || a === 70 && c.age <= 70; });
    if (!opts.length) return { title: T, status: "info", headline: "You're past the age where claiming timing matters. Benefits should already be running.", how: [] };
    var rows = opts.map(function (a) { var f = ssFactor(a, fra); return { a: a, mo: c.ss * f, f: f }; });
    function cum(r, x) { return x > r.a ? r.mo * 12 * (x - r.a) : 0; }
    var be = [];
    for (var i = 1; i < rows.length; i++) { var A = rows[i - 1], B = rows[i]; be.push({ from: A.a, to: B.a, age: (B.mo * B.a - A.mo * A.a) / (B.mo - A.mo) }); }
    var last = rows[rows.length - 1], first = rows[0];
    var lines = rows.map(function (r) { return "Claim at " + (r.a % 1 ? Math.floor(r.a) + " and " + Math.round((r.a % 1) * 12) + " months" : r.a) + ": " + money(r.mo) + "/month (" + Math.round(r.f * 100) + "% of your full benefit). By age 80 you'd have collected " + money(cum(r, 80)) + "; by 90, " + money(cum(r, 90)) + "."; });
    var b = lines.concat(be.map(function (x) { return "Waiting from " + (x.from % 1 ? x.from.toFixed(1) : x.from) + " to " + (x.to % 1 ? x.to.toFixed(1) : x.to) + " pays off if you live past about " + Math.round(x.age) + "."; }));
    b.push("If you're the higher earner in a couple, delaying also raises the survivor benefit your spouse will live on, which pushes the case toward waiting.");
    b.push("Waiting means covering the gap years from savings. Before " + (last.a) + " you'd need roughly " + money(c.spend ? Math.max(0, c.spend - c.other) : 0) + " a year from your portfolio" + (c.spend ? "" : " once you enter spending") + ".");
    var cl = rows.filter(function (r) { return Math.abs(r.a - c.claim) < .01; })[0];
    var head = cl ? "Claiming at " + c.claim + " would pay about " + money(cl.mo) + " a month. Waiting until 70 would raise that to " + money(last.mo) + ", while claiming at 62 would cut it to " + money(first.mo) + "." : "Claiming at " + first.a + " pays about " + money(first.mo) + " a month; waiting until 70 pays " + money(last.mo) + ".";
    return { title: T, status: "info", headline: head, stats: rows.map(function (r) { return ["At " + (r.a % 1 ? fra.toFixed(1).replace(".0", "") : r.a), money(r.mo) + "/mo"]; }), bullets: b,
      how: ["Your full-retirement-age (" + (fra % 1 ? Math.floor(fra) + " and " + Math.round((fra % 1) * 12) + " months" : fra) + ") estimate is the starting point; early and late claiming adjust it by the SSA's rules (up to 30% less at 62, 8% more per year up to 70).", "Shown in today's dollars with the same cost-of-living raise on every option. Taxes on benefits, working while claiming early, and your health or family history can change the answer."] };
  });

  CHECKS.push(function realreturn(c) {
    var T = "Real return after inflation and fees";
    if (!c.hs.length) return noHoldings(T);
    var real = (1 + c.gross) / (1 + c.infl) - 1, realNet = (1 + c.gross - c.er) / (1 + c.infl) - 1;
    var n = c.horizon, save = has(P.save) ? Number(P.save) : 0;
    var st = c.er > .008 ? "watch" : "good";
    var head = "At long-run assumptions your mix earns about " + pct(real * 100) + " a year above inflation before fees, and " + pct(realNet * 100) + " after fund fees of " + pct(c.er * 100, 2) + ".";
    var b = [], stats = [["Real return, before fees", pct(real * 100)], ["Real return, after fees", pct(realNet * 100)], ["Average fund fee", pct(c.er * 100, 2)]];
    if (n) {
      var fv0 = grow(c.total, save, real, n), fv1 = grow(c.total, save, realNet, n), lost = fv0 - fv1;
      stats.push(["Lost to fees over " + n + " years", money(lost), "in today's dollars"]);
      head += " Over " + n + " years, fees cost you about " + money(lost) + " in today's dollars.";
      var cheap = grow(c.total, save, (1 + c.gross - .001) / (1 + c.infl) - 1, n) - fv1;
      if (c.er > .0015) b.push("Moving the same mix into funds averaging 0.10% would keep roughly " + money(cheap) + " more.");
      b.push("Projected: " + money(fv1) + " in today's dollars after " + n + " years" + (save ? ", adding " + money(save) + " a year." : "."));
    } else b.push("Add your retirement age (or time horizon) in the profile to see the lifetime dollar cost of fees.");
    if (c.erKnown < .9) b.push("Fees are known for " + Math.round(c.erKnown * 100) + "% of your holdings by value. Individual stocks and cash count as zero; fill in any fund ratios the import missed.");
    return { title: T, status: st, headline: head, stats: stats, bullets: b,
      how: ["Planning assumptions by asset class before fees: stocks 7%, REITs 6.5%, bonds 4%, cash 2.5% (nominal); inflation " + pct(c.infl * 100) + ". These are illustrations, not forecasts.", "Fund fees are the value-weighted expense ratio of holdings that report one. Returns are not guaranteed."] };
  });

  CHECKS.push(function withdrawal(c) {
    var T = "Withdrawal rate check";
    if (!c.hs.length) return noHoldings(T);
    if (c.spend == null) return need(T, "your annual spending");
    var real = (1 + c.gross - c.er) / (1 + c.infl) - 1, save = has(P.save) ? Number(P.save) : 0;
    var yrs = c.retired ? 0 : (c.retire != null && c.age != null ? Math.max(0, c.retire - c.age) : 0);
    var bal = grow(c.total, save, real, yrs), ssAnn = c.ss != null && c.birth != null ? c.ss * 12 * ssFactor(c.claim, fraOf(c.birth)) : 0;
    var gap1 = Math.max(0, c.spend - c.other), gap2 = Math.max(0, c.spend - c.other - ssAnn);
    var r1 = gap1 / bal * 100, r2 = gap2 / bal * 100;
    var rate = c.claim > (c.retire || 0) && c.ss != null ? r1 : r2;
    var st = rate <= 3.5 ? "good" : rate <= 4.5 ? "watch" : "act";
    var head = "Planned spending needs " + money(Math.max(gap1, gap2)) + " a year from your portfolio" + (yrs ? " (" + money(bal) + " by " + c.retire + ", in today's dollars)" : "") + ", a " + pct(rate) + " withdrawal rate. "
      + (rate <= 3.5 ? "That's on the sustainable side." : rate <= 4.5 ? "That's near the common 4% rule-of-thumb limit." : "That's above 4.5%, which has often not lasted 30 years.");
    var b = ["A portfolio of " + money(gap1 * 25) + " would support " + money(gap1) + " a year at 4%." + (bal < gap1 * 25 ? " You're " + money(gap1 * 25 - bal) + " short of that today." : "")];
    if (c.ss != null) b.push("Once Social Security starts at " + c.claim + ", the draw falls to about " + money(gap2) + " a year (" + pct(r2) + ").");
    if (c.retire != null && c.retire < 60) b.push("Retiring before 60 means a 40 to 50 year horizon; many planners use 3.0 to 3.5% for that.");
    b.push("For a market-by-market view with odds of success, use the retirement tools in the app.");
    return { title: T, status: st, headline: head, stats: [["Planned spending", money(c.spend)], ["Other income", money(c.other + ssAnn), c.ss != null ? "pension + Social Security" : "pension / other"], ["Withdrawal rate", pct(rate)]], bullets: b,
      how: ["Spending is in today's dollars; the balance is projected after inflation and fund fees using the same assumptions as above.", "Ignores taxes on withdrawals, so a pre-tax-heavy portfolio needs somewhat more."] };
  });

  CHECKS.push(function concentration(c) {
    var T = "Concentration and employer stock";
    if (!c.hs.length) return noHoldings(T);
    var by = {};
    c.hs.forEach(function (h) { var k = String(h.symbol || "").toUpperCase(), isStock = /^stock$/i.test(h.type) || /individual stock/i.test(h.category); if (!isStock) return; var o = by[k] = by[k] || { sym: k, v: 0, basis: 0, tax: 0 }; o.v += h.value; if (has(h.costBasis)) { o.basis += Number(h.costBasis); if (acctType(h.accountName) === "taxable") o.tax += h.value; } });
    var emp = String(P.employer || "").trim().toUpperCase();
    var rows = Object.keys(by).map(function (k) { var o = by[k]; o.pct = o.v / c.total * 100; return o; }).sort(function (a, b) { return b.pct - a.pct; });
    var over = rows.filter(function (o) { return o.pct > 10 || (emp && o.sym === emp && o.pct > 5); });
    var empRow = emp ? by[emp] : null;
    var st = over.length ? "act" : "good";
    var head = over.length ? over.map(function (o) { return o.sym + " is " + pct(o.pct) + " of your portfolio"; }).join("; ") + ". A common ceiling for one stock is 10%." : (rows.length ? "No single stock is above 10% of your portfolio. The largest is " + rows[0].sym + " at " + pct(rows[0].pct) + "." : "You hold no individual stocks, so no single company dominates.");
    var b = over.map(function (o) { var trim = o.v - c.total * .10; return o.sym + ": trimming to 10% means selling about " + money(Math.max(0, trim)) + "." + (o.tax ? " In a taxable account this may realize gains; trimming in an IRA/401(k) or giving appreciated shares to charity avoids that." : ""); });
    if (empRow) b.push("Your employer's stock is the same company that pays your salary, so a bad year can hit both. Many advisors suggest keeping it under 5 to 10%.");
    if (emp && !empRow) b.push("You entered " + emp + " as your employer stock, but it isn't in the loaded holdings. If you hold it in a plan elsewhere, count it yourself.");
    return { title: T, status: st, headline: head, stats: rows.slice(0, 3).map(function (o) { return [o.sym, pct(o.pct), money(o.v)]; }), bullets: b,
      how: ["Looks at individual stocks only, summed across accounts. Funds spread the risk but can still overlap; the Overlap tools show that.", "The 10% line is a rule of thumb, not a rule."] };
  });

  CHECKS.push(function drift(c) {
    var T = "Drift from your target mix";
    if (!c.hs.length) return noHoldings(T);
    var t = targetMix(), tot = t.stock + t.bond + t.cash;
    var cur = { stock: (c.byCls.stock + c.byCls.reit) / c.total * 100, bond: c.byCls.bond / c.total * 100, cash: c.byCls.cash / c.total * 100 };
    var rows = ["stock", "bond", "cash"].map(function (k) { return { k: k, cur: cur[k], tgt: t[k], d: cur[k] - t[k], dollars: (cur[k] - t[k]) / 100 * c.total }; });
    var worst = rows.reduce(function (a, r) { return Math.abs(r.d) > Math.abs(a.d) ? r : a; }, rows[0]);
    var off = Math.abs(worst.d) >= 5, nm = { stock: "stocks", bond: "bonds", cash: "cash" };
    var st = off ? "watch" : "good";
    var head = off ? "You're " + Math.abs(worst.d).toFixed(1) + " points " + (worst.d > 0 ? "over" : "under") + " your " + nm[worst.k] + " target (" + pct(worst.cur, 0) + " vs " + pct(worst.tgt, 0) + "). Past 5 points is a common trigger to rebalance." : "Your mix is within 5 points of target on every piece. No rebalancing needed right now.";
    var b = [];
    if (off) { rows.filter(function (r) { return Math.abs(r.d) >= 1; }).forEach(function (r) { b.push((r.d > 0 ? "Sell about " : "Add about ") + money(Math.abs(r.dollars)) + " of " + nm[r.k] + "."); }); b.push("To avoid taxes, rebalance with new contributions or inside IRAs and 401(k)s first, and sell in taxable accounts last."); }
    if (Math.abs(tot - 100) > 1) b.push("Your target mix adds up to " + Math.round(tot) + "%, not 100%. Adjust it in the profile.");
    var risk = riskFit(c, cur.stock); if (risk) b.push(risk);
    return { title: T, status: st, headline: head, stats: rows.map(function (r) { return [nm[r.k].replace(/^./, function (x) { return x.toUpperCase(); }), pct(r.cur, 0), "target " + pct(r.tgt, 0)]; }), bullets: b,
      how: ["Stocks include REITs. Bonds and cash are read from fund category and type. Your target comes from the profile (a default for your risk comfort until you set one).", "The Exposure and Rebalance tools in Pro use your own per-holding targets; this is the broad asset-class view."] };
  });
  function targetMix() {
    var d = { conservative: { stock: 40, bond: 50, cash: 10 }, moderate: { stock: 65, bond: 30, cash: 5 }, aggressive: { stock: 85, bond: 12, cash: 3 } }[P.risk || "moderate"];
    return { stock: has(P.mix.stock) ? Number(P.mix.stock) : d.stock, bond: has(P.mix.bond) ? Number(P.mix.bond) : d.bond, cash: has(P.mix.cash) ? Number(P.mix.cash) : d.cash };
  }
  function riskFit(c, stockPct) {
    var r = P.risk, h = c.horizon;
    if (h != null && h < 5 && stockPct > 60) return "Money needed within 5 years is usually kept mostly out of stocks; you hold " + pct(stockPct, 0) + " in stocks against a " + h + "-year horizon.";
    if (r === "conservative" && stockPct > 70) return "You describe yourself as conservative but hold " + pct(stockPct, 0) + " in stocks.";
    if (r === "aggressive" && stockPct < 60) return "You describe yourself as comfortable with risk but hold only " + pct(stockPct, 0) + " in stocks.";
    return null;
  }

  CHECKS.push(function goals(c) {
    var T = "Big goals";
    var gs = (P.goals || []).filter(function (g) { return g && has(g.amount) && has(g.year) && Number(g.amount) > 0; });
    if (!gs.length) return need(T, "a goal such as a home or college");
    var y0 = new Date().getFullYear(), tot = 0;
    var rows = gs.map(function (g) {
      var n = Math.max(1, Number(g.year) - y0), r = n <= 3 ? .025 : n <= 7 ? .04 : .06, m = Number(g.amount) * (r / 12) / (Math.pow(1 + r / 12, n * 12) - 1); tot += m;
      return { name: g.name || "Goal", amt: Number(g.amount), n: n, r: r, m: m };
    });
    var save = has(P.save) ? Number(P.save) / 12 : null;
    var st = save == null ? "info" : tot <= save * .5 ? "good" : tot <= save ? "watch" : "act";
    var head = "Funding " + rows.length + " goal" + (rows.length > 1 ? "s" : "") + " would take about " + money(tot) + " a month in total" + (save != null ? ", against " + money(save) + " a month you save now." : ".");
    var b = rows.map(function (r) { return r.name + ": " + money(r.amt) + " in " + r.n + " year" + (r.n > 1 ? "s" : "") + " needs about " + money(r.m) + " a month, assuming " + pct(r.r * 100, 1) + " growth. " + (r.n <= 5 ? "Keep money you need within 5 years in cash or short-term bonds." : "A longer runway can hold some stocks."); });
    if (gs.some(function (g) { return /college|school|tuition|529/i.test(g.name || ""); })) b.push("For education, a 529 plan grows tax-free when used for qualified costs, and many states give a deduction.");
    return { title: T, status: st, headline: head, stats: rows.slice(0, 3).map(function (r) { return [r.name, money(r.m) + "/mo", money(r.amt) + " by " + (y0 + r.n)]; }), bullets: b,
      how: ["Assumes steady monthly saving and growth that depends on how far away the goal is (2.5% within 3 years, 4% within 7, 6% beyond). Not a forecast."] };
  });

  var LIST = [
    ["ben", "Beneficiaries are named and current on every IRA, 401(k), life policy and HSA", "These pass outside your will, so an old name (an ex, a late parent) can override everything else. Check after every marriage, birth, divorce or death."],
    ["will", "A will exists and was reviewed in the last 5 years", "Without one your state decides who inherits. Parents of young children also name guardians here."],
    ["poa", "Durable power of attorney for finances", "Lets someone you trust pay bills and manage accounts if you can't."],
    ["hc", "Health care proxy and living will", "States who decides on medical care, and what you'd want, if you can't speak."],
    ["life", "Life insurance matches what dependents would need", "Only needed if someone relies on your income. A rough guide is 10 to 12 times income, usually through low-cost term."],
    ["dis", "Disability income coverage", "Your ability to earn is usually your largest asset. Aim for about 60% of income replaced, through work or on your own."],
    ["umb", "Umbrella liability coverage if you have significant assets", "Cheap extra liability coverage above your home and auto limits."],
    ["ltc", "A plan for long-term care", "Insurance, a hybrid policy or earmarked savings. Costs are large and Medicare covers little."],
    ["trust", "Trusts or titling reviewed if your estate is large or complex", "Most households don't need a trust, but accounts titled wrongly can still go to probate."],
    ["docs", "Key accounts and passwords where a trusted person can find them", "Heirs can't act on what they can't find."]
  ];
  CHECKS.push(function insurance(c) {
    var T = "Insurance and estate basics";
    var done = LIST.filter(function (it) { return P.check[it[0]]; }).length, n = LIST.length;
    var last = P.checkedAt ? new Date(P.checkedAt) : null, stale = last && (Date.now() - last.getTime()) > 365 * 864e5;
    var st = done === n && !stale ? "good" : done >= 7 ? "watch" : done ? "watch" : "act";
    var head = done + " of " + n + " items checked" + (done < n ? ". Beneficiary forms are the most common thing to find out of date." : ". Nicely done.") + (stale ? " Your last review was more than a year ago." : "");
    var b = [];
    if (P.dependents && has(P.income)) b.push("With dependents, a rough life-insurance target is " + money(Number(P.income) * 10) + " to " + money(Number(P.income) * 12) + " (10 to 12 times income), less any savings and existing coverage.");
    if (has(P.income)) b.push("Disability coverage aiming at 60% of income is about " + money(Number(P.income) * .6 / 12) + " a month.");
    return { title: T, status: st, headline: head, stats: [["Checked", done + " of " + n], ["Last review", last ? last.toLocaleDateString(undefined, { month: "short", year: "numeric" }) : "Not yet"]], bullets: b, checklist: true,
      how: ["A conversation starter for your own records, not legal or insurance advice. An estate attorney and an insurance agent paid by fee rather than commission can fill the gaps."] };
  });

  /* ---------- UI ---------- */
  var css = el("style");
  css.textContent = [
    ".adv-back{--bg:#F3F0E8;--sf:#FFFDF8;--ln:#E1DBCB;--ink:#14201F;--mu:#5A6762;--ac:#0B6B5C;--acs:#DCEFE9;--am:#A94A06;--ams:#F8E6D3;--in:#3A47A3;--ins:#E3E6F6;--bad:#A3262F;--bads:#F6DDDF;position:fixed;inset:0;z-index:2147483100;background:rgba(10,16,15,.55);display:flex;justify-content:center;align-items:flex-start;overflow:auto;padding:56px 12px 24px;font:15px/1.55 'Inter',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif}",
    "html[data-theme=dark] .adv-back{--bg:#0D1513;--sf:#15201D;--ln:#26352F;--ink:#EDF3EF;--mu:#9BABA4;--ac:#4FD1B5;--acs:#173A33;--am:#F0A361;--ams:#3A2A18;--in:#9FA8F0;--ins:#242A52;--bad:#F08A92;--bads:#40191D}",
    ".adv{background:var(--bg);color:var(--ink);width:100%;max-width:860px;border-radius:18px;box-shadow:0 24px 70px rgba(0,0,0,.4);padding:22px 24px 28px}",
    ".adv *{box-sizing:border-box}.adv h2{font:600 26px/1.2 'Source Serif 4',Georgia,serif;margin:0}.adv h3{font:600 18px/1.3 'Source Serif 4',Georgia,serif;margin:0}",
    ".adv-top{display:flex;justify-content:space-between;gap:12px;align-items:flex-start}.adv-sub{color:var(--mu);margin:4px 0 0;font-size:14px}",
    ".adv-x{appearance:none;border:1px solid var(--ln);background:var(--sf);color:var(--ink);border-radius:999px;width:36px;height:36px;font-size:20px;line-height:1;cursor:pointer;flex:none}",
    ".adv-tabs{display:flex;gap:6px;margin:16px 0 14px;border-bottom:1px solid var(--ln)}.adv-tabs button{appearance:none;background:none;border:0;border-bottom:2px solid transparent;color:var(--mu);font:600 14px 'Inter',system-ui,sans-serif;padding:8px 12px;cursor:pointer;margin-bottom:-1px}.adv-tabs button[aria-selected=true]{color:var(--ink);border-bottom-color:var(--ac)}",
    ".adv button:focus-visible,.adv input:focus-visible,.adv select:focus-visible,.adv summary:focus-visible{outline:3px solid var(--in);outline-offset:2px}",
    ".adv-meter{display:flex;align-items:center;gap:10px;background:var(--sf);border:1px solid var(--ln);border-radius:12px;padding:10px 14px;font-size:14px;color:var(--mu);margin-bottom:14px}.adv-meter b{color:var(--ink)}",
    ".adv-bar{flex:1;height:6px;border-radius:99px;background:var(--ln);overflow:hidden}.adv-bar i{display:block;height:100%;background:var(--ac)}",
    ".adv-card{background:var(--sf);border:1px solid var(--ln);border-radius:14px;padding:16px 18px;margin:0 0 12px}",
    ".adv-h{display:flex;justify-content:space-between;gap:10px;align-items:center;margin-bottom:6px}",
    ".adv-chip{font:600 12px 'Inter',system-ui,sans-serif;border-radius:999px;padding:3px 10px;white-space:nowrap}",
    ".adv-s-good .adv-chip{background:var(--acs);color:var(--ac)}.adv-s-watch .adv-chip{background:var(--ams);color:var(--am)}.adv-s-act .adv-chip{background:var(--bads);color:var(--bad)}.adv-s-info .adv-chip{background:var(--ins);color:var(--in)}.adv-s-need .adv-chip{background:var(--bg);color:var(--mu);border:1px solid var(--ln)}",
    ".adv-card p.adv-head{margin:2px 0 10px}.adv-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin:8px 0}",
    ".adv-stat{background:var(--bg);border-radius:10px;padding:8px 12px}.adv-stat span{display:block;font-size:12px;color:var(--mu)}.adv-stat b{display:block;font:600 19px 'Source Serif 4',Georgia,serif}.adv-stat em{display:block;font-style:normal;font-size:12px;color:var(--mu)}",
    ".adv ul{margin:8px 0 4px 18px;padding:0}.adv li{margin:4px 0}",
    ".adv details{margin-top:8px;color:var(--mu);font-size:13px}.adv summary{cursor:pointer;font-weight:600}.adv details p{margin:6px 0 0}",
    ".adv-link{appearance:none;border:1px solid var(--ac);background:transparent;color:var(--ac);border-radius:8px;padding:6px 12px;font:600 13px 'Inter',system-ui,sans-serif;cursor:pointer;margin-top:4px}",
    ".adv-fs{border:1px solid var(--ln);background:var(--sf);border-radius:14px;padding:14px 18px 18px;margin:0 0 12px}.adv-fs legend{font:600 17px 'Source Serif 4',Georgia,serif;padding:0 6px}",
    ".adv-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px}",
    ".adv label{display:block;font-size:13px;color:var(--mu)}.adv input[type=number],.adv input[type=text],.adv select{display:block;width:100%;margin-top:4px;padding:9px 10px;border:1px solid var(--ln);border-radius:8px;background:var(--bg);color:var(--ink);font:15px 'Inter',system-ui,sans-serif}",
    ".adv .adv-hint{font-size:12px;color:var(--mu);margin:4px 0 0}.adv .adv-chk{display:flex;gap:10px;align-items:flex-start;margin:10px 0;color:var(--ink);font-size:14px}.adv .adv-chk input{margin-top:4px;width:18px;height:18px;flex:none}.adv .adv-chk small{display:block;color:var(--mu);font-size:12.5px}",
    ".adv-goal{display:grid;grid-template-columns:2fr 1fr 1fr auto;gap:8px;align-items:end;margin-bottom:8px}",
    ".adv-foot{color:var(--mu);font-size:12.5px;margin-top:16px}",
    ".adv-hide .adv-stat b{filter:blur(6px)}",
    "@media (max-width:640px){.adv{padding:16px 14px}.adv-goal{grid-template-columns:1fr 1fr}.adv-back{padding-top:48px}}",
    "@media print{.adv-back{display:none}}"
  ].join("");
  document.head.appendChild(css);

  var root = null, bodyEl = null, tab = "checkup", opener = null;

  function open(which) {
    if (root) return;
    opener = document.activeElement; tab = which || "checkup";
    root = el("div", { class: "adv-back" });
    var dlg = el("div", { class: "adv", role: "dialog", "aria-modal": "true", "aria-labelledby": "adv-title" });
    var x = el("button", { type: "button", class: "adv-x", "aria-label": "Close plan check-up", text: "×" }); x.addEventListener("click", close);
    dlg.appendChild(el("div", { class: "adv-top" }, [el("div", null, [el("h2", { id: "adv-title", text: "Plan check-up" }), el("p", { class: "adv-sub", text: "A few things an adviser would look at, using your holdings and a short profile. Stays on this device." })]), x]));
    var tabs = el("div", { class: "adv-tabs", role: "tablist" });
    [["checkup", "Check-up"], ["profile", "Your profile"]].forEach(function (t) {
      var b = el("button", { type: "button", role: "tab", "data-t": t[0], text: t[1] }); b.addEventListener("click", function () { tab = t[0]; render(); }); tabs.appendChild(b);
    });
    dlg.appendChild(tabs);
    bodyEl = el("div"); dlg.appendChild(bodyEl);
    dlg.appendChild(el("p", { class: "adv-foot", text: "Educational estimates using simple assumptions and " + TAX_YEAR + " U.S. federal rules. Not tax, legal, insurance or investment advice. Rules change, so confirm with a qualified professional before acting." }));
    root.appendChild(dlg);
    root.addEventListener("mousedown", function (e) { if (e.target === root) close(); });
    root.addEventListener("keydown", function (e) { if (e.key === "Escape") close(); });
    document.body.appendChild(root); render(); x.focus();
  }
  function close() { if (!root) return; flush(); root.remove(); root = null; if (opener && opener.focus) try { opener.focus(); } catch (e) {} }
  function flush() { clearTimeout(saveT); try { localStorage.setItem(PK, JSON.stringify(P)); } catch (e) {} }

  var PROFILE_FIELDS = ["age", "retireAge", "spend", "other", "ssFra", "bracket", "state", "risk", "horizon", "save", "income", "cashOut"];
  function readiness() { var n = PROFILE_FIELDS.filter(function (k) { return has(P[k]) || (k === "state" && P.state) || (k === "risk" && P.risk); }).length; return n; }

  function render() {
    if (!root) return;
    [].forEach.call(root.querySelectorAll(".adv-tabs button"), function (b) { b.setAttribute("aria-selected", b.getAttribute("data-t") === tab ? "true" : "false"); });
    var scroll = root.scrollTop;
    bodyEl.textContent = "";
    if (tab === "profile") renderProfile(); else renderCheckup();
    root.scrollTop = scroll;
  }

  function renderCheckup() {
    var c = ctx(), n = readiness(), tot = PROFILE_FIELDS.length;
    root.firstChild.className = "adv" + (hideOn ? " adv-hide" : "");
    var m = el("div", { class: "adv-meter" }, [el("span", null, [el("b", { text: n + " of " + tot }), " profile answers given"]), el("span", { class: "adv-bar" }, [el("i", { style: "width:" + Math.round(n / tot * 100) + "%" })]), ]);
    var go = el("button", { type: "button", class: "adv-link", text: n < tot ? "Add more" : "Edit" }); go.addEventListener("click", function () { tab = "profile"; render(); }); m.appendChild(go);
    bodyEl.appendChild(m);
    if (!c.hs.length) bodyEl.appendChild(el("div", { class: "adv-card" }, [el("p", { class: "adv-head", text: "No holdings are loaded yet. Import your positions (or open the sample data) and the portfolio checks will fill in. Checks that depend only on your profile work now." })]));
    var order = { act: 0, watch: 1, good: 2, info: 3, need: 4 };
    var items = CHECKS.map(function (f) { try { return f(c); } catch (e) { return { title: "Check unavailable", status: "need", headline: "This check couldn't run on your data." }; } });
    items.forEach(function (o) { bodyEl.appendChild(card(o)); });
  }
  var CHIP = { good: "✓ On track", watch: "◔ Worth a look", act: "! Needs attention", info: "i For your info", need: "○ Needs your info" };
  function card(o) {
    var c = el("section", { class: "adv-card adv-s-" + o.status, "aria-label": o.title });
    c.appendChild(el("div", { class: "adv-h" }, [el("h3", { text: o.title }), el("span", { class: "adv-chip", text: CHIP[o.status] })]));
    c.appendChild(el("p", { class: "adv-head", text: mask(o.headline) }));
    if (o.stats && o.stats.length) c.appendChild(el("div", { class: "adv-stats" }, o.stats.map(function (s) { return el("div", { class: "adv-stat" }, [el("span", { text: s[0] }), el("b", { text: s[1] }), s[2] ? el("em", { text: mask(s[2]) }) : null]); })));
    if (o.checklist) {
      LIST.forEach(function (it) {
        var cb = el("input", { type: "checkbox", id: "adv-ck-" + it[0] }); cb.checked = !!P.check[it[0]];
        cb.addEventListener("change", function () { P.check[it[0]] = cb.checked; P.checkedAt = new Date().toISOString(); save(); var s = root.scrollTop; var fe = document.activeElement && document.activeElement.id; render(); if (fe) { var n = document.getElementById(fe); if (n) n.focus(); } root.scrollTop = s; });
        c.appendChild(el("label", { class: "adv-chk", for: "adv-ck-" + it[0] }, [cb, el("span", null, [it[1], el("small", { text: it[2] })])]));
      });
    }
    if (o.bullets && o.bullets.length) c.appendChild(el("ul", null, o.bullets.map(function (b) { return el("li", { text: mask(b) }); })));
    if (o.tab === "profile") { var b = el("button", { type: "button", class: "adv-link", text: "Open your profile" }); b.addEventListener("click", function () { tab = "profile"; render(); }); c.appendChild(b); }
    if (o.how && o.how.length) c.appendChild(el("details", null, [el("summary", { text: "How this is figured" })].concat(o.how.map(function (h) { return el("p", { text: h }); }))));
    return c;
  }

  function field(label, key, opts) {
    opts = opts || {};
    var id = "adv-f-" + key, inp;
    if (opts.select) {
      inp = el("select", { id: id }); opts.select.forEach(function (o) { inp.appendChild(el("option", { value: o[0], text: o[1] })); });
      inp.value = P[key] || opts.select[0][0];
    } else {
      inp = el("input", { id: id, type: "number", inputmode: "decimal", min: opts.min == null ? "0" : String(opts.min), step: opts.step || "any", placeholder: opts.ph || "" });
      if (has(P[key])) inp.value = P[key];
    }
    inp.addEventListener("input", function () { if (key.charAt(0) === "_") return; if (opts.select) P[key] = inp.value; else if (inp.value === "") delete P[key]; else P[key] = Number(inp.value); save(); });
    var kids = [label, inp]; if (opts.hint) kids.push(el("span", { class: "adv-hint", text: opts.hint }));
    return el("label", { for: id }, kids);
  }
  function group(title, fields, note) {
    var fs = el("fieldset", { class: "adv-fs" }, [el("legend", { text: title }), el("div", { class: "adv-grid" }, fields)]);
    if (note) fs.appendChild(el("p", { class: "adv-hint", text: note }));
    return fs;
  }
  function renderProfile() {
    root.firstChild.className = "adv";
    bodyEl.appendChild(el("p", { class: "adv-sub", text: "Everything is optional. The more you fill in, the fewer checks say \"needs your info\". Saved on this device and shared by Pro and Essentials." }));
    bodyEl.appendChild(group("About you", [
      field("Age", "age", { min: 0, ph: "e.g. 45" }), field("Target retirement age", "retireAge", { min: 0, ph: "e.g. 65" }),
      field("Filing status", "filing", { select: [["single", "Single"], ["joint", "Married filing jointly"]] }),
      (function () { var l = field("State", "state", { select: [["", "Choose…"]].concat(STATES.map(function (s) { return [s, s]; })) }); var s = l.querySelector("select"); s.addEventListener("change", function () { if (NO_TAX_STATES[s.value]) { P.stateRate = 0; var r = document.getElementById("adv-f-stateRate"); if (r) r.value = 0; save(); } }); return l; })(),
      field("State income tax rate (%)", "stateRate", { ph: "e.g. 4.5", hint: "9 states have none. 0 is filled in for them." }),
      field("Federal tax bracket (%)", "bracket", { ph: "e.g. 22", hint: "Your top rate on the next dollar. Used to value tax moves." })
    ]));
    var dep = el("label", { class: "adv-chk", for: "adv-f-dep" }, [(function () { var i = el("input", { type: "checkbox", id: "adv-f-dep" }); i.checked = !!P.dependents; i.addEventListener("change", function () { P.dependents = i.checked; save(); }); return i; })(), el("span", { text: "Someone depends on my income (partner, children, parents)" })]);
    bodyEl.lastChild.appendChild(dep);
    bodyEl.appendChild(group("Money", [
      field("Annual spending ($)", "spend", { ph: "in today's dollars", hint: "What you spend a year now, or expect to in retirement." }),
      field("Monthly essential spending ($)", "monthly", { hint: "Optional. For the emergency fund, instead of spending ÷ 12." }),
      field("Current yearly income ($)", "income"), field("Saved a year ($)", "save", { hint: "Total you add to savings and investments." }),
      field("Pension / other yearly income in retirement ($)", "other"), field("Cash outside this tool ($)", "cashOut", { hint: "Checking and savings accounts you don't track here." }),
      field("Social Security estimate at full retirement age ($/month)", "ssFra", { hint: "From your statement at ssa.gov." }), field("Planned claiming age", "claim", { min: 62, ph: "67", hint: "62 to 70." }),
      field("Inflation assumption (%)", "infl", { ph: "2.5" })
    ]));
    var mix = targetMix();
    bodyEl.appendChild(group("Your style", [
      field("Risk comfort", "risk", { select: [["", "Choose…"], ["conservative", "Conservative"], ["moderate", "Moderate"], ["aggressive", "Comfortable with swings"]] }),
      field("Time horizon (years)", "horizon", { hint: "Years until you'll start spending this money. Defaults to years to retirement." }),
      (function () { var l = field("Target stocks (%)", "_ms", { ph: String(mix.stock) }); var i = l.querySelector("input"); i.value = has(P.mix.stock) ? P.mix.stock : ""; i.oninput = function () { setMix("stock", i.value); }; i.removeAttribute("id"); return l; })(),
      (function () { var l = field("Target bonds (%)", "_mb", { ph: String(mix.bond) }); var i = l.querySelector("input"); i.value = has(P.mix.bond) ? P.mix.bond : ""; i.oninput = function () { setMix("bond", i.value); }; return l; })(),
      (function () { var l = field("Target cash (%)", "_mc", { ph: String(mix.cash) }); var i = l.querySelector("input"); i.value = has(P.mix.cash) ? P.mix.cash : ""; i.oninput = function () { setMix("cash", i.value); }; return l; })()
    ], "Leave the targets blank to use a standard mix for your risk comfort."));
    // accounts
    var r = readHoldings(), names = []; r.holdings.forEach(function (h) { if (names.indexOf(h.accountName) < 0) names.push(h.accountName); });
    var emp = el("label", { for: "adv-f-employer" }, ["Employer stock symbol", (function () { var i = el("input", { type: "text", id: "adv-f-employer", maxlength: "8", placeholder: "e.g. MSFT" }); i.value = P.employer || ""; i.addEventListener("input", function () { P.employer = i.value; save(); }); return i; })()]);
    var af = [emp];
    names.forEach(function (n, k) {
      var s = el("select", { id: "adv-a-" + k, "aria-label": "Account type for " + n }); Object.keys(ACCT_LABEL).forEach(function (t) { s.appendChild(el("option", { value: t, text: ACCT_LABEL[t] })); }); s.value = acctType(n);
      s.addEventListener("change", function () { P.acct[n] = s.value; save(); });
      af.push(el("label", { for: "adv-a-" + k }, [n, s]));
    });
    bodyEl.appendChild(group("Accounts", af, names.length ? "Account types are guessed from the account names. Change any that are wrong; this drives asset location, Roth conversion and the emergency fund." : "Load holdings to tag each account as taxable, pre-tax, Roth or HSA."));
    // goals
    var gf = el("fieldset", { class: "adv-fs" }, [el("legend", { text: "Big goals" })]);
    function drawGoals() {
      [].slice.call(gf.querySelectorAll(".adv-goal,.adv-addg")).forEach(function (n) { n.remove(); });
      P.goals.forEach(function (g, i) {
        var nm = el("input", { type: "text", placeholder: "e.g. Home down payment", "aria-label": "Goal name", maxlength: "40" }); nm.value = g.name || ""; nm.addEventListener("input", function () { g.name = nm.value; save(); });
        var am = el("input", { type: "number", min: "0", placeholder: "Amount $", "aria-label": "Goal amount" }); if (has(g.amount)) am.value = g.amount; am.addEventListener("input", function () { g.amount = am.value === "" ? null : Number(am.value); save(); });
        var yr = el("input", { type: "number", min: String(new Date().getFullYear()), placeholder: "Year", "aria-label": "Goal year" }); if (has(g.year)) yr.value = g.year; yr.addEventListener("input", function () { g.year = yr.value === "" ? null : Number(yr.value); save(); });
        var rm = el("button", { type: "button", class: "adv-link", text: "Remove", "aria-label": "Remove goal" }); rm.addEventListener("click", function () { P.goals.splice(i, 1); save(); drawGoals(); });
        gf.appendChild(el("div", { class: "adv-goal" }, [nm, am, yr, rm]));
      });
      if (P.goals.length < 5) { var ad = el("button", { type: "button", class: "adv-link adv-addg", text: "+ Add a goal" }); ad.addEventListener("click", function () { P.goals.push({ name: "", amount: null, year: new Date().getFullYear() + 5 }); save(); drawGoals(); }); gf.appendChild(ad); }
    }
    drawGoals(); bodyEl.appendChild(gf);
    var done = el("button", { type: "button", class: "adv-link", text: "See my check-up" }); done.addEventListener("click", function () { tab = "checkup"; render(); root.scrollTop = 0; });
    bodyEl.appendChild(done);
  }
  function setMix(k, v) { if (v === "") delete P.mix[k]; else P.mix[k] = Number(v); save(); }

  /* ---------- mount "Plan check-up" in the left navigation (both designs) ---------- */
  var ICON = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:0 0 auto;opacity:.9"><path d="M9 11l2 2 4-4"></path><rect x="4" y="4" width="16" height="16" rx="2"></rect></svg>';
  var LABEL = "Plan check-up";
  function textOf(n) { return (n.textContent || "").replace(/\d+$/, "").trim(); }
  function ensureNav() {
    // Pro: <nav class="pl-nav"> of <button class="pl-nav-item">
    var pro = document.querySelector("nav.pl-nav");
    if (pro && !pro.querySelector(".adv-nav")) {
      var b = el("button", { type: "button", class: "pl-nav-item adv-nav", "aria-label": LABEL + " (profile and advisor-style checks)" });
      var sp = el("span", { style: "display:inline-flex;align-items:center;gap:11px" }); sp.innerHTML = ICON; sp.appendChild(document.createTextNode(LABEL)); b.appendChild(sp);
      b.addEventListener("click", function () { open(); });
      var items = [].slice.call(pro.querySelectorAll("button.pl-nav-item")), ref = items.filter(function (x) { return textOf(x) === "Plan"; })[0];
      if (ref && ref.nextSibling) pro.insertBefore(b, ref.nextSibling); else pro.appendChild(b);
    }
    // Essentials: <nav class="nav"> of <a>
    var lite = document.querySelector("aside.rail nav.nav");
    if (lite && !lite.querySelector(".adv-nav")) {
      var a = el("a", { href: "#plan-check-up", class: "adv-nav", role: "button" }); a.innerHTML = ICON.replace('width="16" height="16"', ""); a.appendChild(document.createTextNode(LABEL));
      a.addEventListener("click", function (e) { e.preventDefault(); open(); });
      var links = [].slice.call(lite.querySelectorAll("a")), r2 = links.filter(function (x) { return textOf(x) === "Plan"; })[0];
      if (r2 && r2.nextSibling) lite.insertBefore(a, r2.nextSibling); else lite.appendChild(a);
    }
    // Pro phones: bottom bar
    var bot = document.querySelector("nav.pl-bottomnav");
    if (bot && !bot.querySelector(".adv-nav")) {
      var m = bot.querySelector("button");
      if (m) { var c = m.cloneNode(false); c.className = (m.className || "") + " adv-nav"; c.removeAttribute("aria-current"); c.style.cssText = m.style.cssText; c.style.borderTopColor = "transparent"; c.style.color = "rgb(91,100,121)"; c.style.fontWeight = "400"; c.textContent = "Check-up"; c.setAttribute("aria-label", LABEL); c.addEventListener("click", function () { open(); }); bot.appendChild(c); }
    }
  }
  FL.openPlan = open;
  ensureNav();
  var navT = null;
  new MutationObserver(function () { if (navT) return; navT = setTimeout(function () { navT = null; ensureNav(); }, 150); }).observe(document.documentElement, { childList: true, subtree: true });
})();
