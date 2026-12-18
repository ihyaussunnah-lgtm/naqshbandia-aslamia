/* Jamia Masjid Naqshbandia Aslamia: connects the static site to the data layer, the Kimya Builder
   and the staff area. Loads after app.js on every page.
   - Jama'ah time changes and the notice banner come from site/settings
   - Builder sections and new pages come from site/pages (drafts from admin/kbdrafts in preview)
   - Donations and enquiries from the forms are saved through JMNA_DB
   - /staff.html opens the staff dashboard */
(function () {
  "use strict";
  const CFG = window.JMNA_CONFIG || {}, LIVE = !!(CFG.firebase && CFG.firebase.apiKey), FB = "10.12.2";
  const SITE_NAME = "Jamia Masjid Naqshbandia Aslamia";
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const slugNow = () => decodeURIComponent(location.pathname.replace(/^\/+|\/+$/g, "").replace(/\.html$/, "").replace(/\/index$/, "")) || "home";
  const PREVIEW = /[?&]kbpreview=1/.test(location.search);
  const KBS = { pages: {}, drafts: null, settings: {} };
  const app = () => document.getElementById("app");
  const loaded = {};
  function loadScript(src) { return loaded[src] || (loaded[src] = new Promise((res, rej) => { const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s) })) }
  function loadCss(href) { if (document.querySelector('link[href="' + href + '"]')) return; const l = document.createElement("link"); l.rel = "stylesheet"; l.href = href; document.head.appendChild(l) }
  const needBuilder = () => { loadCss("/kimya-builder/kimya-builder.css?v=1"); return window.KimyaBuilder ? Promise.resolve() : loadScript("/kimya-builder/kimya-builder.js?v=1") };

  /* ---------- built in pages known to the builder ---------- */
  const SKIP = ["admin", "khatam-reader"];
  const BUILTIN = () => Object.keys(typeof pages === "object" ? pages : {}).filter(k => !SKIP.includes(k));
  const pathOf = k => k === "home" ? "/" : "/" + k + ".html";
  const titleOf = k => k === "home" ? "Home" : (pages[k] || [k])[0];
  const defSeo = k => { const p = pages[k] || []; return { t: (k === "donate" ? "Donate to the Masjid, Extension, Langar, Zakat & Sadaqah" : p[0]) + " | " + SITE_NAME + " Bradford", d: [p[1], p[2]].filter(Boolean).join(" ") } };
  const custom = () => Object.values((PREVIEW && KBS.drafts ? Object.assign({}, KBS.pages, KBS.drafts) : KBS.pages) || {}).filter(p => p && !p.builtin && p.slug && (p.live !== false || PREVIEW));
  const customBySlug = s => custom().find(p => p.slug === s) || null;
  const pageFor = id => (PREVIEW && KBS.drafts && KBS.drafts[id]) || (KBS.pages || {})[id] || null;
  const hasSections = p => p && (p.sections || []).some(s => s.type !== "locked" || s.off);

  /* ---------- Jama'ah changes ---------- */
  let ORIG = null;
  function applyJamaah() {
    if (typeof prayerData !== "object" || typeof timetableMonths === "undefined") return;
    const list = ((KBS.settings || {}).jamaah || []).filter(x => x && x.from).sort((a, b) => a.from.localeCompare(b.from));
    if (!ORIG) ORIG = JSON.parse(JSON.stringify(prayerData));
    const y = new Date().getFullYear();
    timetableMonths.forEach((mName, mi) => {
      const rows = prayerData[mName.toLowerCase()] || [], orig = ORIG[mName.toLowerCase()] || [];
      rows.forEach((row, i) => {
        const o = orig[i] || {}; ["fajrJ", "zuhrJ", "asrJ", "ishaJ"].forEach(k => { if (k in o) row[k] = o[k]; else delete row[k] });
        const date = y + "-" + String(mi + 1).padStart(2, "0") + "-" + String(row.day || i + 1).padStart(2, "0");
        list.forEach(ch => { if (ch.from <= date) ["fajrJ", "zuhrJ", "asrJ", "ishaJ"].forEach(k => { if (ch[k]) row[k] = ch[k] }) });
      });
    });
  }
  function jumuahNow() { const today = new Date().toISOString().slice(0, 10); let t = ""; ((KBS.settings || {}).jamaah || []).filter(x => x.jumuah && x.from <= today).sort((a, b) => a.from.localeCompare(b.from)).forEach(x => t = x.jumuah); return t }
  function paintJumuah() {
    const t = jumuahNow(); if (!t || !app()) return; const [h, m] = t.split(".").map(Number); const label = (h % 12 || 12) + ":" + String(m).padStart(2, "0") + (h >= 12 || h < 7 ? " PM" : " AM");
    const w = document.createTreeWalker(app(), NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) if (n.nodeValue.includes("1:30 PM") && /Jumu/.test(n.parentNode.textContent)) n.nodeValue = n.nodeValue.replace("1:30 PM", label);
  }

  /* ---------- notice banner ---------- */
  function paintBanner() {
    let b = document.getElementById("jm-notice"); const bn = (KBS.settings || {}).banner || {};
    const on = bn.on && bn.text && (!bn.until || bn.until >= new Date().toISOString().slice(0, 10));
    if (!on) { if (b) b.remove(); return }
    if (!b) { b = document.createElement("div"); b.id = "jm-notice"; b.setAttribute("role", "status"); document.body.insertBefore(b, document.body.firstChild) }
    const col = bn.style === "gold" ? ["#ffdc68", "#163d34"] : bn.style === "red" ? ["#6e1d1d", "#fff"] : ["#064b41", "#fff"];
    b.style.cssText = `background:${col[0]};color:${col[1]};font:600 14.5px/1.45 'DM Sans',sans-serif;text-align:center;padding:10px 16px`;
    const link = bn.link && /^\/[\w\-./]*$/.test(bn.link) ? ` <a href="${esc(bn.link)}" style="color:inherit;text-decoration:underline;white-space:nowrap">Find out more</a>` : "";
    b.innerHTML = esc(bn.text) + link;
  }

  /* ---------- SEO from the builder ---------- */
  function meta(name, v, prop) { const sel = prop ? `meta[property="${name}"]` : `meta[name="${name}"]`; let m = document.head.querySelector(sel); if (!m) { m = document.createElement("meta"); m.setAttribute(prop ? "property" : "name", name); document.head.appendChild(m) } m.setAttribute("content", v) }
  function applySeo(page, fallbackTitle) {
    const seo = (page && page.seo) || {};
    const t = seo.t || fallbackTitle; if (t) { document.title = t; meta("og:title", t, 1) }
    if (seo.d) { meta("description", seo.d); meta("og:description", seo.d, 1) }
    if (seo.hide) meta("robots", "noindex,follow");
  }

  /* ---------- builder rendering ---------- */
  const KB_WIDGETS = {
    prayer: { label: "Today's prayer times", def: () => ({}), fields: [], render: () => typeof homePrayerCard === "function" ? `<div class="home-salah-section" style="padding:0"><div class="salah-container">${homePrayerCard()}</div></div>` : "" },
    donate: { label: "Donate buttons", def: () => ({}), fields: [], render: () => `<div class="kb-btns">${(typeof mosqueFunds === "object" ? mosqueFunds : []).map(f => `<a class="pill" href="/donate.html?fund=${esc(f.slug)}">${esc(f.title)}</a>`).join("")}</div>` },
    zikr: { label: "Today's Zikr reminder", def: () => ({}), fields: [], render: () => typeof zikrAlert === "function" ? zikrAlert() || "" : "" }
  };
  function kbImg(ref) { const m = String(ref || "").match(/^m:([\w-]+)$/); return m && window.JMNA_DB ? JMNA_DB.media(m[1]) : "" }
  const SITE = { contact: { phone: (CFG.masjid || {}).phone || "", email: "", address: (CFG.masjid || {}).address || "", hours: "Open for all five daily prayers" } };
  function kbCtx() { return { img: kbImg, btn: { pri: "pill", sec: "pill kb-sec-btn" }, widgets: KB_WIDGETS, link: h => h, site: SITE } }

  const ORIG_RENDER = window.render;
  function after() {
    const s = slugNow(), el = app(); if (!el) return;
    if (BUILTIN().includes(s) || (s.startsWith("donate") && pages.donate)) {
      const id = BUILTIN().includes(s) ? s : "donate", p = pageFor(id);
      if (hasSections(p) && window.KimyaBuilder) { try { KimyaBuilder.renderInto(p, el, { main: [...el.children].filter(n => !n.hasAttribute("data-kbsec")) }, kbCtx()) } catch (e) { console.warn(e) } }
      else if (hasSections(p)) needBuilder().then(() => render()).catch(() => {});
      if (p && id === s) applySeo(p, "");
    }
    paintJumuah();
  }
  function renderCustom(p) {
    const el = app(); el.innerHTML = '<div id="kbv"></div>';
    const go = () => { try { KimyaBuilder.renderPage(p, el, kbCtx()) } catch (e) { console.warn(e) } applySeo(p, (p.title || "Page") + " | " + SITE_NAME); window.scrollTo(0, 0) };
    window.KimyaBuilder ? go() : needBuilder().then(go);
  }
  window.render = function () {
    if (document.querySelector(".kbx")) return;
    const s = slugNow();
    if (s === "staff") { const el = app(); if (el) el.innerHTML = '<section class="section wrap" style="min-height:50vh;padding:80px 20px;text-align:center"><h1>Staff area</h1><p>Loading…</p></section>'; document.title = "Staff area | " + SITE_NAME; return }
    if (!(typeof pages === "object" && pages[s]) && !s.startsWith("donate")) { const c = customBySlug(s); if (c) return renderCustom(c) }
    applyJamaah();
    ORIG_RENDER();
    after();
  };

  /* ---------- builder store and editor ---------- */
  function kbStore() {
    const DB = window.JMNA_DB, upd = async (p, fn) => { const d = (await DB.get(p)) || {}; fn(d); await DB.set(p, d) };
    return {
      async load() { const [a, b] = await Promise.all([DB.get("site/pages"), DB.get("admin/kbdrafts").catch(() => null)]); return { published: (a && a.pages) || {}, settings: (a && a.settings) || {}, drafts: (b && b.drafts) || {} } },
      saveDraft(page) { return upd("admin/kbdrafts", d => { d.drafts = d.drafts || {}; d.drafts[page.id] = Object.assign(page, { updatedAt: DB.nowISO() }) }) },
      async publish(page) { page.publishedAt = DB.nowISO(); await upd("site/pages", d => { d.pages = d.pages || {}; d.pages[page.id] = page; d.updatedAt = DB.nowISO() }); await upd("admin/kbdrafts", d => { d.drafts = d.drafts || {}; delete d.drafts[page.id]; d.history = d.history || {}; d.history[page.id] = [{ at: DB.nowISO(), by: (DB.user && DB.user.email) || "Staff", page }, ...(d.history[page.id] || [])].slice(0, 5) }); DB.log("Published the " + (page.title || page.id) + " page") },
      history(id) { return DB.get("admin/kbdrafts").then(d => ((d && d.history) || {})[id] || []) },
      async remove(id) { await upd("site/pages", d => { if (d.pages) delete d.pages[id] }); await upd("admin/kbdrafts", d => { if (d.drafts) delete d.drafts[id]; if (d.history) delete d.history[id] }); DB.log("Deleted the page " + id) },
      saveSettings(set) { return upd("site/pages", d => { d.settings = set }) },
      async upload(file) { const u = await DB.upload(file); return "m:" + u.id }
    };
  }
  function snapshot(id) {
    const here = location.pathname + location.search, el = app();
    try { history.replaceState(null, "", pathOf(id)); applyJamaah(); ORIG_RENDER(); return el.innerHTML } catch (e) { return "" } finally { history.replaceState(null, "", here) }
  }
  window.JMNA_openBuilder = async function (startId) {
    const DB = window.JMNA_DB; if (!DB || !DB.can("manager")) return;
    await needBuilder();
    const shots = {};
    KimyaBuilder.open({
      pageId: startId || "home", store: kbStore(),
      config: {
        name: "Kimya Builder", siteName: SITE_NAME, siteUrl: CFG.site || location.origin,
        builtins: BUILTIN().map(id => ({ id, title: titleOf(id), path: pathOf(id), locked: [{ key: "main", label: titleOf(id) + " page content" }], seo: defSeo(id) })),
        reserved: [...BUILTIN(), "staff", "builder", "admin", "assets", "js", "kimya-builder", "donate", "khatam-reader", "index", "sitemap", "robots", "404"],
        links: () => [...BUILTIN().map(id => ({ label: titleOf(id), href: pathOf(id) })), ...custom().map(p => ({ label: p.title, href: "/" + p.slug })), { label: "Call the Madrassah", href: "tel:+447973520502" }],
        widgets: KB_WIDGETS, buttons: { pri: "pill", sec: "pill kb-sec-btn" }, site: SITE, imageUrl: kbImg,
        previewUrl: p => (p.builtin ? pathOf(p.id) : "/" + p.slug) + "?kbpreview=1",
        canvasCss: ".kb-sec-btn{background:#fff!important;border:1.5px solid #064b41!important;color:#064b41!important}",
        lockedPreview: pid => shots[pid] || (shots[pid] = snapshot(pid)),
        onClose: () => { location.href = "/staff.html" }
      }
    });
  };
  window.JMNA_SEO = function () {
    const rows = BUILTIN().map(id => { const p = (KBS.pages || {})[id], d = defSeo(id), s = (p && p.seo) || {}; return { id, name: titleOf(id), path: pathOf(id), t: s.t || d.t, d: s.d || d.d, hide: !!s.hide } });
    return rows.concat(custom().map(p => ({ id: p.id, name: p.title, path: "/" + p.slug, t: (p.seo && p.seo.t) || p.title + " | " + SITE_NAME, d: (p.seo && p.seo.d) || "", hide: !!(p.seo && p.seo.hide) })));
  };

  /* ---------- public form writes ---------- */
  window.JMNA_give = async function (g) {
    const DB = window.JMNA_DB; if (!DB) return;
    const t = DB.touch(); g.source = t.last && (t.last.source || t.last.referrer) ? t.last : t.first; g.channel = t.channel; g.page = location.pathname + location.search;
    return DB.add("donations", g);
  };
  window.JMNA_enquiry = async function (e) {
    const DB = window.JMNA_DB; if (!DB) throw new Error("no db");
    const clean = {}; Object.entries(e).forEach(([k, v]) => clean[k] = String(v == null ? "" : v).slice(0, k === "notes" || k === "message" ? 1000 : 120));
    return DB.publicAdd("enquiries", clean);
  };

  /* ---------- start ---------- */
  async function start() {
    const isStaff = slugNow() === "staff";
    let demoOn = false; try { if (isStaff) localStorage.setItem("jmna_demo_on", "1"); demoOn = !!localStorage.getItem("jmna_demo_on") } catch (e) {}
    // Until Firebase is set up, ordinary visitors do not load the demo data layer at all.
    if (!LIVE && !demoOn && !PREVIEW) return;
    const list = [];
    if (LIVE && !window.firebase) ["app", "auth", "firestore"].forEach(x => list.push("https://www.gstatic.com/firebasejs/" + FB + "/firebase-" + x + "-compat.js"));
    list.push("/js/db.js?v=1");
    for (const s of list) await loadScript(s).catch(() => {});
    const DB = window.JMNA_DB; if (!DB) return;
    await DB.init();
    if (!DB.live && isStaff) { const b = document.createElement("div"); b.textContent = "Demo preview: sample data in this browser only"; b.style.cssText = "position:fixed;right:14px;bottom:14px;z-index:400;background:#064b41;color:#ffdc68;font:700 12.5px 'DM Sans',sans-serif;padding:8px 14px;border-radius:999px;pointer-events:none"; document.body.appendChild(b) }
    DB.watch("site/settings", d => { KBS.settings = d || {}; paintBanner(); if (!document.querySelector(".kbx,.st")) render() });
    DB.watch("site/pages", d => { KBS.pages = (d && d.pages) || {}; if (!document.querySelector(".kbx,.st")) render() });
    if (PREVIEW) DB.get("admin/kbdrafts").then(d => { KBS.drafts = (d && d.drafts) || {}; render() }).catch(() => {});
    if (isStaff) { await needBuilder(); await loadScript("/js/staff.js?v=1"); window.JMNA_STAFF.open() }
  }
  start();
})();
