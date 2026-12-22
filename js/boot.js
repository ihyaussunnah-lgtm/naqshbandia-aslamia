/* Jamia Masjid Naqshbandia Aslamia: connects the static site to the data layer, the Kimya Builder
   and the staff area. Loads after app.js on every page.
   - Jama'ah time changes and the notice banner come from site/settings
   - Builder sections and new pages come from site/pages (drafts from admin/kbdrafts in preview)
   - Donations and enquiries from the forms are saved through JMNA_DB
   - /staff opens the staff dashboard */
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
  const pathOf = k => k === "home" ? "/" : "/" + k;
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
    donate: { label: "Donate buttons", def: () => ({}), fields: [], render: () => `<div class="kb-btns">${(typeof mosqueFunds === "object" ? mosqueFunds : []).map(f => `<a class="pill" href="/donate?fund=${esc(f.slug)}">${esc(f.title)}</a>`).join("")}</div>` },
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
        onClose: () => { location.href = "/staff" }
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

/* WhatsApp community: floating button on every page */
(function(){
  if (window.__jmnaWA || /\/staff/.test(location.pathname)) return; window.__jmnaWA = 1;
  var LINK = "https://chat.whatsapp.com/FsWQyOXMhME5qNL9TYmPcD";
  var ICON = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 3.5c7.2 0 12.5 4.9 12.5 11.2S23.2 25.9 16 25.9c-1.4 0-2.7-.2-4-.5L6 28.2l1.6-5.3C5 20.8 3.5 18 3.5 14.7 3.5 8.4 8.8 3.5 16 3.5z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="M10.5 19.6v-3.8c0-3 2.4-5.2 5.5-6.6 3.1 1.4 5.5 3.6 5.5 6.6v3.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M16 6.6v2.2M9 19.6h14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  var css = '.wa-fab{position:fixed;right:18px;bottom:22px;z-index:60;font-family:"DM Sans",sans-serif}' +
  '.wa-btn{display:flex;align-items:center;gap:10px;border:0;background:#064b41;color:#fff;border-radius:999px;padding:10px 18px 10px 10px;box-shadow:0 14px 34px -10px rgba(6,75,65,.6),0 0 0 4px rgba(255,220,104,.35);font:700 14px "DM Sans",sans-serif;cursor:pointer;transition:transform .18s}' +
  '.wa-btn:hover{transform:translateY(-2px)}.wa-btn .wa-ic{width:38px;height:38px;border-radius:50%;background:#ffdc68;color:#064b41;display:grid;place-items:center;flex:none}.wa-btn .wa-ic svg{width:23px;height:23px}' +
  '.wa-btn small{display:block;font-weight:500;font-size:11px;color:#bfe0d3;line-height:1.1}.wa-btn span.t{text-align:left;line-height:1.2}' +
  '.wa-dot{position:absolute;top:6px;left:40px;width:10px;height:10px;border-radius:50%;background:#b86345;box-shadow:0 0 0 2px #064b41;animation:waP 2s infinite}@keyframes waP{50%{transform:scale(1.35)}}' +
  '.wa-pop{position:absolute;right:0;bottom:calc(100% + 12px);width:300px;background:#faf8f2;border-radius:24px;box-shadow:0 26px 60px -18px rgba(0,40,33,.55);overflow:hidden;transform-origin:bottom right;transform:scale(.92);opacity:0;pointer-events:none;transition:.2s}' +
  '.wa-fab.open .wa-pop{transform:none;opacity:1;pointer-events:auto}' +
  '.wa-top{background:linear-gradient(150deg,#064b41,#0c6b5c);color:#fff;padding:18px 20px 16px;position:relative}.wa-top .k{font-size:10px;letter-spacing:2.5px;font-weight:700;color:#ffdc68;text-transform:uppercase}.wa-top b{display:block;font:500 22px "Playfair Display",serif;margin-top:4px}.wa-top p{margin:6px 0 0;font-size:12.5px;color:#d3e8df;line-height:1.5}' +
  '.wa-x{position:absolute;top:12px;right:12px;width:30px;height:30px;border-radius:50%;border:0;background:rgba(255,255,255,.14);color:#fff;font-size:18px;line-height:1;cursor:pointer}' +
  '.wa-body{padding:16px 20px 20px;text-align:center}.wa-qr{width:150px;height:150px;margin:0 auto 8px;padding:8px;background:#fff;border-radius:16px;box-shadow:0 0 0 1px #e8e3d3}.wa-qr img{width:100%;height:100%;display:block}' +
  '.wa-body .s{font-size:11.5px;color:#6c7f76;margin:0 0 12px}.wa-go{display:block;background:#ffdc68;color:#064b41;border-radius:999px;padding:12px;font-weight:700;font-size:14px}' +
  '@media(max-width:800px){.wa-fab{right:12px;bottom:84px}.wa-btn{padding:8px}.wa-btn span.t{display:none}.wa-btn .wa-ic{width:42px;height:42px}.wa-dot{left:38px;top:4px}.wa-qr{display:none}.wa-body .s{display:none}.wa-pop{width:min(300px,calc(100vw - 24px))}}';
  function mount(){
    var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
    var seen = false; try { seen = localStorage.getItem("jmna_wa_seen") === "1" } catch(e){}
    var d = document.createElement("div"); d.className = "wa-fab";
    d.innerHTML = '<div class="wa-pop" role="dialog" aria-label="Join our WhatsApp community"><div class="wa-top"><button class="wa-x" aria-label="Close">×</button><span class="k">Stay connected</span><b>Masjid WhatsApp</b><p>Announcements, prayer times and community news, straight to your phone.</p></div><div class="wa-body"><div class="wa-qr"><img src="/assets/whatsapp-qr.svg" alt="QR code to join the masjid WhatsApp community"></div><p class="s">Scan with your phone camera</p><a class="wa-go" href="' + LINK + '" target="_blank" rel="noopener">Join the community</a></div></div>' +
      '<button class="wa-btn" aria-expanded="false"><span class="wa-ic">' + ICON + '</span><span class="t">Join our WhatsApp<small>Masjid updates</small></span></button>' + (seen ? "" : '<span class="wa-dot"></span>');
    document.body.appendChild(d);
    var btn = d.querySelector(".wa-btn");
    function set(o){ d.classList.toggle("open", o); btn.setAttribute("aria-expanded", o); if (o) { var dot = d.querySelector(".wa-dot"); if (dot) dot.remove(); try { localStorage.setItem("jmna_wa_seen","1") } catch(e){} } }
    btn.onclick = function(){ set(!d.classList.contains("open")) };
    d.querySelector(".wa-x").onclick = function(){ set(false) };
    document.addEventListener("click", function(e){ if (!d.contains(e.target)) set(false) });
    document.addEventListener("keydown", function(e){ if (e.key === "Escape") set(false) });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
})();

/* Home hero slider */
(function(){
  function init(){
    var hx=document.getElementById('hx'); if(!hx||hx.__on) return; hx.__on=1;
    var rail=hx.querySelector('.hx-rail'), cards=[].slice.call(hx.querySelectorAll('.hx-card')), cur=hx.querySelector('.hx-prog .cur'), bar=hx.querySelector('.hx-prog .bar i'), i=0, n=cards.length, t;
    function go(k){ i=(k+n)%n; var x=cards[i].offsetLeft-cards[0].offsetLeft; rail.style.transform='translateX('+(-x)+'px)'; cards.forEach(function(c,j){c.classList.toggle('on',j===i)}); cur.textContent=('0'+(i+1)).slice(-2); bar.style.left=(i*100/n)+'%'; bar.style.width=(100/n)+'%'; }
    function auto(){ clearInterval(t); t=setInterval(function(){go(i+1)},6000) }
    hx.querySelector('.nx').onclick=function(){go(i+1);auto()};
    hx.querySelector('.pv').onclick=function(){go(i-1);auto()};
    var sx=null; rail.addEventListener('touchstart',function(e){sx=e.touches[0].clientX},{passive:true});
    rail.addEventListener('touchend',function(e){ if(sx===null)return; var d=e.changedTouches[0].clientX-sx; if(Math.abs(d)>40){go(i+(d<0?1:-1));auto()} sx=null });
    window.addEventListener('resize',function(){go(i)});
    go(0); auto();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',function(){setTimeout(init,50)}); else setTimeout(init,50);
})();

/* Floating phone menu */
(function(){
  if (window.__jmnaNav) return; window.__jmnaNav=1;
  var I={
    home:'<svg viewBox="0 0 24 24"><path d="M4 20.5V11a8 8 0 0 1 16 0v9.5"/><path d="M12 3V1.6M9.5 20.5v-4.2a2.5 2.5 0 0 1 5 0v4.2M2.5 20.5h19"/></svg>',
    prayer:'<svg viewBox="0 0 24 24"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.6 2"/><path d="M14.8 2.3a3.4 3.4 0 1 0 3.9 4.4 2.8 2.8 0 0 1-3.9-4.4z"/></svg>',
    events:'<svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="15.5" rx="4"/><path d="M8 3v4M16 3v4M3.5 10h17"/><path d="m12 12.6.9 1.9 2 .3-1.5 1.4.4 2-1.8-1-1.8 1 .4-2-1.5-1.4 2-.3z"/></svg>',
    services:'<svg viewBox="0 0 24 24"><path d="M12 20s-7-4.3-7-9.6A3.9 3.9 0 0 1 12 8a3.9 3.9 0 0 1 7 2.4c0 5.3-7 9.6-7 9.6z"/><path d="M9.3 12.6h5.4M12 9.9v5.4"/></svg>',
    more:'<svg viewBox="0 0 24 24"><rect x="3.5" y="3.5" width="7" height="7" rx="2.4"/><rect x="13.5" y="3.5" width="7" height="7" rx="2.4"/><rect x="3.5" y="13.5" width="7" height="7" rx="2.4"/><path d="M17 13.8v6.4M13.8 17h6.4"/></svg>'
  };
  var items=[['home','/','Home'],['prayer','/prayer-times','Prayer'],['events','/events','Events'],['services','/services','Services'],['more','/more','More']];
  var p=location.pathname.replace(/\.html$/,'').replace(/\/$/,'')||'/';
  var map={'/':'home','/home':'home','/index':'home','/prayer-times':'prayer','/timetable':'prayer','/jumuah':'prayer','/livestream':'prayer','/events':'events','/activities':'events','/news':'events','/gallery':'events','/services':'services','/nikah':'services','/funerals':'services','/madrassah':'services','/courses':'services','/community':'services','/islam-for-the-deaf':'services','/sports':'services','/khathams':'services','/adhkar':'services'};
  var act=map[p]||(/^\/donate/.test(p)?'':'more');
  var css='.mobile{display:none!important}'+
  '.fnav{display:none}@media(max-width:800px){'+
  '.fnav{display:flex;align-items:center;gap:4px;position:fixed;left:50%;bottom:calc(12px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:50;background:rgba(255,253,248,.92);backdrop-filter:blur(18px) saturate(1.4);-webkit-backdrop-filter:blur(18px) saturate(1.4);border:1px solid rgba(6,75,65,.08);border-radius:999px;padding:6px;box-shadow:0 18px 40px -16px rgba(4,44,38,.45),0 2px 6px rgba(4,44,38,.06);transition:transform .35s cubic-bezier(.2,.8,.2,1),opacity .3s;max-width:calc(100vw - 20px)}'+
  '.fnav.hide{transform:translate(-50%,130%);opacity:0}'+
  '.fnav a{display:flex;align-items:center;gap:7px;height:44px;min-width:44px;justify-content:center;border-radius:999px;color:#183b33;padding:0 10px;font:700 13px "DM Sans",sans-serif;white-space:nowrap;transition:background .25s,color .25s}'+
  '.fnav a svg{width:23px;height:23px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;flex:none}'+
  '.fnav a span{display:none}'+
  '.fnav a.on{background:#e3efe6;color:#064b41;padding:0 14px 0 11px;box-shadow:inset 0 0 0 1px rgba(6,75,65,.1)}'+
  '.fnav a.on span{display:inline}'+
  '.fnav a.on svg{color:#b86345}'+
  '.fnav i{width:1px;height:26px;background:#dcd9cc;margin:0 3px;flex:none}'+
  '.fnav a.give{background:#ffdc68;color:#064b41;padding:0 15px;box-shadow:inset 0 0 0 1px rgba(6,75,65,.08)}'+
  '.fnav a.give.on{background:#064b41;color:#ffdc68}'+
  '@media(max-width:370px){.fnav a{padding:0 7px;min-width:40px}.fnav a.on{padding:0 11px 0 9px}.fnav a.give{padding:0 11px}}'+
  '.wa-fab{bottom:calc(84px + env(safe-area-inset-bottom))!important}'+
  '}';
  function mount(){
    var st=document.createElement('style'); st.textContent=css; document.head.appendChild(st);
    var n=document.createElement('nav'); n.className='fnav'; n.setAttribute('aria-label','Main');
    n.innerHTML=items.map(function(it){return '<a href="'+it[1]+'" class="'+(act===it[0]?'on':'')+'"'+(act===it[0]?' aria-current="page"':'')+'>'+I[it[0]]+'<span>'+it[2]+'</span></a>'}).join('')+'<i></i><a class="give'+(/^\/donate/.test(p)?' on':'')+'" href="/donate">Donate</a>';
    document.body.appendChild(n);
    var last=window.scrollY;
    window.addEventListener('scroll',function(){var y=window.scrollY; if(y>last+8&&y>200)n.classList.add('hide'); else if(y<last-8)n.classList.remove('hide'); last=y},{passive:true});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount); else mount();
})();
