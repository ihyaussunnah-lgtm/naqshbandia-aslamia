
/* Masjid data layer. One small API over two back ends:
   demo  : sample data kept in this browser (localStorage), so the whole system can be tried safely
   live  : Firebase Auth + Firestore (free Spark plan), same paths and shapes
   Paths: donations/{id} donors/{id} enquiries/{id} zakat/{id} activity/{id} staff/{email} media/{id}
          site/settings site/pages admin/kbdrafts */
(function () {
  "use strict";
  const CFG = window.JMNA_CONFIG || {};
  const LIVE = !!(CFG.firebase && CFG.firebase.apiKey && window.firebase);
  const nowISO = () => new Date().toISOString();
  const rid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const subs = new Set();
  const DB = { live: LIVE, user: null, role: null, ready: false, nowISO, rid };
  const emit = () => subs.forEach(f => { try { f(DB) } catch (e) { console.warn(e) } });
  DB.onChange = f => { subs.add(f); return () => subs.delete(f) };

  /* ---------------- source tracking (first and last touch) ---------------- */
  (function track() {
    try {
      const q = new URLSearchParams(location.search), t = {};
      ["utm_source", "utm_medium", "utm_campaign", "utm_content"].forEach(k => { if (q.get(k)) t[k.replace("utm_", "")] = q.get(k).slice(0, 60) });
      if (q.get("ref")) t.source = q.get("ref").slice(0, 60);
      let ref = ""; try { ref = document.referrer ? new URL(document.referrer).hostname.replace(/^www\./, "") : "" } catch (e) {}
      if (ref && ref === location.hostname.replace(/^www\./, "")) ref = "";
      const touch = Object.assign({ referrer: ref, landing: (location.pathname + location.hash).slice(0, 80), at: nowISO() }, t);
      if (!localStorage.getItem("jmna_first")) localStorage.setItem("jmna_first", JSON.stringify(touch));
      if (t.source || ref || !sessionStorage.getItem("jmna_last")) sessionStorage.setItem("jmna_last", JSON.stringify(touch));
    } catch (e) {}
  })();
  // Turns raw touch data into one readable channel name
  DB.channelOf = function (s) {
    s = s || {}; const src = String(s.source || "").toLowerCase(), ref = String(s.referrer || "").toLowerCase(), med = String(s.medium || "").toLowerCase();
    const m = x => src.includes(x) || ref.includes(x);
    if (m("instagram") || src === "ig") return "Instagram";
    if (m("facebook") || src === "fb" || ref.includes("fb.")) return "Facebook";
    if (m("whatsapp") || src === "wa") return "WhatsApp";
    if (m("tiktok")) return "TikTok";
    if (m("youtube")) return "YouTube";
    if (m("qr") || m("poster") || m("flyer")) return "Poster or QR code";
    if (m("masjid") || m("jumuah") || m("screen")) return "At the masjid";
    if (med === "email" || m("mail")) return "Email";
    if (m("google") || m("bing") || m("duckduckgo")) return "Search";
    if (ref) return "Other website";
    return "Direct";
  };
  DB.touch = () => { let f = {}, l = {}; try { f = JSON.parse(localStorage.getItem("jmna_first") || "{}"); l = JSON.parse(sessionStorage.getItem("jmna_last") || "{}") } catch (e) {} return { first: f, last: l, channel: DB.channelOf(l.source || l.referrer ? l : f) } };

  /* ---------------- demo back end ---------------- */
  const KEY = "jmna_demo_v1";
  let mem = null;
  function save() { try { localStorage.setItem(KEY, JSON.stringify(mem)) } catch (e) {} }
  // another tab (the website) added a gift: reload so the staff area sees it
  window.addEventListener("storage", e => { if (e.key === KEY) { mem = null; emit() } });
  function load() {
    if (mem) return mem;
    try { mem = JSON.parse(localStorage.getItem(KEY) || "null") } catch (e) { mem = null }
    if (!mem) { mem = seed(); save() }
    return mem;
  }
  const split = p => { const a = p.split("/"); return [a[0], a.slice(1).join("/")] };
  const demo = {
    async get(p) { const [c, id] = split(p); const d = (load()[c] || {})[id]; return d ? JSON.parse(JSON.stringify(d)) : null },
    async set(p, data, merge) { const [c, id] = split(p); const m = load(); m[c] = m[c] || {}; m[c][id] = merge ? Object.assign(m[c][id] || {}, data) : data; save(); emit() },
    async del(p) { const [c, id] = split(p); const m = load(); if (m[c]) delete m[c][id]; save(); emit() },
    async list(c) { return Object.entries(load()[c] || {}).map(([id, d]) => Object.assign({ id }, d)).sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || ""))) },
    watch(p, cb) { const run = () => this.get(p).then(cb); run(); return DB.onChange(run) }
  };

  /* ---------------- live back end (Firebase) ---------------- */
  let fs = null, auth = null;
  const live = {
    async get(p) { const s = await fs.doc(p).get(); return s.exists ? s.data() : null },
    async set(p, data, merge) { await fs.doc(p).set(data, { merge: !!merge }); emit() },
    async del(p) { await fs.doc(p).delete(); emit() },
    async list(c) { const s = await fs.collection(c).orderBy("createdAt", "desc").limit(5000).get(); return s.docs.map(d => Object.assign({ id: d.id }, d.data())) },
    watch(p, cb) { return fs.doc(p).onSnapshot(s => cb(s.exists ? s.data() : null), () => cb(null)) }
  };
  const B = () => (LIVE ? live : demo);
  DB.get = p => B().get(p);
  DB.set = (p, d, merge) => B().set(p, d, merge);
  DB.del = p => B().del(p);
  DB.list = c => B().list(c);
  DB.watch = (p, cb) => B().watch(p, cb);
  DB.add = async (c, d) => { const id = rid(); await DB.set(c + "/" + id, Object.assign({ createdAt: nowISO() }, d)); return id };
  DB.log = (what) => DB.add("activity", { what: String(what).slice(0, 200), by: DB.user ? DB.user.email : "website" }).catch(() => {});

  // Public form writes (volunteer, contact). Rules allow create only, with size limits.
  DB.publicAdd = (c, d) => DB.add(c, Object.assign({ status: "New" }, d));

  /* ---------------- auth and roles ---------------- */
  const ROLES = { owner: 3, manager: 2, staff: 1 };
  DB.can = r => !!DB.role && ROLES[DB.role] >= ROLES[r];
  async function resolveRole(email) {
    email = String(email || "").toLowerCase();
    if ((CFG.owners || []).map(x => x.toLowerCase()).includes(email)) return "owner";
    const s = await DB.get("staff/" + email).catch(() => null);
    return s && s.role && ROLES[s.role] ? s.role : null;
  }
  DB.signIn = async function () {
    if (!LIVE) return;
    const p = new firebase.auth.GoogleAuthProvider(); p.setCustomParameters({ prompt: "select_account" });
    await auth.signInWithPopup(p);
  };
  DB.signOut = async function () { if (LIVE) await auth.signOut(); else { DB.user = null; DB.role = null; sessionStorage.removeItem("jmna_demo_user"); emit() } };
  DB.demoLogin = function (role) { DB.user = { email: role + "@demo.masjid", name: role === "owner" ? "Demo owner" : role === "manager" ? "Demo manager" : "Demo staff" }; DB.role = role; sessionStorage.setItem("jmna_demo_user", role); emit() };
  DB.resetDemo = function () { mem = seed(); save(); emit() };

  DB.init = async function () {
    if (LIVE) {
      firebase.initializeApp(CFG.firebase); fs = firebase.firestore(); auth = firebase.auth(); auth.useDeviceLanguage();
      auth.onAuthStateChanged(async u => {
        DB.user = u ? { email: (u.email || "").toLowerCase(), name: u.displayName || u.email, verified: u.emailVerified } : null;
        DB.role = u && u.emailVerified ? await resolveRole(u.email) : null;
        DB.ready = true; emit();
      });
    } else {
      load(); const r = sessionStorage.getItem("jmna_demo_user"); if (r) DB.demoLogin(r); DB.ready = true; emit();
    }
  };

  /* ---------------- media for the builder (stored in Firestore, no paid storage) ---------------- */
  DB.upload = function (file) {
    return new Promise((res, rej) => {
      const fr = new FileReader(); fr.onerror = rej;
      fr.onload = () => { const im = new Image(); im.onerror = rej; im.onload = async () => {
        const max = 1600, sc = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement("canvas");
        c.width = Math.round(im.width * sc); c.height = Math.round(im.height * sc); c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
        let q = .82, data = c.toDataURL("image/webp", q); while (data.length > 850000 && q > .4) { q -= .1; data = c.toDataURL("image/webp", q) }
        if (data.length > 880000) return rej(new Error("too-big"));
        const id = rid(); await DB.set("media/" + id, { data, name: file.name.slice(0, 80), createdAt: nowISO() }); MEDIA[id] = data; res({ id }) }; im.src = fr.result };
      fr.readAsDataURL(file);
    });
  };
  const MEDIA = {}; DB.media = id => { if (MEDIA[id]) return MEDIA[id]; DB.get("media/" + id).then(d => { if (d) { MEDIA[id] = d.data; emit() } }); return "" };

  /* ---------------- demo seed: realistic but clearly sample data ---------------- */
  function seed() {
    let s = 20261218; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const pick = a => a[Math.floor(r() * a.length)], wpick = a => { let t = a.reduce((x, y) => x + y[1], 0) * r(); for (const [v, w] of a) { if ((t -= w) <= 0) return v } return a[0][0] };
    const first = ["Muhammad", "Abdul", "Imran", "Asif", "Zubair", "Tariq", "Bilal", "Usman", "Hamza", "Yasir", "Nadeem", "Shabir", "Fatima", "Ayesha", "Rukhsana", "Nasreen", "Samina", "Zainab", "Maryam", "Shazia", "Irfan", "Kashif", "Adeel", "Arif"];
    const last = ["Hussain", "Khan", "Ahmed", "Ali", "Iqbal", "Mahmood", "Akhtar", "Shah", "Bibi", "Rehman", "Aslam", "Javed", "Raza", "Qadri", "Butt", "Mirza", "Siddiqui"];
    const places = [["Bradford", "BD8"], ["Bradford", "BD8"], ["Bradford", "BD8"], ["Bradford", "BD9"], ["Bradford", "BD3"], ["Bradford", "BD7"], ["Bradford", "BD5"], ["Bradford", "BD1"], ["Shipley", "BD18"], ["Keighley", "BD21"], ["Leeds", "LS8"], ["Halifax", "HX1"], ["Huddersfield", "HD1"], ["Dewsbury", "WF13"], ["Birmingham", "B10"], ["Manchester", "M13"]];
    const funds = [["masjid", 34], ["extension", 22], ["langar", 14], ["zakat", 14], ["sadaqah", 12], ["other", 4]];
    const methods = [["Card (SumUp)", 46], ["Bank transfer", 30], ["Cash", 16]];
    const chans = [[{ source: "whatsapp", medium: "social" }, 30], [{ source: "facebook", medium: "social" }, 12], [{ source: "masjid-screen", medium: "qr" }, 14], [{ source: "poster-qr", medium: "qr" }, 8], [{ referrer: "google.com" }, 10], [{}, 22], [{ source: "youtube", medium: "video" }, 4]];
    const camps = ["ramadan-2026", "extension-appeal", "jumuah", "", "", "", "laylatul-qadr"];
    const db = { donations: {}, donors: {}, enquiries: {}, zakat: {}, activity: {}, staff: {}, media: {}, site: {}, admin: {} };
    const donors = [];
    for (let i = 0; i < 140; i++) {
      const f = pick(first), l = pick(last), pl = pick(places), id = "d" + i;
      donors.push({ id, first: f, last: l, email: r() < .7 ? (f + "." + l + i).toLowerCase() + "@example.com" : "", phone: "07" + Math.floor(100000000 + r() * 899999999), address: { line1: (1 + Math.floor(r() * 180)) + " " + pick(["Tile Street", "Lumb Lane", "Whetley Lane", "Carlisle Road", "Oak Lane", "Toller Lane", "Duckworth Lane", "Heaton Road"]), city: pl[0], postcode: pl[1] + " " + (1 + Math.floor(r() * 9)) + pick(["AB", "DE", "HQ", "NP", "TS", "XW"]), country: "United Kingdom" }, giftAid: r() < .45, giftAidDate: "", marketing: r() < .5, notes: "", createdAt: "" });
    }
    const today = new Date("2026-12-18T12:00:00Z"); let n = 0;
    const amtFor = (fund, m) => m === "Standing order" ? pick([10, 20, 25, 30, 50]) : pick(fund === "extension" ? [50, 100, 250, 500, 1000, 100] : fund === "zakat" ? [50, 100, 150, 250, 400] : fund === "langar" ? [10, 20, 25, 50] : [5, 10, 20, 30, 50, 100]);
    function addDon(d, fund, amount, method, when, chan, extra) {
      const id = "g" + (n++), src = Object.assign({}, chan, { campaign: pick(camps) }), age = (today - when) / 864e5, card = method === "Card (SumUp)";
      const status = card && age < 4 && r() < .6 ? "Pledged" : r() < .03 ? "Not completed" : "Received";
      db.donations[id] = Object.assign({
        amount, currency: "GBP", cause: fund, fund: fund === "zakat" ? "Zakat" : "Sadaqah", method, freq: method === "Standing order" ? "monthly" : "once",
        giftAid: !!d.giftAid, giftAidStatus: "", donorId: d.id, name: d.first + " " + d.last, email: d.email, phone: d.phone, address: d.address,
        comments: fund === "other" ? pick(["Towards the new carpets", "Eid gifts for the children", "Madrassah books"]) : r() < .15 ? pick(["For my late father", "Esaal e thawab for my mother", "Please make dua for my family", "Gyarhvi Sharif Langar"]) : "",
        source: card ? src : {}, channel: card ? DB.channelOf(src) : method === "Cash" ? "At the masjid" : "Direct", status, createdAt: when.toISOString()
      }, extra || {});
    }
    for (let k = 0; k < 560; k++) {
      const daysAgo = Math.floor(Math.pow(r(), 1.1) * 390), when = new Date(today - daysAgo * 864e5 - r() * 864e5);
      const mo = when.getUTCMonth(), yr = when.getUTCFullYear(), ramadan = yr === 2026 && (mo === 1 || mo === 2);
      if (!ramadan && r() < .3) continue;
      const fund = ramadan && r() < .3 ? "zakat" : wpick(funds), method = wpick(methods);
      addDon(pick(donors), fund, amtFor(fund, method) * (ramadan && r() < .3 ? 2 : 1), method, when, wpick(chans));
    }
    donors.filter(() => r() < .14).forEach(d => { const fund = wpick([["masjid", 5], ["extension", 3], ["langar", 1]]), amt = amtFor(fund, "Standing order"), start = 40 + Math.floor(r() * 320); for (let dd = start; dd >= 0; dd -= 30) addDon(d, fund, amt, "Standing order", new Date(today - dd * 864e5), {}, { subId: "so_" + d.id }) });
    Object.values(db.donations).forEach(g => { const d = donors.find(x => x.id === g.donorId); if (!d.createdAt || g.createdAt < d.createdAt) { d.createdAt = g.createdAt; if (d.giftAid) d.giftAidDate = g.createdAt.slice(0, 10) } });
    donors.filter(d => d.createdAt).forEach(d => db.donors[d.id] = d);
    Object.values(db.donations).forEach(g => { if (g.giftAid && g.status === "Received") g.giftAidStatus = g.createdAt < "2026-10-01" ? "Claimed" : "Unclaimed" });
    [["Food parcels for local families in need", 1800, 230], ["Help with rent for a family in hardship", 650, 120], ["Winter fuel support for elderly residents", 900, 45]].forEach(([w, a, dAgo], i) => db.zakat["z" + i] = { what: w, amount: a, createdAt: new Date(today - dAgo * 864e5).toISOString(), by: "Treasurer" });
    const kids = ["Aliyah", "Yusuf", "Hafsa", "Ibrahim", "Safa", "Musa", "Khadijah", "Zakariya", "Amna", "Idris"];
    for (let i = 0; i < 9; i++) { const p = pick(donors); db.enquiries["e" + i] = { kind: "madrassah", guardian: p.first + " " + p.last, phone: p.phone, email: p.email, child: pick(kids) + " " + p.last, age: 5 + Math.floor(r() * 8), level: pick(["Beginner / Qaida", "Reading Qur'an", "Not sure"]), notes: "", status: i < 3 ? "New" : pick(["Contacted", "Enrolled", "Waiting list"]), createdAt: new Date(today - i * 4.5 * 864e5).toISOString() } }
    for (let i = 0; i < 4; i++) { const p = pick(donors); db.enquiries["n" + i] = { kind: "nikah", name: p.first + " " + p.last, phone: p.phone, type: pick(["Nikah at the masjid", "Invite an officiant to another venue"]), date: new Date(today.getTime() + (20 + i * 17) * 864e5).toISOString().slice(0, 10), venue: pick(["", "Family home, BD9"]), message: "", status: i < 1 ? "New" : "Confirmed", createdAt: new Date(today - (i * 6 + 1) * 864e5).toISOString() } }
    db.staff["treasurer@example.com"] = { role: "manager", name: "Masjid treasurer", createdAt: "2026-01-04T10:00:00Z" };
    db.staff["madrassah@example.com"] = { role: "staff", name: "Madrassah teacher", createdAt: "2026-03-11T10:00:00Z" };
    db.activity.a0 = { what: "Demo data created", by: "system", createdAt: today.toISOString() };
    return db;
  }

  window.JMNA_DB = DB;
})();
