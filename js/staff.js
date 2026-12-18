
/* Masjid staff area. Donations, donors, where gifts come from, Gift Aid, Zakat, enquiries,
   prayer times, notices, website builder, SEO, team and activity. Reads and writes only through JMNA_DB. */
(function () {
  "use strict";
  const DB = window.JMNA_DB;
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const gbp = (n, dp) => "£" + Number(n || 0).toLocaleString("en-GB", { minimumFractionDigits: dp ? 2 : 0, maximumFractionDigits: dp ? 2 : 0 });
  const day = iso => iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "";
  const dt = iso => iso ? new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "";
  const CAUSE = { masjid: "Masjid Fund", extension: "Extension (next door)", langar: "Langar and food", zakat: "Zakat", sadaqah: "Sadaqah", other: "Other project" };
  const METHODS = ["Card (SumUp)", "Bank transfer", "Cash", "Standing order", "Collection box"];
  const C1 = "#0c6b5b", C2 = "#d9a521";
  const S = { tab: "overview", period: "12m", q: "", f: {}, data: null, sort: "date" };
  let root;
  const LOGO = "https://static.wixstatic.com/media/422d9c_36547b3f16914ffa978b08192faa5257~mv2.png";

  const css = `
.st{position:fixed;inset:0;z-index:200;background:#f6f4ee;display:grid;grid-template-columns:248px 1fr;font-family:DM Sans,system-ui,sans-serif;color:#0b2e27;font-size:15px}
.st *{box-sizing:border-box}
.st-side{background:#0b2e27;color:#cfe3d8;display:flex;flex-direction:column;padding:20px 14px;overflow:auto}
.st-brand{display:flex;gap:10px;align-items:center;padding:4px 8px 20px;color:#fff}
.st-brand svg{width:42px;height:42px}.st-brand b{font-family:'Playfair Display';font-size:19px;letter-spacing:-.03em;display:block;line-height:1}.st-brand small{font-size:11px;color:#ffdc68;font-weight:700}
.st-nav button{display:flex;width:100%;align-items:center;gap:11px;padding:10px 12px;border:0;background:none;color:inherit;border-radius:12px;font:inherit;font-weight:700;cursor:pointer;text-align:left}
.st-nav button:hover{background:rgba(255,255,255,.06)}.st-nav button.on{background:#fff;color:#0b2e27}
.st-nav svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;flex:none}
.st-nav .bdg{margin-left:auto;background:#ffdc68;color:#0b2e27;border-radius:999px;font-size:11px;padding:1px 8px}
.st-grp{font-size:10.5px;letter-spacing:.16em;text-transform:uppercase;color:#8fb3a5;font-weight:800;margin:16px 12px 6px}
.st-me{margin-top:auto;padding:14px 10px 0;border-top:1px solid rgba(255,255,255,.1);font-size:13px}
.st-me b{color:#fff;display:block}.st-me button{margin-top:8px}
.st-main{overflow:auto;display:flex;flex-direction:column}
.st-top{position:sticky;top:0;z-index:5;background:rgba(246,244,238,.92);backdrop-filter:blur(10px);display:flex;align-items:center;gap:12px;padding:16px 30px;border-bottom:1px solid #e3ddd0;flex-wrap:wrap}
.st-top h1{font-family:'Playfair Display';font-size:28px;letter-spacing:-.035em;margin-right:auto}
.st-body{padding:26px 30px 60px}
.sb{border:1.5px solid #d8d1c2;background:#fff;border-radius:999px;padding:9px 16px;font:inherit;font-weight:700;cursor:pointer;color:#0b2e27;display:inline-flex;gap:8px;align-items:center;white-space:nowrap}
.sb:hover{border-color:#064b41}.sb.p{background:#064b41;border-color:#064b41;color:#fff}.sb.g{background:#ffdc68;border-color:#ffdc68}.sb.s{padding:6px 12px;font-size:13px}.sb.d{color:#b3261e}
.si{border:1.5px solid #d8d1c2;background:#fff;border-radius:12px;padding:9px 12px;font:inherit;color:#0b2e27;min-width:0}
.si:focus,.sb:focus-visible{outline:2px solid #064b41;outline-offset:1px}
.demo{background:#fff6d6;border:1px solid #F2C46B;color:#5a3d06;border-radius:14px;padding:10px 16px;font-size:13.5px;margin-bottom:20px;display:flex;gap:12px;align-items:center;flex-wrap:wrap}
.kp{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:14px;margin-bottom:18px}
.kp div{background:#fff;border-radius:18px;padding:18px 20px;border:1px solid #e8e2d4}
.kp span{font-size:12.5px;font-weight:800;color:#5f6b66;letter-spacing:.04em;display:block}
.kp b{font-family:'Playfair Display';font-size:32px;letter-spacing:-.035em;display:block;margin-top:6px;line-height:1}
.kp small{font-size:12.5px;color:#5f6b66;display:block;margin-top:6px}
.g2{display:grid;grid-template-columns:1.6fr 1fr;gap:14px}.g3{display:grid;grid-template-columns:repeat(3,1fr);gap:14px}.g2e{display:grid;grid-template-columns:1fr 1fr;gap:14px}
@media(max-width:1200px){.g2,.g3,.g2e{grid-template-columns:1fr}}
.cd{background:#fff;border-radius:18px;padding:20px;border:1px solid #e8e2d4;margin-bottom:14px;min-width:0}
.cd h3{font-family:'Playfair Display';font-size:19px;letter-spacing:-.02em;margin:0 0 14px;display:flex;align-items:center;gap:10px}
.cd h3 .sb{margin-left:auto}
.lg{display:flex;gap:16px;font-size:13px;color:#41504a;margin-bottom:8px}.lg i{display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:6px;vertical-align:-1px}
.hb{display:grid;grid-template-columns:minmax(90px,150px) 1fr auto;gap:10px;align-items:center;font-size:13.5px;padding:5px 0}
.hb .tr{height:12px;background:#eef3ee;border-radius:0 4px 4px 0;overflow:hidden}.hb .tr i{display:block;height:100%;background:${C1};border-radius:0 4px 4px 0}
.hb b{font-variant-numeric:tabular-nums}.hb span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
table.tb{width:100%;border-collapse:collapse;font-size:14px}
.tb th{text-align:left;font-size:11.5px;letter-spacing:.08em;text-transform:uppercase;color:#5f6b66;padding:10px;border-bottom:1px solid #e8e2d4;white-space:nowrap;position:sticky;top:0;background:#fff}
.tb td{padding:11px 10px;border-bottom:1px solid #f1ece2;vertical-align:top}
.tb tr.ck{cursor:pointer}.tb tr.ck:hover td{background:#f8f6f0}
.tb .r{text-align:right;font-variant-numeric:tabular-nums}
.tw{overflow:auto;max-height:68vh;border-radius:12px}
.pill{display:inline-block;padding:2px 10px;border-radius:999px;font-size:12px;font-weight:800;background:#dceee2;color:#064b41;white-space:nowrap}
.pill.ok{background:#DDF3E4;color:#14532d}.pill.w{background:#FFF0CC;color:#6b4a00}.pill.x{background:#FBE0DE;color:#8a1c14}.pill.z{background:#0b2e27;color:#ffdc68}
.mut{color:#5f6b66;font-size:13px}
.fl{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;align-items:center}
.dr{position:fixed;top:0;right:0;bottom:0;width:min(560px,100vw);background:#fff;z-index:220;box-shadow:-30px 0 60px rgba(11,46,39,.25);overflow:auto;padding:26px;animation:drin .25s ease}
@keyframes drin{from{transform:translateX(30px);opacity:0}}
.dr h2{font-family:'Playfair Display';font-size:30px;letter-spacing:-.035em;margin:0 0 4px}
.dr .x{position:absolute;top:18px;right:18px}
.kv{display:grid;grid-template-columns:150px 1fr;gap:8px 14px;font-size:14px;margin:16px 0}
.kv dt{color:#5f6b66;font-weight:700}.kv dd{margin:0}
.kb3{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}
.kcol{background:#eef3ee;border-radius:16px;padding:12px;min-height:200px}
.kcol h4{margin:4px 6px 10px;font-size:14px;display:flex;justify-content:space-between}
.kitem{background:#fff;border-radius:12px;padding:12px;margin-bottom:10px;font-size:13.5px;border:1px solid #e8e2d4}
.kitem b{display:block}.kitem .pl{background:linear-gradient(145deg,#f7d58a,#d79a26);color:#4a2c04;border-radius:8px;padding:8px;margin:8px 0;font-weight:800;font-size:13px;text-align:center}
.tip{position:fixed;pointer-events:none;background:#0b2e27;color:#fff;border-radius:10px;padding:8px 12px;font-size:13px;z-index:300;display:none;box-shadow:0 10px 20px rgba(0,0,0,.2)}
.tip b{font-size:15px}.tip i{display:inline-block;width:12px;height:2px;margin-right:6px;vertical-align:3px}
.empty{padding:30px;text-align:center;color:#5f6b66}
.toast{position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:#0b2e27;color:#fff;padding:12px 20px;border-radius:999px;font-weight:700;z-index:400}
.login{position:fixed;inset:0;z-index:200;background:#0b2e27;display:grid;place-items:center;font-family:DM Sans,sans-serif;color:#fff;padding:20px}
.login .bx{background:#fff;color:#0b2e27;border-radius:28px;padding:40px;width:min(440px,100%);text-align:center}
.login h1{font-family:'Playfair Display';letter-spacing:-.035em;font-size:34px;margin:14px 0 8px}
.mbtn{display:none}
@media(max-width:900px){.st{grid-template-columns:1fr}.st-side{position:fixed;inset:0 30% 0 0;z-index:210;transform:translateX(-105%);transition:.25s}.st-side.open{transform:none}.mbtn{display:inline-flex}.st-top{padding:12px 16px}.st-body{padding:16px}.kb3{grid-template-columns:1fr}}
`;
  const I = {
    overview: '<path d="M3 13h4v8H3zM10 8h4v13h-4zM17 3h4v18h-4z"/>', donations: '<path d="M12 21s-8-4.8-8-11a4.6 4.6 0 0 1 8-2.7A4.6 4.6 0 0 1 20 10c0 6.2-8 11-8 11z"/>',
    donors: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5M16 4.5a3.5 3.5 0 0 1 0 7M19 14.8c1.5.8 2.4 2.5 2.7 5.2"/>',
    sources: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.6 3.8 5.6 3.8 9s-1.2 6.4-3.8 9c-2.6-2.6-3.8-5.6-3.8-9S9.4 5.6 12 3z"/>',
    giftaid: '<path d="M4 10h16v10H4zM2.5 6.5h19V10h-19zM12 6.5V20M12 6.5C10 2 6 3 7.5 6.5M12 6.5C14 2 18 3 16.5 6.5"/>',
    zakat: '<ellipse cx="10" cy="6.5" rx="6.5" ry="2.6"/><path d="M3.5 6.5v4.5c0 1.4 2.9 2.6 6.5 2.6s6.5-1.2 6.5-2.6V6.5M3.5 11v4.5c0 1.4 2.9 2.6 6.5 2.6M20.5 17.5a3.8 3.8 0 1 1-3.5-5.3 3 3 0 1 0 3.5 5.3z"/>',
    wells: '<path d="M7 21h8M11 21V9.5A2.5 2.5 0 0 1 13.5 7H17v3M11 10H6.5a1.5 1.5 0 0 0-1.5 1.5v1M17 7h2.5L21 4.5"/>',
    sponsor: '<circle cx="12" cy="7.5" r="2.6"/><path d="M8 16c0-2.4 1.8-4 4-4s4 1.6 4 4M2.5 14c2.4 0 4 1.2 5.6 3.2l2.4 2.8c.6.8 1.6 1.2 1.5 1.2s1.7-.4 2.4-1.2l2.4-2.8c1.6-2 3.2-3.2 5.6-3.2"/>',
    inbox: '<path d="M3 13l2.5-8h13L21 13v6H3zM3 13h5l1.5 2.5h5L16 13h5"/>', causes: '<path d="M4 20V4M4 5h12l-2 4 2 4H4"/>',
    website: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M3 9h18M7 6.5h.01M10 6.5h.01"/>', team: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
    enquiries: '<path d="M4 4h16v12H8l-4 4z"/><path d="M8 9h8M8 12h5"/>', prayer: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', notices: '<path d="M4 10v4h3l6 4V6L7 10z"/><path d="M17 9a4 4 0 0 1 0 6"/>', seo: '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5.5 5.5"/>',
    activity: '<path d="M3 12h4l3-8 4 16 3-8h4"/>', menu: '<path d="M4 7h16M4 12h16M4 17h10"/>'
  };
  const ic = k => `<svg viewBox="0 0 24 24">${I[k] || ""}</svg>`;
  const NAV = [["Money", [["overview", "Overview"], ["donations", "Donations"], ["donors", "Donors"], ["sources", "Where gifts come from"], ["giftaid", "Gift Aid"], ["zakat", "Zakat fund"]]],
    ["Masjid", [["enquiries", "Enquiries"], ["prayer", "Jama'ah times"], ["notices", "Notice banner"]]],
    ["Website", [["website", "Edit pages"], ["seo", "SEO and Google"]]],
    ["Admin", [["team", "Team"], ["activity", "Activity log"]]]];

  function ask(msg) {
    return new Promise(res => { const d = document.createElement("div"); d.style.cssText = "position:fixed;inset:0;z-index:500;background:rgba(11,46,39,.45);display:grid;place-items:center;padding:20px";
      d.innerHTML = `<div style="background:#fff;border-radius:20px;padding:26px;max-width:440px;font-family:DM Sans,sans-serif;color:#0b2e27"><p style="margin:0 0 18px;font-size:16px;line-height:1.5">${esc(msg)}</p><div style="display:flex;gap:8px;justify-content:flex-end"><button class="sb" data-n>Cancel</button><button class="sb p" data-y>Yes, go ahead</button></div></div>`;
      document.body.appendChild(d); const done = v => { d.remove(); res(v) }; d.querySelector("[data-n]").onclick = () => done(false); d.querySelector("[data-y]").onclick = () => done(true); d.querySelector("[data-y]").focus() });
  }
  function toast(t) { const d = document.createElement("div"); d.className = "toast"; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 2400) }

  /* ---------------- data ---------------- */
  async function loadAll() {
    const [donations, donors, enquiries, zakat, activity] = await Promise.all(["donations", "donors", "enquiries", "zakat", "activity"].map(c => DB.list(c).catch(() => [])));
    // Gifts from the website and gifts recorded by hand have no donor record yet: group them by email, phone or name
    const byId = new Map(donors.map(d => [d.id, d]));
    donations.forEach(g => {
      if (g.donorId || !g.name || /^anonymous$/i.test(g.name)) return;
      const key = String(g.email || g.phone || g.name).toLowerCase().replace(/[^a-z0-9@.+]/g, "").slice(0, 80); if (!key) return;
      const id = "auto-" + key.replace(/[@.+]/g, "-"); g.donorId = id;
      let d = byId.get(id); const parts = String(g.name).trim().split(/\s+/);
      if (!d) { d = { id, first: parts[0], last: parts.slice(1).join(" "), email: g.email || "", phone: g.phone || "", address: g.address || null, giftAid: !!g.giftAid, giftAidDate: g.giftAid ? String(g.createdAt).slice(0, 10) : "", marketing: false, notes: "", createdAt: g.createdAt }; byId.set(id, d); donors.push(d) }
      else { if (g.createdAt < d.createdAt) d.createdAt = g.createdAt; if (g.giftAid && !d.giftAid) { d.giftAid = true; d.giftAidDate = String(g.createdAt).slice(0, 10); d.address = g.address || d.address } if (!d.email && g.email) d.email = g.email; if (!d.phone && g.phone) d.phone = g.phone }
    });
    S.data = { donations, donors, enquiries, zakat, activity };
  }
  const PERIODS = { "30d": "Last 30 days", mtd: "This month", ytd: "This year", "12m": "Last 12 months", all: "All time" };
  function since() {
    const n = new Date(); if (S.period === "30d") return new Date(n - 30 * 864e5);
    if (S.period === "mtd") return new Date(n.getFullYear(), n.getMonth(), 1);
    if (S.period === "ytd") return new Date(n.getFullYear(), 0, 1);
    if (S.period === "12m") return new Date(n.getFullYear(), n.getMonth() - 11, 1);
    return new Date(2000, 0, 1);
  }
  const paid = () => S.data.donations.filter(g => g.status === "Received");
  const pledged = () => S.data.donations.filter(g => g.status === "Pledged");
  const inPeriod = () => { const s = since().toISOString(); return paid().filter(g => g.createdAt >= s) };
  const sum = a => a.reduce((t, g) => t + Number(g.amount || 0), 0);
  function group(a, key) { const m = new Map(); a.forEach(g => { const k = typeof key === "function" ? key(g) : g[key]; m.set(k, (m.get(k) || 0) + Number(g.amount || 0)) }); return [...m.entries()].sort((x, y) => y[1] - x[1]) }

  /* ---------------- charts (hand drawn SVG, labelled, with tooltips) ---------------- */
  const tip = (() => { let t; return { show(e, html) { if (!t) { t = document.createElement("div"); t.className = "tip"; document.body.appendChild(t) } t.innerHTML = html; t.style.display = "block"; t.style.left = Math.min(innerWidth - t.offsetWidth - 10, e.clientX + 14) + "px"; t.style.top = (e.clientY - t.offsetHeight - 12) + "px" }, hide() { if (t) t.style.display = "none" } } })();
  function hbars(rows, opts) {
    opts = opts || {}; if (!rows.length) return '<div class="empty">Nothing in this period yet.</div>';
    const max = Math.max(...rows.map(r => r[1])) || 1, tot = rows.reduce((t, r) => t + r[1], 0);
    return rows.slice(0, opts.n || 8).map(([k, v]) => `<div class="hb" title="${esc(k)}: ${gbp(v)}"><span>${esc(k || "Unknown")}</span><div class="tr"><i style="width:${Math.max(1.5, v / max * 100)}%"></i></div><b>${opts.count ? v : gbp(v)} <small class="mut">${Math.round(v / tot * 100)}%</small></b></div>`).join("");
  }
  function monthly(a) {
    const n = new Date(), months = [];
    for (let i = 11; i >= 0; i--) { const d = new Date(n.getFullYear(), n.getMonth() - i, 1); months.push({ k: d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"), l: d.toLocaleDateString("en-GB", { month: "short" }), y: d.getFullYear(), once: 0, mon: 0 }) }
    a.forEach(g => { const m = months.find(x => g.createdAt && g.createdAt.startsWith(x.k)); if (m) m[g.freq === "monthly" ? "mon" : "once"] += Number(g.amount || 0) });
    return months;
  }
  function barChart(months) {
    const W = 760, H = 270, L = 52, B = 30, T = 18, max = Math.max(...months.map(m => m.once + m.mon), 1);
    const step = (W - L - 8) / months.length, bw = Math.min(38, step * .62), nice = Math.pow(10, Math.floor(Math.log10(max))) * (max / Math.pow(10, Math.floor(Math.log10(max))) > 5 ? 2 : 1), top = Math.ceil(max / nice) * nice;
    const y = v => H - B - (v / top) * (H - B - T);
    let g = ""; for (let v = 0; v <= top; v += nice) g += `<line x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="#ece7dc"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="#5f6b66">${v >= 1000 ? "£" + v / 1000 + "k" : "£" + v}</text>`;
    const bestI = months.reduce((bi, m, i, a) => m.once + m.mon > a[bi].once + a[bi].mon ? i : bi, 0);
    months.forEach((m, i) => {
      const x = L + i * step + (step - bw) / 2, y1 = y(m.once), y2 = y(m.once + m.mon), r = 4;
      const h1 = H - B - y1, h2 = y1 - y2 - 2;
      if (h1 > 0) g += m.mon ? `<path d="M${x} ${H - B}V${y1}H${x + bw}V${H - B}Z" fill="${C1}"/>` : `<path d="M${x} ${H - B}V${y1 + Math.min(r, h1)}q0 -${Math.min(r, h1)} ${r} -${Math.min(r, h1)}h${bw - 2 * r}q${r} 0 ${r} ${Math.min(r, h1)}V${H - B}Z" fill="${C1}"/>`;
      if (m.mon && h2 > 0) g += `<path d="M${x} ${y1 - 2}V${y2 + r}q0 -${r} ${r} -${r}h${bw - 2 * r}q${r} 0 ${r} ${r}V${y1 - 2}Z" fill="${C2}"/>`;
      g += `<text x="${x + bw / 2}" y="${H - 10}" text-anchor="middle" font-size="11" fill="#5f6b66">${m.l}</text>`;
      if (i === bestI || i === months.length - 1) g += `<text x="${x + bw / 2}" y="${y2 - 6}" text-anchor="middle" font-size="11.5" font-weight="800" fill="#0b2e27">${gbp(m.once + m.mon)}</text>`;
      g += `<rect class="hit" data-i="${i}" x="${L + i * step}" y="${T}" width="${step}" height="${H - B - T}" fill="transparent"/>`;
    });
    return `<div class="lg"><span><i style="background:${C1}"></i>One off</span><span><i style="background:${C2}"></i>Standing orders</span></div><svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto" role="img" aria-label="Income by month">${g}</svg>`;
  }
  function bindBars(el, months) { el.querySelectorAll(".hit").forEach(h => { const m = months[+h.dataset.i]; const show = e => tip.show(e, `<b>${gbp(m.once + m.mon)}</b> · ${m.l} ${m.y}<br><i style="background:${C1}"></i>${gbp(m.once)} one off<br><i style="background:${C2}"></i>${gbp(m.mon)} standing orders`); h.addEventListener("pointermove", show); h.addEventListener("pointerleave", tip.hide) }) }

  /* ---------------- views ---------------- */
  const V = {};
  V.overview = () => {
    const a = inPeriod(), all = paid(), d30 = new Date(Date.now() - 35 * 864e5).toISOString();
    const subs = new Map(); all.filter(g => g.freq === "monthly" && g.createdAt >= d30).forEach(g => subs.set(g.subId || g.donorId, g.amount));
    const gaUn = all.filter(g => g.giftAid && g.giftAidStatus === "Unclaimed"), donorsIn = new Set(a.map(g => g.donorId));
    const zIn = sum(all.filter(g => g.fund === "Zakat")), zOut = S.data.zakat.reduce((t, z) => t + Number(z.amount || 0), 0);
    const months = monthly(all);
    const html = `<div class="kp">
      <div><span>RAISED · ${esc(PERIODS[S.period]).toUpperCase()}</span><b>${gbp(sum(a))}</b><small>${a.length} gifts from ${donorsIn.size} donors</small></div>
      <div><span>AVERAGE GIFT</span><b>${gbp(a.length ? sum(a) / a.length : 0)}</b><small>all methods</small></div>
      <div><span>STANDING ORDERS</span><b>${subs.size}</b><small>${gbp([...subs.values()].reduce((t, v) => t + v, 0))} a month coming in</small></div>
      <div><span>CARD GIFTS TO CHECK</span><b>${pledged().length}</b><small>${gbp(sum(pledged()))} to match in SumUp</small></div>
      <div><span>GIFT AID TO CLAIM</span><b>${gbp(sum(gaUn) * .25)}</b><small>on ${gbp(sum(gaUn))} of gifts</small></div>
      <div><span>ZAKAT TO SPEND</span><b>${gbp(zIn - zOut)}</b><small>kept separate from other funds</small></div></div>
     <div class="g2"><div class="cd"><h3>Income by month <button class="sb s" data-tbl>Show as table</button></h3><div id="mchart">${barChart(months)}</div><div id="mtbl" hidden></div></div>
      <div class="cd"><h3>By fund</h3>${hbars(group(a, g => CAUSE[g.cause] || g.cause))}<h3 style="margin-top:22px">How people gave</h3>${hbars(group(a, g => g.method || "Card (SumUp)"))}</div></div>
     <div class="g3"><div class="cd"><h3>Top channels</h3>${hbars(group(a, "channel"), { n: 6 })}</div><div class="cd"><h3>Top areas</h3>${hbars(group(a, g => g.address && g.address.country === "United Kingdom" ? (g.address.city || "") : (g.address && g.address.country) || "Unknown"), { n: 6 })}</div>
      <div class="cd"><h3>Latest gifts <button class="sb s" data-go="donations">All</button></h3>${paid().slice(0, 6).map(g => `<div class="hb" style="grid-template-columns:1fr auto;cursor:pointer" data-gift="${esc(g.id)}"><span><b>${esc(g.name)}</b><br><small class="mut">${esc(CAUSE[g.cause] || g.cause)} · ${dt(g.createdAt)}</small></span><b>${gbp(g.amount)}${g.freq === "monthly" ? "<small>/mo</small>" : ""}</b></div>`).join("")}</div></div>`;
    return { html, after(el) { bindBars(el.querySelector("#mchart"), months); el.querySelector("[data-tbl]").onclick = e => { const t = el.querySelector("#mtbl"), c = el.querySelector("#mchart"); const on = t.hidden; t.hidden = !on; c.hidden = on; e.target.textContent = on ? "Show as chart" : "Show as table"; t.innerHTML = `<table class="tb"><tr><th>Month</th><th class="r">One off</th><th class="r">Monthly</th><th class="r">Total</th></tr>${months.map(m => `<tr><td>${m.l} ${m.y}</td><td class="r">${gbp(m.once)}</td><td class="r">${gbp(m.mon)}</td><td class="r"><b>${gbp(m.once + m.mon)}</b></td></tr>`).join("")}</table>` } } };
  };

  function donationFilter(list) {
    const f = S.f, q = S.q.toLowerCase(), s = f.status === "Pledged" ? "" : since().toISOString();
    return list.filter(g => g.createdAt >= s && (!f.cause || g.cause === f.cause) && (!f.fund || g.fund === f.fund) && (!f.freq || g.freq === f.freq) && (!f.method || (g.method || "Card (SumUp)") === f.method) && (!f.channel || g.channel === f.channel) && (!f.status || g.status === f.status) && (!f.ga || (f.ga === "yes" ? g.giftAid : !g.giftAid)) && (!q || [g.name, g.email, g.phone, g.comments, g.address && g.address.postcode, g.address && g.address.city, g.source && g.source.campaign].join(" ").toLowerCase().includes(q)));
  }
  const sel = (k, label, opts) => `<select class="si" data-f="${k}"><option value="">${label}</option>${opts.map(([v, l]) => `<option value="${esc(v)}" ${S.f[k] === v ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>`;
  V.donations = () => {
    const rows = donationFilter(S.data.donations), chans = [...new Set(S.data.donations.map(g => g.channel))].sort(), pl = pledged();
    const html = `${pl.length ? `<div class="demo" style="background:#fff;border-color:#ffdc68"><b>${pl.length} card gifts to check.</b> People filled in the form and went to SumUp. Match each one with the payment in your SumUp app, then mark it received. <button class="sb s" data-f-pl>Show them</button></div>` : ""}
     <div class="fl"><input class="si" data-q placeholder="Search name, email, postcode, note" value="${esc(S.q)}" style="flex:1;min-width:220px">
     ${sel("cause", "All funds", Object.entries(CAUSE))}${sel("fund", "Zakat and Sadaqah", [["Sadaqah", "Sadaqah"], ["Zakat", "Zakat"]])}${sel("method", "All methods", METHODS.map(m => [m, m]))}${sel("channel", "All channels", chans.map(c => [c, c]))}${sel("ga", "Gift Aid any", [["yes", "Gift Aid"], ["no", "No Gift Aid"]])}${sel("status", "Any status", [["Received", "Received"], ["Pledged", "To check"], ["Not completed", "Not completed"]])}
     <button class="sb s" data-csv>Export CSV</button>${DB.can("staff") ? '<button class="sb s p" data-addgift>Record a gift</button>' : ""}</div>
     <div class="kp"><div><span>SHOWING</span><b>${rows.length}</b><small>gifts</small></div><div><span>RECEIVED</span><b>${gbp(sum(rows.filter(g => g.status === "Received")))}</b><small>confirmed gifts only</small></div><div><span>WITH GIFT AID</span><b>${gbp(sum(rows.filter(g => g.giftAid && g.status === "Received")) * .25)}</b><small>extra from HMRC</small></div></div>
     <div class="cd" style="padding:6px"><div class="tw"><table class="tb"><tr><th>Date</th><th>Donor</th><th>Fund</th><th>How</th><th>Channel</th><th class="r">Amount</th><th>Status</th></tr>
     ${rows.slice(0, 400).map(g => `<tr class="ck" data-gift="${esc(g.id)}"><td>${dt(g.createdAt)}</td><td><b>${esc(g.name || "Anonymous")}</b><br><span class="mut">${esc(g.email || g.phone || "")}</span></td><td>${esc(CAUSE[g.cause] || g.cause)}${g.fund === "Zakat" ? ' <span class="pill z">Zakat</span>' : ""}${g.comments ? `<br><span class="mut">${esc(g.comments.slice(0, 60))}</span>` : ""}</td><td>${esc(g.method || "Card (SumUp)")}</td><td>${esc(g.channel)}${g.source && g.source.campaign ? `<br><span class="mut">${esc(g.source.campaign)}</span>` : ""}</td><td class="r"><b>${gbp(g.amount, 1)}</b>${g.freq === "monthly" ? "<small>/mo</small>" : ""}${g.giftAid ? '<br><span class="pill ok">Gift Aid</span>' : ""}</td><td><span class="pill ${g.status === "Received" ? "ok" : g.status === "Pledged" ? "w" : "x"}">${g.status === "Pledged" ? "To check" : esc(g.status)}</span></td></tr>`).join("") || '<tr><td colspan="7" class="empty">No gifts match.</td></tr>'}</table></div></div>`;
    return { html, after(el) {
      el.querySelector("[data-csv]").onclick = () => csv("masjid-donations.csv", [["Date", "Donor", "Email", "Phone", "Fund", "Zakat or Sadaqah", "Method", "Amount", "Gift Aid", "Status", "Note", "Channel", "Campaign", "Address", "Postcode"], ...rows.map(g => [g.createdAt, g.name, g.email, g.phone, CAUSE[g.cause] || g.cause, g.fund, g.method, g.amount, g.giftAid ? "Yes" : "No", g.status, g.comments, g.channel, g.source && g.source.campaign, g.address && g.address.line1, g.address && g.address.postcode])]);
      const p = el.querySelector("[data-f-pl]"); if (p) p.onclick = () => { S.f = { status: "Pledged" }; S.period = "all"; render() };
      const a = el.querySelector("[data-addgift]"); if (a) a.onclick = addGiftDrawer;
    } };
  };
  function addGiftDrawer() {
    drawer(`<h2>Record a gift</h2><p class="mut">For bank transfers, cash, standing orders and the collection box, so every gift shows in the totals.</p>
     <div style="display:grid;gap:10px;margin-top:16px"><label class="mut">Amount £<input class="si" id="ga_a" type="number" min="0.5" step="0.01" style="width:100%"></label>
     <label class="mut">Fund<select class="si" id="ga_c" style="width:100%">${Object.entries(CAUSE).map(([k, l]) => `<option value="${k}">${l}</option>`).join("")}</select></label>
     <label class="mut">How it was given<select class="si" id="ga_m" style="width:100%">${METHODS.filter(m => m !== "Card (SumUp)").map(m => `<option>${m}</option>`).join("")}<option>Card (SumUp)</option></select></label>
     <label class="mut">Date<input class="si" id="ga_d" type="date" value="${new Date().toISOString().slice(0, 10)}" style="width:100%"></label>
     <label class="mut">Donor name (leave empty for anonymous)<input class="si" id="ga_n" maxlength="80" style="width:100%"></label>
     <label class="mut">Phone or email (optional)<input class="si" id="ga_e" maxlength="120" style="width:100%"></label>
     <label class="mut">Note or bank reference<input class="si" id="ga_t" maxlength="200" style="width:100%"></label>
     <button class="sb p" data-save style="justify-self:start">Save gift</button></div>`, d => d.querySelector("[data-save]").onclick = async () => {
      const amt = Math.round(Number(d.querySelector("#ga_a").value) * 100) / 100; if (!(amt > 0)) return toast("Enter the amount");
      const c = d.querySelector("#ga_c").value, m = d.querySelector("#ga_m").value, e = d.querySelector("#ga_e").value.trim();
      await DB.add("donations", { amount: amt, currency: "GBP", cause: c, fund: c === "zakat" ? "Zakat" : "Sadaqah", method: m, freq: m === "Standing order" ? "monthly" : "once", name: d.querySelector("#ga_n").value.trim().slice(0, 80) || "Anonymous", email: e.includes("@") ? e : "", phone: e.includes("@") ? "" : e, comments: d.querySelector("#ga_t").value.trim().slice(0, 200), channel: m === "Cash" || m === "Collection box" ? "At the masjid" : "Direct", source: {}, giftAid: false, status: "Received", recordedBy: DB.user.email, createdAt: new Date(d.querySelector("#ga_d").value + "T12:00:00").toISOString() });
      DB.log("Recorded a " + m.toLowerCase() + " gift of " + gbp(amt, 1) + " to " + (CAUSE[c] || c)); toast("Gift saved"); d.remove(); refresh() });
  }

  function donorStats() {
    const m = new Map(); paid().forEach(g => { const s = m.get(g.donorId) || { total: 0, n: 0, last: "", monthly: false, causes: new Set() }; s.total += Number(g.amount); s.n++; if (g.createdAt > s.last) s.last = g.createdAt; if (g.freq === "monthly") s.monthly = true; s.causes.add(g.cause); m.set(g.donorId, s) }); return m;
  }
  V.donors = () => {
    const st = donorStats(), q = S.q.toLowerCase();
    let rows = S.data.donors.map(d => Object.assign({}, d, st.get(d.id) || { total: 0, n: 0, last: "", causes: new Set() })).filter(d => !q || [d.first, d.last, d.email, d.address && d.address.postcode, d.address && d.address.city].join(" ").toLowerCase().includes(q));
    rows.sort((a, b) => S.sort === "total" ? b.total - a.total : String(b.last).localeCompare(String(a.last)));
    const lapsed = rows.filter(d => d.last && d.last < new Date(Date.now() - 365 * 864e5).toISOString()).length;
    const html = `<div class="fl"><input class="si" data-q placeholder="Search donors" value="${esc(S.q)}" style="flex:1;min-width:220px"><select class="si" data-sort><option value="date">Most recent gift</option><option value="total" ${S.sort === "total" ? "selected" : ""}>Biggest lifetime giving</option></select><button class="sb s" data-csv>Export CSV</button></div>
     <div class="kp"><div><span>DONORS</span><b>${rows.length}</b></div><div><span>STANDING ORDERS</span><b>${rows.filter(d => d.monthly).length}</b></div><div><span>GIFT AID DECLARED</span><b>${rows.filter(d => d.giftAid).length}</b></div><div><span>HAPPY TO HEAR FROM US</span><b>${rows.filter(d => d.marketing).length}</b><small>consent to updates</small></div><div><span>NOT GIVEN IN 12 MONTHS</span><b>${lapsed}</b><small>worth a thank you and update</small></div></div>
     <div class="cd" style="padding:6px"><div class="tw"><table class="tb"><tr><th>Donor</th><th>Area</th><th>Gives to</th><th class="r">Gifts</th><th class="r">Lifetime</th><th>Last gift</th><th></th></tr>
     ${rows.slice(0, 400).map(d => `<tr class="ck" data-donor="${esc(d.id)}"><td><b>${esc(d.first + " " + d.last)}</b><br><span class="mut">${esc(d.email || d.phone || "")}</span></td><td>${esc(d.address ? d.address.city : "")}<br><span class="mut">${esc(d.address ? d.address.postcode || d.address.country : "")}</span></td><td>${[...d.causes].map(c => esc(CAUSE[c] || c)).join(", ")}</td><td class="r">${d.n}</td><td class="r"><b>${gbp(d.total)}</b></td><td>${day(d.last)}</td><td>${d.monthly ? '<span class="pill w">Standing order</span> ' : ""}${d.giftAid ? '<span class="pill ok">Gift Aid</span>' : ""}</td></tr>`).join("")}</table></div></div>`;
    return { html, after(el) { el.querySelector("[data-sort]").onchange = e => { S.sort = e.target.value; render() }; el.querySelector("[data-csv]").onclick = () => csv("masjid-donors.csv", [["First", "Last", "Email", "Phone", "Address", "City", "Postcode", "Country", "Gift Aid", "Email consent", "Gifts", "Lifetime", "Last gift"], ...rows.map(d => [d.first, d.last, d.email, d.phone, d.address && d.address.line1, d.address && d.address.city, d.address && d.address.postcode, d.address && d.address.country, d.giftAid ? "Yes" : "No", d.marketing ? "Yes" : "No", d.n, d.total, d.last])]) } };
  };

  V.sources = () => {
    const a = inPeriod();
    const area = g => g.address && g.address.country !== "United Kingdom" ? "Outside the UK" : ((g.address && g.address.postcode || "").match(/^[A-Z]{1,2}/) || ["Unknown"])[0];
    const pa = { BD: "Bradford", LS: "Leeds", HX: "Halifax", HD: "Huddersfield", WF: "Wakefield and Dewsbury", B: "Birmingham", M: "Manchester", OL: "Oldham", BB: "Blackburn" };
    const html = `<p class="mut" style="margin:-6px 0 18px;max-width:80ch">Every online gift records the link it came through (WhatsApp, Facebook, the QR code on the masjid screen, search). Share tagged links like <b>naqshbandiaaslamiabradford.org.uk/donate.html?ref=whatsapp&amp;utm_campaign=extension-appeal</b> so each message and poster shows up here by name. Use <b>?ref=masjid-screen</b> for QR codes in the masjid.</p>
     <div class="g2e"><div class="cd"><h3>Channels</h3>${hbars(group(a, "channel"), { n: 10 })}</div><div class="cd"><h3>Campaigns</h3>${hbars(group(a.filter(g => g.source && g.source.campaign), g => g.source.campaign), { n: 10 })}</div>
      <div class="cd"><h3>Postcode areas</h3>${hbars(group(a, g => { const k = area(g); return pa[k] ? k + " · " + pa[k] : k }), { n: 10 })}</div><div class="cd"><h3>Towns and countries</h3>${hbars(group(a, g => g.address ? (g.address.country === "United Kingdom" ? g.address.city : g.address.country) : "Unknown"), { n: 10 })}</div>
      <div class="cd"><h3>How people gave</h3>${hbars(group(a, g => g.method || "Card (SumUp)"), { n: 8 })}</div>
      <div class="cd"><h3>Best channel per fund</h3><table class="tb"><tr><th>Fund</th><th>Top channel</th><th class="r">Raised</th></tr>${Object.keys(CAUSE).map(c => { const t = group(a.filter(g => g.cause === c), "channel")[0]; return t ? `<tr><td>${esc(CAUSE[c])}</td><td>${esc(t[0])}</td><td class="r">${gbp(t[1])}</td></tr>` : "" }).join("")}</table></div></div>`;
    return { html };
  };

  V.giftaid = () => {
    const un = paid().filter(g => g.giftAid && g.giftAidStatus === "Unclaimed"), cl = paid().filter(g => g.giftAidStatus === "Claimed");
    const html = `<div class="kp"><div><span>READY TO CLAIM</span><b>${gbp(sum(un) * .25, 1)}</b><small>${un.length} gifts, ${gbp(sum(un))} donated</small></div><div><span>ALREADY CLAIMED</span><b>${gbp(sum(cl) * .25)}</b><small>${cl.length} gifts</small></div></div>
     <div class="cd"><h3>Claim with HMRC <button class="sb s g" data-hmrc ${un.length ? "" : "disabled"}>Download HMRC schedule</button><button class="sb s" data-mark ${un.length && DB.can("manager") ? "" : "disabled"}>Mark these as claimed</button></h3>
     <p class="mut" style="max-width:80ch">Download the schedule, paste it into HMRC’s Charities Online Gift Aid spreadsheet, submit it, then mark the gifts as claimed here. Only UK taxpayers with a declaration and a house number and postcode are included. NADA must be registered with HMRC for Gift Aid first. Cash gifts under £30 can be claimed through the Gift Aid Small Donations Scheme instead.</p>
     <div class="tw"><table class="tb"><tr><th>Date</th><th>Donor</th><th>House</th><th>Postcode</th><th class="r">Gift</th><th class="r">Gift Aid</th></tr>${un.slice(0, 300).map(g => `<tr><td>${day(g.createdAt)}</td><td>${esc(g.name)}</td><td>${esc((g.address && g.address.line1 || "").split(" ")[0])}</td><td>${esc(g.address && g.address.postcode)}</td><td class="r">${gbp(g.amount, 1)}</td><td class="r">${gbp(g.amount * .25, 1)}</td></tr>`).join("") || '<tr><td colspan="6" class="empty">Nothing to claim right now.</td></tr>'}</table></div></div>`;
    return { html, after(el) {
      el.querySelector("[data-hmrc]").onclick = () => { const dn = id => S.data.donors.find(d => d.id === id) || {}; csv("masjid-gift-aid-schedule.csv", [["Title", "First name or initial", "Last name", "House name or number", "Postcode", "Aggregated donations", "Sponsored event", "Donation date", "Amount"], ...un.map(g => { const d = dn(g.donorId), dd = new Date(g.createdAt); return [d.title || "", (d.first || g.name.split(" ")[0]).slice(0, 35), (d.last || g.name.split(" ").slice(1).join(" ")).slice(0, 35), (g.address.line1 || "").split(" ")[0], g.address.postcode, "", "", String(dd.getDate()).padStart(2, "0") + "/" + String(dd.getMonth() + 1).padStart(2, "0") + "/" + String(dd.getFullYear()).slice(2), Number(g.amount).toFixed(2)] })]); DB.log("Downloaded a Gift Aid schedule") };
      el.querySelector("[data-mark]").onclick = async () => { if (!await ask("Mark " + un.length + " gifts as claimed? Do this after HMRC accepts the claim.")) return; const batch = "GA-" + new Date().toISOString().slice(0, 10); for (const g of un) await DB.set("donations/" + g.id, { giftAidStatus: "Claimed", giftAidBatch: batch }, true); DB.log("Marked " + un.length + " gifts as Gift Aid claimed (" + batch + ")"); toast("Marked as claimed"); refresh() } } };
  };

  V.zakat = () => {
    const zin = paid().filter(g => g.fund === "Zakat"), out = S.data.zakat, tin = sum(zin), tout = out.reduce((t, z) => t + Number(z.amount), 0);
    const html = `<div class="kp"><div><span>ZAKAT RECEIVED</span><b>${gbp(tin)}</b><small>${zin.length} gifts, all time</small></div><div><span>ZAKAT DISTRIBUTED</span><b>${gbp(tout)}</b></div><div><span>BALANCE TO DISTRIBUTE</span><b style="color:#064b41">${gbp(tin - tout)}</b><small>kept separate from Sadaqah</small></div></div>
     <div class="g2e"><div class="cd"><h3>Record a distribution</h3>${DB.can("manager") ? `<div style="display:grid;gap:10px"><input class="si" id="zw" placeholder="What it paid for, for example: Food parcels for local families" maxlength="120"><input class="si" id="za" type="number" min="1" placeholder="Amount £"><button class="sb p" data-zadd>Add to the Zakat record</button></div><p class="mut" style="margin-top:12px">Only spend Zakat on the eight eligible categories. This log is your audit trail.</p>` : '<p class="mut">Managers can record distributions.</p>'}</div>
     <div class="cd"><h3>Distributions</h3><table class="tb"><tr><th>Date</th><th>For</th><th class="r">Amount</th></tr>${out.map(z => `<tr><td>${day(z.createdAt)}</td><td>${esc(z.what)}<br><span class="mut">by ${esc(z.by)}</span></td><td class="r">${gbp(z.amount)}</td></tr>`).join("") || '<tr><td colspan="3" class="empty">None recorded yet.</td></tr>'}</table></div></div>`;
    return { html, after(el) { const b = el.querySelector("[data-zadd]"); if (b) b.onclick = async () => { const w = el.querySelector("#zw").value.trim(), a = Number(el.querySelector("#za").value); if (!w || !(a > 0)) return toast("Add what it paid for and the amount"); if (a > tin - tout && !await ask("That is more than the Zakat balance. Record it anyway?")) return; await DB.add("zakat", { what: w.slice(0, 120), amount: a, by: DB.user.name || DB.user.email }); DB.log("Recorded Zakat distribution: " + w + " " + gbp(a)); toast("Recorded"); refresh() } } };
  };

  V.enquiries = () => {
    const e = S.data.enquiries, mad = e.filter(x => x.kind === "madrassah"), nik = e.filter(x => x.kind === "nikah"), msg = e.filter(x => x.kind === "contact");
    const opt = (x, o) => `<select class="si" data-st="enquiries/${esc(x.id)}">${o.map(v => `<option ${x.status === v ? "selected" : ""}>${v}</option>`).join("")}</select>`;
    const tel = p => p ? `<a href="tel:${esc(String(p).replace(/\s/g, ""))}">${esc(p)}</a>` : "";
    const wa = p => p ? ` <a class="sb s" target="_blank" rel="noopener" href="https://wa.me/44${esc(String(p).replace(/\D/g, "").replace(/^0/, ""))}">WhatsApp</a>` : "";
    const html = `<p class="mut" style="margin:-6px 0 16px;max-width:80ch">Madrassah registrations and Nikah enquiries from the website land here. Call or WhatsApp the family, then move the status along so everyone on the team can see where things are.</p>
     <div class="cd"><h3>Madrassah registrations <span class="pill">${mad.filter(x => x.status === "New").length} new</span><button class="sb s" data-mcsv>Export</button></h3><div class="tw"><table class="tb"><tr><th>Received</th><th>Child</th><th>Parent</th><th>Level</th><th>Status</th></tr>
      ${mad.map(x => `<tr><td>${day(x.createdAt)}</td><td><b>${esc(x.child)}</b><br><span class="mut">Age ${esc(x.age)}</span>${x.notes ? `<br><span class="mut">${esc(x.notes)}</span>` : ""}</td><td>${esc(x.guardian)}<br>${tel(x.phone)}${wa(x.phone)}${x.email ? `<br><a class="mut" href="mailto:${esc(x.email)}">${esc(x.email)}</a>` : ""}</td><td>${esc(x.level)}</td><td>${opt(x, ["New", "Contacted", "Enrolled", "Waiting list", "Closed"])}</td></tr>`).join("") || '<tr><td colspan="5" class="empty">No registrations yet.</td></tr>'}</table></div></div>
     <div class="cd"><h3>Nikah enquiries <span class="pill">${nik.filter(x => x.status === "New").length} new</span></h3><div class="tw"><table class="tb"><tr><th>Received</th><th>Name</th><th>Request</th><th>Date wanted</th><th>Status</th></tr>
      ${nik.map(x => `<tr><td>${day(x.createdAt)}</td><td><b>${esc(x.name)}</b><br>${tel(x.phone)}${wa(x.phone)}</td><td>${esc(x.type)}${x.venue ? `<br><span class="mut">${esc(x.venue)}</span>` : ""}${x.message ? `<br><span class="mut">${esc(x.message)}</span>` : ""}</td><td>${day(x.date)}</td><td>${opt(x, ["New", "Contacted", "Confirmed", "Done", "Closed"])}</td></tr>`).join("") || '<tr><td colspan="5" class="empty">No enquiries yet.</td></tr>'}</table></div></div>
     ${msg.length ? `<div class="cd"><h3>Messages</h3>${msg.map(x => `<div style="border-top:1px solid #efe9dd;padding:12px 0"><b>${esc(x.name)}</b> <span class="mut">${dt(x.createdAt)} · ${esc(x.email || x.phone || "")}</span><p style="margin:6px 0">${esc(x.message)}</p>${opt(x, ["New", "Replied", "Closed"])}</div>`).join("")}</div>` : ""}`;
    return { html, after(el) {
      el.querySelectorAll("[data-st]").forEach(x => x.onchange = async () => { await DB.set(x.dataset.st, { status: x.value, updatedAt: DB.nowISO() }, true); DB.log("Set an enquiry to " + x.value); toast("Saved") });
      el.querySelector("[data-mcsv]").onclick = () => csv("madrassah-registrations.csv", [["Received", "Child", "Age", "Level", "Parent", "Phone", "Email", "Notes", "Status"], ...mad.map(x => [x.createdAt, x.child, x.age, x.level, x.guardian, x.phone, x.email, x.notes, x.status])]);
    } };
  };

  const PRAY = [["fajrJ", "Fajr"], ["zuhrJ", "Zuhr"], ["asrJ", "Asr"], ["ishaJ", "Isha"]];
  V.prayer = () => {
    const list = ((S.settings || {}).jamaah || []).slice().sort((a, b) => b.from.localeCompare(a.from));
    const html = `<p class="mut" style="margin:-6px 0 16px;max-width:80ch">The website already has the full yearly timetable. When the masjid changes a Jama'ah time, add it here with the date it starts. The website uses the new time from that day onwards, on the home page and the prayer times page. Maghrib follows sunset, so it is not set here. Leave a box empty to keep the timetable time.</p>
     ${DB.can("manager") ? `<div class="cd" style="max-width:860px"><h3>Add a Jama'ah change</h3><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:10px;align-items:end">
      <label class="mut">Starts on<input class="si" id="pj_from" type="date" value="${new Date().toISOString().slice(0, 10)}" style="width:100%"></label>
      ${PRAY.map(([k, l]) => `<label class="mut">${l}<input class="si" id="pj_${k}" placeholder="e.g. ${k === "fajrJ" ? "7.00" : k === "zuhrJ" ? "1.00" : k === "asrJ" ? "2.45" : "7.30"}" maxlength="5" style="width:100%"></label>`).join("")}
      <label class="mut">Jumu'ah<input class="si" id="pj_jumuah" placeholder="e.g. 1.15" maxlength="5" style="width:100%"></label>
      <button class="sb p" data-padd>Save change</button></div><p class="mut" style="margin-top:10px">Write times like 6.45 or 1.15, the same way as the timetable.</p></div>` : '<p class="mut">Managers can change Jama\'ah times.</p>'}
     <div class="cd" style="max-width:860px"><h3>Changes on the website</h3><table class="tb"><tr><th>From</th>${PRAY.map(([, l]) => `<th>${l}</th>`).join("")}<th>Jumu'ah</th><th></th></tr>
      ${list.map(x => `<tr><td><b>${day(x.from)}</b></td>${PRAY.map(([k]) => `<td>${esc(x[k] || "—")}</td>`).join("")}<td>${esc(x.jumuah || "—")}</td><td>${DB.can("manager") ? `<button class="sb s d" data-prm="${esc(x.from)}">Remove</button>` : ""}</td></tr>`).join("") || '<tr><td colspan="7" class="empty">No changes yet. The website shows the yearly timetable.</td></tr>'}</table></div>`;
    return { html, after(el) {
      const ok = v => !v || /^\d{1,2}\.\d{2}$/.test(v);
      const b = el.querySelector("[data-padd]"); if (b) b.onclick = async () => {
        const from = el.querySelector("#pj_from").value; if (!from) return toast("Pick the start date");
        const row = { from }; let any = false;
        for (const k of [...PRAY.map(p => p[0]), "jumuah"]) { const v = el.querySelector("#pj_" + k).value.trim().replace(":", "."); if (!ok(v)) return toast("Use times like 6.45"); if (v) { row[k] = v; any = true } }
        if (!any) return toast("Enter at least one time");
        const list = ((S.settings || {}).jamaah || []).filter(x => x.from !== from).concat([row]);
        await saveSettings({ jamaah: list }); DB.log("Changed Jama'ah times from " + from); toast("Saved and live"); render() };
      el.querySelectorAll("[data-prm]").forEach(x => x.onclick = async () => { if (!await ask("Remove the change starting " + day(x.dataset.prm) + "?")) return; await saveSettings({ jamaah: ((S.settings || {}).jamaah || []).filter(r => r.from !== x.dataset.prm) }); DB.log("Removed a Jama'ah change"); render() });
    } };
  };

  V.notices = () => {
    const bn = (S.settings || {}).banner || {};
    const html = `<div class="cd" style="max-width:760px"><h3>Notice across the top of the website</h3><p class="mut" style="margin-bottom:14px">Use it for Eid Salah times, Janazah announcements, closures and appeals. It shows on every page until you switch it off or the end date passes.</p>
     <div style="display:grid;gap:10px"><label class="mut"><input type="checkbox" id="bnOn" ${bn.on ? "checked" : ""}> Show the notice</label>
     <input class="si" id="bnT" maxlength="140" placeholder="Eid ul Fitr Salah: 8.30am and 10.00am at the masjid" value="${esc(bn.text || "")}">
     <label class="mut">Link (optional, a page on this site such as /events.html)<input class="si" id="bnL" maxlength="60" placeholder="/events.html" value="${esc(bn.link || "")}" style="width:100%"></label>
     <label class="mut">Hide after (optional)<input class="si" id="bnE" type="date" value="${esc(bn.until || "")}" style="width:100%"></label>
     <label class="mut">Style<select class="si" id="bnS" style="width:100%"><option value="green" ${bn.style !== "gold" && bn.style !== "red" ? "selected" : ""}>Green, general news</option><option value="gold" ${bn.style === "gold" ? "selected" : ""}>Gold, appeals and events</option><option value="red" ${bn.style === "red" ? "selected" : ""}>Dark red, Janazah and urgent</option></select></label>
     ${DB.can("manager") ? '<button class="sb p" data-bsave style="justify-self:start">Save notice</button>' : '<p class="mut">Managers can change the notice.</p>'}</div></div>`;
    return { html, after(el) { const b = el.querySelector("[data-bsave]"); if (b) b.onclick = async () => {
      const link = el.querySelector("#bnL").value.trim(); if (link && !/^\/[\w\-./]*$/.test(link)) return toast("The link must start with / and be a page on this site");
      await saveSettings({ banner: { on: el.querySelector("#bnOn").checked, text: el.querySelector("#bnT").value.trim().slice(0, 140), link, until: el.querySelector("#bnE").value, style: el.querySelector("#bnS").value } });
      DB.log("Updated the website notice"); toast("Saved and live") } } };
  };
  async function saveSettings(patch) { if (!DB.can("manager")) return toast("Only managers can change this"); S.settings = Object.assign({}, S.settings, patch, { updatedAt: DB.nowISO() }); await DB.set("site/settings", S.settings) }

  V.website = () => ({ html: `<div class="cd" style="max-width:760px"><h3>Edit the website</h3><p class="mut" style="margin-bottom:16px">Open the Kimya Builder to add sections to any page, move or hide them, build new pages and set each page's Google title and description. Drafts stay private until you publish.</p><button class="sb p" data-kb>Open the builder</button></div>
    <div class="cd" style="max-width:760px"><h3>Good to know</h3><ul class="mut" style="line-height:1.7;margin:0;padding-left:18px"><li>Prayer times, donations and the forms are locked so they cannot be broken by mistake. Change Jama'ah times in the Jama'ah times tab.</li><li>Photos are shrunk automatically. Use real photos of the masjid where you can.</li><li>Use <b>Preview</b> before you publish. You can restore any of the last five versions of a page.</li></ul></div>`,
    after(el) { el.querySelector("[data-kb]").onclick = () => { close(); window.JMNA_openBuilder && window.JMNA_openBuilder() } } });

  V.seo = () => {
    const pg = window.JMNA_SEO ? window.JMNA_SEO() : [], site = (window.JMNA_CONFIG || {}).site || location.origin;
    const html = `<div class="kp"><div><span>PAGES</span><b>${pg.length}</b></div><div><span>NEED A DESCRIPTION</span><b>${pg.filter(p => !p.d).length}</b><small>add one in the builder</small></div><div><span>HIDDEN FROM GOOGLE</span><b>${pg.filter(p => p.hide).length}</b></div></div>
     <div class="g2e"><div class="cd"><h3>Google tools</h3><div style="display:grid;gap:8px;justify-items:start">
      <a class="sb" target="_blank" rel="noopener" href="https://search.google.com/search-console?resource_id=sc-domain%3A${encodeURIComponent(site.replace(/^https?:\/\//, ""))}">Open Search Console</a>
      <a class="sb" target="_blank" rel="noopener" href="${esc(site)}/sitemap.xml">View the sitemap</a>
      <a class="sb" target="_blank" rel="noopener" href="https://business.google.com/">Google Business Profile</a>
      <a class="sb" target="_blank" rel="noopener" href="https://pagespeed.web.dev/analysis?url=${encodeURIComponent(site)}">Test page speed</a></div>
      <p class="mut" style="margin-top:12px">Most people find a masjid through Google Maps. Keep the Business Profile opening hours, Jumu'ah time and photos up to date, and ask regulars to leave a review.</p></div>
     <div class="cd"><h3>Searches worth owning</h3><ul class="mut" style="line-height:1.8;margin:0;padding-left:18px"><li>masjid near me BD8 and Bradford prayer times</li><li>Jumu'ah time Bradford</li><li>Naqshbandi masjid Bradford and Khatam e Khwajagan</li><li>Madrassah Bradford for children</li><li>Nikah at a masjid in Bradford</li><li>Janazah and funeral help Bradford</li></ul><p class="mut">Use these words naturally in page text and Google descriptions.</p></div></div>
     <div class="cd" style="padding:6px"><div class="tw"><table class="tb"><tr><th>Page</th><th>Google title</th><th>Google description</th><th></th></tr>
      ${pg.map(p => `<tr><td><b>${esc(p.name)}</b><br><span class="mut">${esc(p.path)}</span></td><td>${esc(p.t)}${p.t.length > 65 ? ' <span class="pill w">Long</span>' : ""}</td><td>${p.d ? esc(p.d) : '<span class="pill x">Missing</span>'}${p.d.length > 160 ? ' <span class="pill w">Long</span>' : ""}${p.hide ? ' <span class="pill">Hidden</span>' : ""}</td><td><button class="sb s" data-kbp="${esc(p.id)}">Edit</button></td></tr>`).join("")}</table></div></div>`;
    return { html, after(el) { el.querySelectorAll("[data-kbp]").forEach(b => b.onclick = () => { close(); window.JMNA_openBuilder && window.JMNA_openBuilder(b.dataset.kbp) }) } };
  };

  V.team = () => ({ html: `<div class="cd" style="max-width:820px"><h3>Who can sign in</h3><p class="mut">Owners manage the team. Managers can edit pages, Jama'ah times, the notice, Gift Aid and Zakat records. Staff can see donations, record gifts and update enquiries.</p><table class="tb" id="tm"><tr><th>Email</th><th>Name</th><th>Role</th><th></th></tr></table>
    ${DB.can("owner") ? `<div class="fl" style="margin-top:16px"><input class="si" id="te" type="email" placeholder="name@gmail.com" style="flex:1"><input class="si" id="tn" placeholder="Name"><select class="si" id="tr"><option value="staff">Staff</option><option value="manager">Manager</option></select><button class="sb p" data-tadd>Add</button></div><p class="mut">They sign in with Google using that email.</p>` : ""}</div>`, async after(el) {
    const list = await DB.list("staff").catch(() => []); const t = el.querySelector("#tm"); (window.JMNA_CONFIG.owners || []).forEach(o => t.insertAdjacentHTML("beforeend", `<tr><td>${esc(o)}</td><td>Owner</td><td><span class="pill z">Owner</span></td><td></td></tr>`));
    list.forEach(s => t.insertAdjacentHTML("beforeend", `<tr><td>${esc(s.id)}</td><td>${esc(s.name)}</td><td><span class="pill">${esc(s.role)}</span></td><td>${DB.can("owner") ? `<button class="sb s d" data-rm="${esc(s.id)}">Remove</button>` : ""}</td></tr>`));
    el.querySelectorAll("[data-rm]").forEach(b => b.onclick = async () => { if (!await ask("Remove " + b.dataset.rm + "?")) return; await DB.del("staff/" + b.dataset.rm); DB.log("Removed " + b.dataset.rm + " from the team"); render() });
    const a = el.querySelector("[data-tadd]"); if (a) a.onclick = async () => { const e = el.querySelector("#te").value.trim().toLowerCase(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return toast("Enter a valid email"); await DB.set("staff/" + e, { role: el.querySelector("#tr").value, name: el.querySelector("#tn").value.trim().slice(0, 60), createdAt: DB.nowISO() }); DB.log("Added " + e + " to the team"); toast("Added"); render() } } });

  V.activity = () => ({ html: `<div class="cd" style="padding:6px"><table class="tb"><tr><th>When</th><th>Who</th><th>What</th></tr>${S.data.activity.slice(0, 300).map(a => `<tr><td>${dt(a.createdAt)}</td><td>${esc(a.by)}</td><td>${esc(a.what)}</td></tr>`).join("")}</table></div>` });

  /* ---------------- drawers ---------------- */
  function drawer(html, after) { document.querySelectorAll(".dr").forEach(d => d.remove()); const d = document.createElement("div"); d.className = "dr"; d.innerHTML = `<button class="sb s x" data-x>Close</button>` + html; root.appendChild(d); d.querySelector("[data-x]").onclick = () => d.remove(); if (after) after(d) }
  function giftDrawer(id) {
    const g = S.data.donations.find(x => x.id === id); if (!g) return; const s = g.source || {};
    drawer(`<span class="pill ${g.status === "Received" ? "ok" : g.status === "Pledged" ? "w" : "x"}">${g.status === "Pledged" ? "To check in SumUp" : esc(g.status)}</span><h2 style="margin-top:10px">${gbp(g.amount, 1)}${g.freq === "monthly" ? " a month" : ""}</h2><div class="mut">${esc(CAUSE[g.cause] || g.cause)} · ${esc(g.fund)} · ${esc(g.method || "Card (SumUp)")} · ${dt(g.createdAt)}</div>
     ${g.comments ? `<div class="kitem" style="margin-top:14px"><span class="mut">Their note</span><br><b>${esc(g.comments)}</b></div>` : ""}
     <dl class="kv"><dt>Donor</dt><dd>${g.donorId ? `<a href="#" data-donor="${esc(g.donorId)}"><b>${esc(g.name)}</b></a>` : `<b>${esc(g.name || "Anonymous")}</b>`}<br>${esc(g.email || "")} ${esc(g.phone || "")}</dd>${g.address && g.address.postcode ? `<dt>Address</dt><dd>${esc([g.address.line1, g.address.city, g.address.postcode].filter(Boolean).join(", "))}</dd>` : ""}
     <dt>Gift Aid</dt><dd>${g.giftAid ? `Yes, ${gbp(g.amount * .25, 1)} extra · ${esc(g.giftAidStatus || "Unclaimed")}${g.giftAidBatch ? " (" + esc(g.giftAidBatch) + ")" : ""}` : "No"}</dd>
     <dt>Came from</dt><dd><b>${esc(g.channel)}</b>${s.campaign ? "<br>Campaign: " + esc(s.campaign) : ""}${s.referrer ? "<br>Site: " + esc(s.referrer) : ""}${s.landing ? "<br>Landed on: " + esc(s.landing) : ""}</dd>${g.recordedBy ? `<dt>Recorded by</dt><dd>${esc(g.recordedBy)}</dd>` : ""}</dl>
     ${DB.can("staff") ? `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px">${g.status !== "Received" ? '<button class="sb p" data-gs="Received">Mark received</button>' : ""}${g.status !== "Not completed" ? '<button class="sb" data-gs="Not completed">Not completed</button>' : ""}${g.status !== "Pledged" && (g.method || "Card (SumUp)") === "Card (SumUp)" ? '<button class="sb s" data-gs="Pledged">Back to check</button>' : ""}</div>` : ""}
     <a class="sb" href="https://me.sumup.com/" target="_blank" rel="noopener">Open SumUp</a> ${g.email ? `<a class="sb" href="mailto:${esc(g.email)}?subject=${encodeURIComponent("JazakAllah khair from Jamia Masjid Naqshbandia Aslamia")}">Say thank you</a>` : ""}`, d => {
      const dl = d.querySelector("[data-donor]"); if (dl) dl.onclick = e => { e.preventDefault(); donorDrawer(g.donorId) };
      d.querySelectorAll("[data-gs]").forEach(b => b.onclick = async () => { await DB.set("donations/" + g.id, { status: b.dataset.gs, checkedBy: DB.user.email, checkedAt: DB.nowISO(), giftAidStatus: b.dataset.gs === "Received" && g.giftAid && !g.giftAidStatus ? "Unclaimed" : (g.giftAidStatus || "") }, true); DB.log("Set a " + gbp(g.amount, 1) + " gift to " + b.dataset.gs); toast("Saved"); d.remove(); refresh() });
    });
  }
  function donorDrawer(id) {
    const d = S.data.donors.find(x => x.id === id); if (!d) return; const gifts = S.data.donations.filter(g => g.donorId === id), p = gifts.filter(g => g.status === "Received");
    drawer(`<h2>${esc((d.title ? d.title + " " : "") + d.first + " " + d.last)}</h2><div class="mut">Donor since ${day(d.createdAt)}</div>
     <div class="kp" style="margin-top:16px"><div><span>LIFETIME</span><b>${gbp(sum(p))}</b></div><div><span>GIFTS</span><b>${p.length}</b></div></div>
     <dl class="kv"><dt>Email</dt><dd><a href="mailto:${esc(d.email)}">${esc(d.email)}</a></dd><dt>Phone</dt><dd>${esc(d.phone || "")}</dd><dt>Address</dt><dd>${esc([d.address && d.address.line1, d.address && d.address.city, d.address && d.address.postcode, d.address && d.address.country].filter(Boolean).join(", "))}</dd>
     <dt>Gift Aid</dt><dd>${d.giftAid ? "Declared " + day(d.giftAidDate) : "No declaration"}</dd><dt>Updates</dt><dd>${d.marketing ? "Yes, happy to hear from the masjid" : "No"}</dd></dl>
     <label class="mut">Notes (staff only)<textarea class="si" id="dn" rows="3" maxlength="1000" style="width:100%">${esc(d.notes || "")}</textarea></label><button class="sb p s" data-sn style="margin-top:8px">Save note</button>
     <h3 style="font-family:'Playfair Display';margin:22px 0 8px">Gifts</h3><table class="tb">${gifts.map(g => `<tr class="ck" data-gift="${esc(g.id)}"><td>${day(g.createdAt)}</td><td>${esc(CAUSE[g.cause] || g.cause)}${g.fund === "Zakat" ? ' <span class="pill z">Zakat</span>' : ""}</td><td class="r">${gbp(g.amount)}</td><td>${esc(g.status)}</td></tr>`).join("")}</table>
     ${DB.can("manager") ? `<div style="margin-top:20px;display:flex;gap:8px;flex-wrap:wrap"><button class="sb s" data-exp>Download their data (GDPR)</button><button class="sb s d" data-anon>Erase personal details</button></div>` : ""}`, el => {
      el.querySelector("[data-sn]").onclick = async () => { await DB.set("donors/" + id, { notes: el.querySelector("#dn").value.slice(0, 1000) }, true); d.notes = el.querySelector("#dn").value; toast("Note saved") };
      el.querySelectorAll("[data-gift]").forEach(r => r.onclick = () => giftDrawer(r.dataset.gift));
      const x = el.querySelector("[data-exp]"); if (x) x.onclick = () => { const b = new Blob([JSON.stringify({ donor: d, gifts }, null, 2)], { type: "application/json" }); const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = "donor-" + id + ".json"; a.click(); DB.log("Exported data for a donor") };
      const an = el.querySelector("[data-anon]"); if (an) an.onclick = async () => { if (!await ask("Erase this donor’s name, email, phone and address? Gift amounts stay for the accounts. Keep Gift Aid records for 6 years before erasing claimed gifts.")) return; await DB.set("donors/" + id, { first: "Erased", last: "donor", email: "", phone: "", address: { country: d.address && d.address.country || "" }, notes: "", marketing: false, erasedAt: DB.nowISO() }, true); for (const g of gifts) await DB.set("donations/" + g.id, { name: "Erased donor", email: "", address: { country: g.address && g.address.country || "" } }, true); DB.log("Erased a donor’s personal details"); toast("Erased"); document.querySelector(".dr").remove(); refresh() };
    });
  }
  function csv(name, rows) { const t = rows.map(r => r.map(v => { v = v == null ? "" : String(v); if (/^[=+\-@]/.test(v)) v = "'" + v; return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v }).join(",")).join("\n"); const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["﻿" + t], { type: "text/csv" })); a.download = name; a.click() }

  /* ---------------- shell ---------------- */
  function title() { for (const [, items] of NAV) for (const [k, l] of items) if (k === S.tab) return l; return "" }
  function render() {
    if (!root) return;
    const v = V[S.tab](), newMsgs = S.data.enquiries.filter(m => m.status === "New").length, toCheck = pledged().length;
    const usesPeriod = ["overview", "donations", "sources"].includes(S.tab);
    root.innerHTML = `<aside class="st-side"><div class="st-brand"><img src="${LOGO}" alt="" style="width:44px;height:44px;object-fit:contain;background:#fff;border-radius:12px;padding:4px"><div><small>Jamia Masjid</small><b>Naqshbandia Aslamia</b></div></div><nav class="st-nav">${NAV.map(([gname, items]) => `<div class="st-grp">${gname}</div>` + items.map(([k, l]) => `<button data-tab="${k}" class="${S.tab === k ? "on" : ""}">${ic(k)}${l}${k === "enquiries" && newMsgs ? `<span class="bdg">${newMsgs}</span>` : ""}${k === "donations" && toCheck ? `<span class="bdg">${toCheck}</span>` : ""}</button>`).join("")).join("")}</nav>
     <div class="st-me"><b>${esc(DB.user.name || DB.user.email)}</b>${esc(DB.role)}<br><button class="sb s" data-out>Sign out</button> <button class="sb s" data-site>View website</button></div></aside>
     <main class="st-main"><div class="st-top"><button class="sb s mbtn" data-menu>${ic("menu").replace("<svg", '<svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"')}</button><h1>${esc(title())}</h1>${usesPeriod ? `<select class="si" data-period>${Object.entries(PERIODS).map(([k, l]) => `<option value="${k}" ${S.period === k ? "selected" : ""}>${l}</option>`).join("")}</select>` : ""}<button class="sb s" data-refresh>Refresh</button></div>
     <div class="st-body">${DB.live ? "" : `<div class="demo"><b>Demo mode.</b> This is sample data kept in your browser so you can try everything safely. Gifts you make on the website in demo mode appear here. <button class="sb s" data-reset>Reset demo data</button></div>`}${v.html}</div></main>`;
    const el = root.querySelector(".st-body");
    root.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => { S.tab = b.dataset.tab; S.q = ""; S.f = {}; render(); root.querySelector(".st-main").scrollTop = 0 });
    root.querySelector("[data-out]").onclick = async () => { await DB.signOut(); close(); location.href = "/" };
    root.querySelector("[data-site]").onclick = () => { close(); location.href = "/" };
    root.querySelector("[data-refresh]").onclick = refresh;
    const m = root.querySelector("[data-menu]"); if (m) m.onclick = () => root.querySelector(".st-side").classList.toggle("open");
    const pr = root.querySelector("[data-period]"); if (pr) pr.onchange = e => { S.period = e.target.value; render() };
    const rs = root.querySelector("[data-reset]"); if (rs) rs.onclick = async () => { if (await ask("Reset all demo data?")) { DB.resetDemo(); refresh() } };
    const q = el.querySelector("[data-q]"); if (q) { q.oninput = () => { S.q = q.value; clearTimeout(q._t); q._t = setTimeout(() => { const pos = q.selectionStart; render(); const n = root.querySelector("[data-q]"); n.focus(); n.setSelectionRange(pos, pos) }, 250) } }
    el.querySelectorAll("[data-f]").forEach(s => s.onchange = () => { S.f[s.dataset.f] = s.value; render() });
    el.querySelectorAll("[data-gift]").forEach(r => r.onclick = () => giftDrawer(r.dataset.gift));
    el.querySelectorAll("[data-donor]").forEach(r => r.onclick = () => donorDrawer(r.dataset.donor));
    el.querySelectorAll("[data-go]").forEach(b => b.onclick = () => { S.tab = b.dataset.go; render() });
    if (v.after) v.after(el);
  }
  async function refresh() { await loadAll(); S.settings = (await DB.get("site/settings").catch(() => null)) || {}; render() }
  function close() { if (root) { root.remove(); root = null } document.documentElement.style.overflow = ""; tip.hide() }

  function loginScreen() {
    if (document.querySelector('.login')) return;
    const d = document.createElement("div"); d.className = "login";
    d.innerHTML = `<div class="bx"><img src="${LOGO}" alt="Jamia Masjid Naqshbandia Aslamia" style="width:110px;height:auto;margin:0 auto;display:block"><h1>Staff sign in</h1>
     ${DB.live ? (DB.user && !DB.role ? `<p class="mut">${esc(DB.user.email)} is not on the team yet${DB.user.verified === false ? ", or the email is not verified" : ""}. Ask the owner to add you.</p><button class="sb" data-out style="margin-top:16px">Use another account</button>` : `<p class="mut" style="margin-bottom:20px">Sign in with the Google account your manager added.</p><button class="sb p" data-g style="width:100%;justify-content:center">Continue with Google</button>`)
      : `<p class="mut" style="margin-bottom:20px">Demo mode: pick a role to look around. On the live site staff sign in with Google.</p><div style="display:grid;gap:8px"><button class="sb p" data-r="owner" style="justify-content:center">Enter as owner</button><button class="sb" data-r="manager" style="justify-content:center">Enter as manager</button><button class="sb" data-r="staff" style="justify-content:center">Enter as staff</button></div>`}
     <p style="margin-top:18px"><a href="/" class="mut">Back to the website</a></p></div>`;
    document.body.appendChild(d); document.documentElement.style.overflow = "hidden";
    d.querySelectorAll("[data-r]").forEach(b => b.onclick = () => { DB.demoLogin(b.dataset.r); d.remove(); open() });
    const g = d.querySelector("[data-g]"); if (g) g.onclick = () => DB.signIn().catch(e => toast("Sign in did not finish"));
    const o = d.querySelector("[data-out]"); if (o) o.onclick = () => DB.signOut();
    const off = DB.onChange(() => { if (DB.role) { off(); d.remove(); open() } else if (DB.live) { off(); d.remove(); loginScreen() } });
    d.querySelector("p:last-child a").onclick = () => { off() };
  }
  async function open() {
    if (!document.getElementById("st-css")) { const s = document.createElement("style"); s.id = "st-css"; s.textContent = css; document.head.appendChild(s) }
    if (!DB.role) return loginScreen();
    if (root) return;
    root = document.createElement("div"); root.className = "st"; root.innerHTML = '<div class="empty" style="grid-column:1/-1;align-self:center">Loading…</div>'; document.body.appendChild(root); document.documentElement.style.overflow = "hidden";
    await refresh();
    let t; DB.onChange(() => { if (!root || document.querySelector(".dr")) return; clearTimeout(t); t = setTimeout(refresh, 400) });
  }
  window.JMNA_STAFF = { open, close };
})();

