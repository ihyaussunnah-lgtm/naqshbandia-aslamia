/*! Kimya Builder v1. A safe, compact page builder for Kimya sites.
 *  One file, no dependencies. The host site gives it a storage adapter and a config.
 *  Public:  KimyaBuilder.renderPage(page, el, ctx)   KimyaBuilder.renderInto(page, viewEl, lockedEls, ctx)
 *  Editor:  KimyaBuilder.open({config, store, pageId})
 *  Safety:  structured blocks only, no raw HTML, theme colours only, checked links and embeds,
 *           text limits, locked sections can be moved or hidden but never edited or deleted. */
(function (root) {
  "use strict";
  const KB = { version: "1.0.0" };

  /* ===================== Utilities ===================== */
  const uid = () => Math.random().toString(36).slice(2, 9);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const clone = o => JSON.parse(JSON.stringify(o));
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const cut = (s, n) => String(s == null ? "" : s).slice(0, n);
  KB.slugify = s => String(s || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);

  function safeUrl(u) {
    u = String(u || "").trim();
    if (!u) return "";
    if (/^\/(?!\/)[\w\-./?=&%#]*$/.test(u)) return u;
    if (/^#[\w-]+$/.test(u)) return u;
    if (/^(mailto:|tel:)[^\s<>"']+$/i.test(u)) return u;
    try { const x = new URL(u); if (x.protocol === "https:") return x.href; } catch (e) {}
    return "";
  }
  KB.safeUrl = safeUrl;
  const isExternal = u => /^https:/i.test(u);

  // Rich text: only these tags survive. Everything else is unwrapped to text.
  const RICH = { P: 1, BR: 1, B: 1, STRONG: 1, I: 1, EM: 1, A: 1, UL: 1, OL: 1, LI: 1, H3: 1 };
  function cleanRich(html) {
    const t = document.createElement("template"); t.innerHTML = String(html || "");
    const walk = (node, out) => {
      node.childNodes.forEach(n => {
        if (n.nodeType === 3) { out.appendChild(document.createTextNode(n.textContent)); return; }
        if (n.nodeType !== 1) return;
        let tag = n.tagName === "DIV" ? "P" : n.tagName;
        if (RICH[tag]) {
          const el = document.createElement(tag);
          if (tag === "A") { const h = safeUrl(n.getAttribute("href")); if (!h) { walk(n, out); return; } el.setAttribute("href", h); if (isExternal(h)) { el.setAttribute("target", "_blank"); el.setAttribute("rel", "noopener"); } }
          walk(n, el); out.appendChild(el);
        } else walk(n, out);
      });
    };
    const out = document.createElement("div"); walk(t.content, out);
    return out.innerHTML.replace(/<p><\/p>/g, "").slice(0, 8000);
  }
  KB.cleanRich = cleanRich;

  function embedSrc(u) {
    u = String(u || "").trim(); let m;
    if ((m = u.match(/^https:\/\/(?:www\.)?youtube\.com\/watch\?v=([\w-]{6,20})/)) || (m = u.match(/^https:\/\/youtu\.be\/([\w-]{6,20})/)) || (m = u.match(/^https:\/\/(?:www\.)?youtube\.com\/shorts\/([\w-]{6,20})/)))
      return "https://www.youtube-nocookie.com/embed/" + m[1];
    if ((m = u.match(/^https:\/\/vimeo\.com\/(\d{5,12})/))) return "https://player.vimeo.com/video/" + m[1];
    if (/^https:\/\/www\.google\.com\/maps\/embed\?pb=[\w!.%\-]+$/.test(u)) return u;
    if (/^https:\/\/calendly\.com\/[\w\-/]+$/.test(u)) return u;
    return "";
  }
  KB.embedSrc = embedSrc;

  const PH = "data:image/svg+xml;utf8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect width="400" height="300" fill="#eef0f6"/><path d="M120 210l60-70 45 50 30-35 55 55z" fill="#cfd3e6"/><circle cx="270" cy="105" r="22" fill="#cfd3e6"/></svg>');

  /* ===================== Block library ===================== */
  const SEG = (o) => o.map(x => Array.isArray(x) ? x : [x, x]);
  const W = {
    heading: { label: "Heading", def: () => ({ kicker: "", text: "Your heading", size: "l", tag: "h2" }),
      fields: [{ k: "kicker", t: "text", label: "Small label above", max: 40 }, { k: "text", t: "text", label: "Heading", max: 90, req: 1, inline: 1 },
        { k: "size", t: "seg", label: "Size", opts: SEG([["xl", "XL"], ["l", "L"], ["m", "M"], ["s", "S"]]) }, { k: "tag", t: "seg", label: "Level for Google", opts: SEG([["h1", "H1"], ["h2", "H2"], ["h3", "H3"]]) }],
      title: w => w.text },
    text: { label: "Text", def: () => ({ html: "<p>Write something helpful here.</p>", style: "body" }),
      fields: [{ k: "html", t: "rich", label: "Text", max: 4000, inline: 1 }, { k: "style", t: "seg", label: "Style", opts: SEG([["body", "Normal"], ["lead", "Intro"]]) }],
      title: w => String(w.html || "").replace(/<[^>]+>/g, " ") },
    buttons: { label: "Buttons", def: () => ({ items: [{ label: "Find out more", href: "/", style: "pri" }] }),
      fields: [{ k: "items", t: "rep", label: "Buttons", max: 3, min: 1, name: "label", item: [{ k: "label", t: "text", label: "Words on the button", max: 32, req: 1 }, { k: "href", t: "link", label: "Goes to", req: 1 }, { k: "style", t: "seg", label: "Style", opts: SEG([["pri", "Main"], ["sec", "Second"]]) }], newItem: () => ({ label: "Button", href: "/", style: "sec" }) }],
      title: w => (w.items || []).map(i => i.label).join(", ") },
    image: { label: "Image", def: () => ({ src: "", alt: "", ratio: "43", caption: "" }),
      fields: [{ k: "src", t: "image", label: "Image" }, { k: "alt", t: "text", label: "Describe the image (for Google and screen readers)", max: 140 }, { k: "ratio", t: "seg", label: "Shape", opts: SEG([["43", "4:3"], ["169", "16:9"], ["sq", "Square"], ["free", "Original"]]) }, { k: "caption", t: "text", label: "Caption", max: 120 }],
      title: w => w.alt || "Image" },
    list: { label: "List", def: () => ({ items: [{ text: "First point" }, { text: "Second point" }] }),
      fields: [{ k: "items", t: "rep", label: "Points", max: 20, min: 1, name: "text", item: [{ k: "text", t: "text", label: "Point", max: 140, req: 1 }], newItem: () => ({ text: "New point" }) }], title: w => (w.items || [])[0] && w.items[0].text },
    card: { label: "Card", def: () => ({ src: "", alt: "", title: "Card title", text: "A short line about this.", href: "" }),
      fields: [{ k: "src", t: "image", label: "Image" }, { k: "alt", t: "text", label: "Describe the image", max: 140 }, { k: "title", t: "text", label: "Title", max: 60, req: 1, inline: 1 }, { k: "text", t: "textarea", label: "Text", max: 260 }, { k: "href", t: "link", label: "Card links to (optional)" }],
      title: w => w.title },
    prices: { label: "Price list", def: () => ({ items: [{ name: "Item", price: "£10", note: "" }] }),
      fields: [{ k: "items", t: "rep", label: "Prices", max: 30, min: 1, name: "name", item: [{ k: "name", t: "text", label: "Name", max: 70, req: 1 }, { k: "price", t: "text", label: "Price", max: 24 }, { k: "note", t: "text", label: "Note", max: 120 }], newItem: () => ({ name: "Item", price: "£0", note: "" }) }], title: w => "Price list" },
    faq: { label: "Questions", def: () => ({ items: [{ q: "A common question?", a: "A clear, helpful answer." }] }),
      fields: [{ k: "items", t: "rep", label: "Questions and answers", max: 30, min: 1, name: "q", item: [{ k: "q", t: "text", label: "Question", max: 140, req: 1 }, { k: "a", t: "textarea", label: "Answer", max: 1200, req: 1 }], newItem: () => ({ q: "New question?", a: "Answer." }) }], title: w => "Questions" },
    gallery: { label: "Gallery", def: () => ({ cols: "3", items: [{ src: "", alt: "" }, { src: "", alt: "" }, { src: "", alt: "" }] }),
      fields: [{ k: "cols", t: "seg", label: "Per row", opts: SEG(["2", "3", "4"]) }, { k: "items", t: "rep", label: "Photos", max: 24, min: 1, name: "alt", item: [{ k: "src", t: "image", label: "Photo" }, { k: "alt", t: "text", label: "Describe the photo", max: 140 }], newItem: () => ({ src: "", alt: "" }) }], title: w => "Gallery" },
    quote: { label: "Quote", def: () => ({ text: "A kind word from a parent.", name: "Parent, Bradford" }),
      fields: [{ k: "text", t: "textarea", label: "Quote", max: 400, req: 1, inline: 1 }, { k: "name", t: "text", label: "Who said it", max: 60 }], title: w => w.name || "Quote" },
    stats: { label: "Numbers", def: () => ({ items: [{ num: "100+", label: "Happy families" }, { num: "10", label: "Years teaching" }] }),
      fields: [{ k: "items", t: "rep", label: "Numbers", max: 6, min: 1, name: "label", item: [{ k: "num", t: "text", label: "Number", max: 10, req: 1 }, { k: "label", t: "text", label: "Label", max: 40 }], newItem: () => ({ num: "1", label: "Label" }) }], title: () => "Numbers" },
    embed: { label: "Video or map", def: () => ({ url: "", ratio: "169" }),
      fields: [{ k: "url", t: "url", label: "YouTube, Vimeo, Google Maps embed or Calendly link", req: 1, hint: "For Google Maps use Share, then Embed a map, and paste the address inside src." }, { k: "ratio", t: "seg", label: "Shape", opts: SEG([["169", "16:9"], ["43", "4:3"], ["sq", "Square"], ["tall", "Tall"]]) }], title: () => "Video or map" },
    contact: { label: "Contact details", def: () => ({ show: "all" }), fields: [{ k: "show", t: "seg", label: "Show", opts: SEG([["all", "Everything"], ["phone", "Phone and WhatsApp"]]) }], title: () => "Contact details" },
    spacer: { label: "Space", def: () => ({ size: "m" }), fields: [{ k: "size", t: "seg", label: "Height", opts: SEG([["s", "Small"], ["m", "Medium"], ["l", "Large"]]) }], title: () => "Space" },
    divider: { label: "Line", def: () => ({}), fields: [], title: () => "Line" }
  };
  KB.widgets = W;

  const LAYOUTS = [["1", "1"], ["1-1", "1:1"], ["2-1", "2:1"], ["1-2", "1:2"], ["1-1-1", "1:1:1"], ["1-1-1-1", "4"]];
  const ncols = l => l.split("-").length;
  const mkW = (type, props) => Object.assign({ id: uid(), type }, (W[type] || { def: () => ({}) }).def(), props || {});
  const mkS = (layout, cols, o) => Object.assign({ id: uid(), type: "section", layout, head: { kicker: "", title: "", intro: "" }, bg: "white", pad: "m", width: "normal", align: "left", vc: false, hm: false, hd: false, anchor: "", cols: cols || Array.from({ length: ncols(layout) }, () => []) }, o || {});

  const TPL = {
    hero: { label: "Hero", make: () => mkS("1-1", [[mkW("heading", { kicker: "Welcome", text: "A big, clear promise", size: "xl", tag: "h1" }), mkW("text", { html: "<p>One or two lines that explain what you offer and who it is for.</p>", style: "lead" }), mkW("buttons", { items: [{ label: "Get started", href: "/", style: "pri" }, { label: "Contact us", href: "/contact", style: "sec" }] })], [mkW("image", { ratio: "43" })]], { vc: true, pad: "l" }) },
    text: { label: "Text", make: () => mkS("1", [[mkW("heading", { text: "Section heading" }), mkW("text")]], { width: "narrow" }) },
    imgtext: { label: "Image and text", make: () => mkS("1-1", [[mkW("image")], [mkW("heading", { text: "Tell your story" }), mkW("text"), mkW("buttons")]], { vc: true }) },
    cards: { label: "Cards", make: () => mkS("1-1-1", [[mkW("card")], [mkW("card")], [mkW("card")]], { head: { kicker: "", title: "What we offer", intro: "" }, bg: "soft" }) },
    prices: { label: "Prices", make: () => mkS("1", [[mkW("prices")]], { head: { kicker: "", title: "Prices", intro: "" }, width: "narrow" }) },
    faq: { label: "Questions", make: () => mkS("1", [[mkW("faq")]], { head: { kicker: "", title: "Questions and answers", intro: "" }, width: "narrow" }) },
    gallery: { label: "Gallery", make: () => mkS("1", [[mkW("gallery")]], { head: { kicker: "", title: "Gallery", intro: "" } }) },
    quotes: { label: "Kind words", make: () => mkS("1-1-1", [[mkW("quote")], [mkW("quote")], [mkW("quote")]], { head: { kicker: "", title: "What families say", intro: "" }, bg: "soft" }) },
    stats: { label: "Numbers", make: () => mkS("1", [[mkW("stats")]], { align: "center" }) },
    cta: { label: "Call to action", make: () => mkS("1", [[mkW("heading", { text: "Ready to get started?", size: "l" }), mkW("text", { html: "<p>Message us today and we will help you choose.</p>" }), mkW("buttons", { items: [{ label: "Sign up", href: "/", style: "pri" }] })]], { bg: "brand", align: "center", width: "narrow" }) },
    contact: { label: "Contact and map", make: () => mkS("1-1", [[mkW("heading", { text: "Visit or call us" }), mkW("contact")], [mkW("embed")]], { vc: true }) },
    c1: { label: "1 column", make: () => mkS("1") }, c2: { label: "2 columns", make: () => mkS("1-1") }, c3: { label: "3 columns", make: () => mkS("1-1-1") }, c4: { label: "4 columns", make: () => mkS("1-1-1-1") }
  };
  KB.templates = TPL;

  const PAGE_TPL = {
    blank: { label: "Blank page", sections: () => [TPL.text.make()] },
    landing: { label: "Landing page", sections: () => [TPL.hero.make(), TPL.cards.make(), TPL.quotes.make(), TPL.faq.make(), TPL.cta.make()] },
    event: { label: "Event or offer", sections: () => [TPL.hero.make(), TPL.imgtext.make(), TPL.prices.make(), TPL.cta.make()] },
    info: { label: "Information page", sections: () => [TPL.text.make(), TPL.faq.make(), TPL.cta.make()] }
  };

  /* ===================== Renderer ===================== */
  function ctxOf(ctx) { return Object.assign({ img: r => r, btn: { pri: "kb-b kb-b1", sec: "kb-b kb-b2" }, site: {}, widgets: {}, edit: false, link: h => h }, ctx || {}); }
  function img(ctx, ref) { if (!ref) return PH; const u = ctx.img(ref); return u || PH; }
  function linkAttrs(ctx, h) { h = safeUrl(h); if (!h) return 'href="#"'; return `href="${esc(ctx.link(h))}"` + (isExternal(h) ? ' target="_blank" rel="noopener"' : ""); }
  function ed(ctx, w, k, plain) { return ctx.edit ? ` contenteditable="${plain ? "plaintext-only" : "true"}" data-ek="${esc(w.id)}|${k}" spellcheck="true"` : ""; }

  function renderWidget(w, ctx) {
    const t = w.type, vis = (w.hm ? " kb-hm" : "") + (w.hd ? " kb-hd" : "");
    let h = "";
    if (t === "heading") { const tag = /^h[123]$/.test(w.tag) ? w.tag : "h2"; h = (w.kicker ? `<div class="kb-kick">${esc(w.kicker)}</div>` : "") + `<${tag} class="kb-h s-${esc(w.size || "l")}"${ed(ctx, w, "text", 1)}>${esc(w.text)}</${tag}>`; }
    else if (t === "text") h = `<div class="kb-txt${w.style === "lead" ? " lead" : ""}"${ed(ctx, w, "html")}>${cleanRich(w.html)}</div>`;
    else if (t === "buttons") h = `<div class="kb-btns">${(w.items || []).map(b => `<a class="${esc(b.style === "sec" ? ctx.btn.sec : ctx.btn.pri)}" ${linkAttrs(ctx, b.href)}>${esc(b.label)}</a>`).join("")}</div>`;
    else if (t === "image" && !w.src && !ctx.edit) h = "";
    else if (t === "image") h = `<figure class="kb-img r-${esc(w.ratio || "43")}"><img src="${esc(img(ctx, w.src))}" alt="${esc(w.alt)}" loading="lazy">${w.caption ? `<figcaption>${esc(w.caption)}</figcaption>` : ""}</figure>`;
    else if (t === "list") h = `<ul class="kb-list">${(w.items || []).map(i => `<li>${esc(i.text)}</li>`).join("")}</ul>`;
    else if (t === "card") { const inner = `${w.src ? `<img src="${esc(img(ctx, w.src))}" alt="${esc(w.alt)}" loading="lazy">` : ""}<div class="kb-cb"><h3${ed(ctx, w, "title", 1)}>${esc(w.title)}</h3>${w.text ? `<p>${esc(w.text)}</p>` : ""}</div>`; h = safeUrl(w.href) && !ctx.edit ? `<a class="kb-card" ${linkAttrs(ctx, w.href)}>${inner}</a>` : `<div class="kb-card">${inner}</div>`; }
    else if (t === "prices") h = `<div class="kb-prices">${(w.items || []).map(i => `<div><b>${esc(i.name)}${i.note ? `<small>${esc(i.note)}</small>` : ""}</b><span>${esc(i.price)}</span></div>`).join("")}</div>`;
    else if (t === "faq") h = `<div class="kb-faq">${(w.items || []).map((i, n) => `<details${ctx.edit && n === 0 ? " open" : ""}><summary>${esc(i.q)}</summary><div>${esc(i.a).replace(/\n/g, "<br>")}</div></details>`).join("")}</div>`;
    else if (t === "gallery") h = `<div class="kb-gal" style="--kb-gc:${esc(w.cols || "3")}">${(w.items || []).filter(i => ctx.edit || i.src).map(i => `<img src="${esc(img(ctx, i.src))}" alt="${esc(i.alt)}" loading="lazy">`).join("")}</div>`;
    else if (t === "quote") h = `<blockquote class="kb-quote"><p${ed(ctx, w, "text", 1)}>${esc(w.text)}</p>${w.name ? `<cite>${esc(w.name)}</cite>` : ""}</blockquote>`;
    else if (t === "stats") h = `<div class="kb-stats">${(w.items || []).map(i => `<div><b>${esc(i.num)}</b><span>${esc(i.label)}</span></div>`).join("")}</div>`;
    else if (t === "embed") { const s = embedSrc(w.url), ar = { "169": "16/9", "43": "4/3", sq: "1/1", tall: "3/4" }[w.ratio] || "16/9"; h = s ? `<div class="kb-embed" style="--kb-ar:${ar}"><iframe src="${esc(s)}" loading="lazy" allowfullscreen referrerpolicy="strict-origin-when-cross-origin" title="Embedded content"></iframe></div>` : (ctx.edit ? `<div class="kb-embed" style="--kb-ar:${ar};display:grid;place-items:center;color:#8a90aa;font:14px system-ui">Paste a YouTube, Vimeo, Google Maps or Calendly link</div>` : ""); }
    else if (t === "contact") { const c = ctx.site.contact || {}; h = `<div class="kb-contact">${c.phone ? `<div>Call <a href="tel:${esc(c.phone.replace(/\s/g, ""))}">${esc(c.phone)}</a></div>` : ""}${c.whatsapp ? `<div>WhatsApp <a href="https://wa.me/${esc(c.whatsapp)}" target="_blank" rel="noopener">${esc(c.whatsappLabel || c.whatsapp)}</a></div>` : ""}${w.show !== "phone" && c.email ? `<div>Email <a href="mailto:${esc(c.email)}">${esc(c.email)}</a></div>` : ""}${w.show !== "phone" && c.address ? `<div>${esc(c.address)}</div>` : ""}${w.show !== "phone" && c.hours ? `<div class="kb-mute">${esc(c.hours)}</div>` : ""}</div>`; }
    else if (t === "spacer") h = `<div class="kb-space s-${esc(w.size || "m")}"></div>`;
    else if (t === "divider") h = `<hr class="kb-hr">`;
    else if (t.startsWith("site:")) { const sw = ctx.widgets[t.slice(5)]; try { h = sw ? sw.render(w, ctx) : ""; } catch (e) { h = ""; } if (!h && ctx.edit) h = `<div class="kbc-lock">${esc(sw ? sw.label : "Missing widget")}</div>`; }
    if (!ctx.edit) return h ? `<div class="kb-w${vis}">${h}</div>` : "";
    return `<div class="kbc-w${vis}${w.off ? " kbc-off" : ""}" data-w="${esc(w.id)}"><div class="kbc-bar"><button data-a="drag" title="Drag to move">⠿</button><button data-a="wup" title="Move up">↑</button><button data-a="wdown" title="Move down">↓</button><button data-a="wdup" title="Duplicate">⧉</button><button data-a="wdel" title="Delete">✕</button></div>${h}</div>`;
  }

  function renderSection(s, ctx) {
    if (s.type === "locked") return ""; // handled by host
    const cls = `kb-sec bg-${esc(s.bg)} p-${esc(s.pad)} w-${esc(s.width)} a-${esc(s.align)}${s.vc ? " v-center" : ""}${s.hm ? " kb-hm" : ""}${s.hd ? " kb-hd" : ""}`;
    const hd = s.head || {}, head = hd.kicker || hd.title || hd.intro ? `<div class="kb-in" style="margin-bottom:clamp(18px,2.5vw,30px)"><div class="kb-col">${hd.kicker ? `<div class="kb-kick">${esc(hd.kicker)}</div>` : ""}${hd.title ? `<h2 class="kb-h s-l"${ctx.edit ? ` contenteditable="plaintext-only" data-ek="${esc(s.id)}|head.title"` : ""}>${esc(hd.title)}</h2>` : ""}${hd.intro ? `<p class="kb-txt lead">${esc(hd.intro)}</p>` : ""}</div></div>` : "";
    const cols = (s.cols || []).map((c, i) => `<div class="kb-col${ctx.edit ? " kbc-col" : ""}" data-c="${i}">${c.filter(w => ctx.edit || !w.off).map(w => renderWidget(w, ctx)).join("")}</div>`).join("");
    const id = s.anchor && /^[a-z0-9-]+$/.test(s.anchor) ? ` id="${esc(s.anchor)}"` : "";
    const body = `${head}<div class="kb-in l-${esc(s.layout)}">${cols}</div>`;
    if (!ctx.edit) return `<section class="${cls}"${id} data-kbsec="${esc(s.id)}">${body}</section>`;
    return `<section class="${cls} kbc-sec${s.off ? " kbc-off" : ""}" data-s="${esc(s.id)}"><div class="kbc-bar"><button data-a="drag" title="Drag to move section">⠿</button><button data-a="up" title="Move up">↑</button><button data-a="down" title="Move down">↓</button><button data-a="dup" title="Duplicate">⧉</button><button data-a="hide" title="Hide or show">${s.off ? "Show" : "Hide"}</button><button data-a="del" title="Delete">✕</button></div>${body}</section>`;
  }
  KB.renderSection = (s, ctx) => renderSection(s, ctxOf(ctx));

  // A whole custom page into an element.
  KB.renderPage = function (page, el, ctx) {
    ctx = ctxOf(ctx);
    el.innerHTML = (page.sections || []).filter(s => !s.off && s.type !== "locked").map(s => renderSection(s, ctx)).join("");
  };
  // A built in page: keep the host's locked elements, place builder sections around them in the saved order.
  // lockedEls: { key: Element | Element[] }
  KB.renderInto = function (page, viewEl, lockedEls, ctx) {
    ctx = ctxOf(ctx);
    $$(":scope > [data-kbsec]", viewEl).forEach(n => n.remove());
    const order = page && page.sections ? page.sections : [];
    const seen = new Set(), frag = document.createDocumentFragment(), tmp = document.createElement("div");
    const arr = k => { const v = lockedEls[k]; return !v ? [] : Array.isArray(v) ? v : [v]; };
    order.forEach(s => {
      if (s.type === "locked") { if (!lockedEls[s.key]) return; seen.add(s.key); arr(s.key).forEach(n => { n.classList.toggle("kb-off", !!s.off); n.style.display = s.off ? "none" : ""; frag.appendChild(n); }); }
      else if (!s.off) { tmp.innerHTML = renderSection(s, ctx); [...tmp.children].forEach(n => frag.appendChild(n)); }
    });
    Object.keys(lockedEls).forEach(k => { if (!seen.has(k)) arr(k).forEach(n => { n.style.display = ""; frag.appendChild(n); }); });
    viewEl.appendChild(frag);
  };

  /* ===================== Validation ===================== */
  function validate(page, cfg, allPages) {
    const E = [], Wn = [];
    if (!page.builtin) {
      if (!String(page.title || "").trim()) E.push("The page needs a title.");
      const s = page.slug;
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(s || "")) E.push("The page address can only use lower case letters, numbers and single dashes.");
      else if ((cfg.reserved || []).includes(s)) E.push(`The address /${s} is used by the site already. Pick another.`);
      else if (allPages.some(p => p.id !== page.id && p.slug === s)) E.push(`Another page already uses /${s}.`);
    }
    if ((page.sections || []).length > 60) E.push("Too many sections. Keep a page under 60 sections.");
    const seo = page.seo || {};
    if (seo.t && seo.t.length > 70) Wn.push("The Google title is long and may be cut off.");
    if (seo.d && seo.d.length > 170) Wn.push("The Google description is long and may be cut off.");
    if (!page.builtin && !seo.d) Wn.push("Add a Google description in Page settings so the page shows well in search.");
    let h1 = 0;
    (page.sections || []).forEach((s, si) => {
      if (s.type === "locked") return;
      (s.cols || []).forEach(c => c.forEach(w => {
        const where = `Section ${si + 1}, ${(W[w.type] || {}).label || "block"}`;
        if (w.type === "heading") { if (!String(w.text || "").trim()) E.push(where + ": the heading is empty."); if (w.tag === "h1") h1++; }
        if (w.type === "buttons") (w.items || []).forEach((b, i) => { if (!String(b.label || "").trim()) E.push(`${where}: button ${i + 1} has no words.`); if (!safeUrl(b.href)) E.push(`${where}: button ${i + 1} has a link that is not allowed. Use a page from the list or an https address.`); });
        if (w.type === "card" && w.href && !safeUrl(w.href)) E.push(where + ": the card link is not allowed.");
        if (w.type === "embed" && !embedSrc(w.url)) E.push(where + ": only YouTube, Vimeo, Google Maps embed and Calendly links can be used.");
        if ((w.type === "image" || w.type === "card") && w.src && !w.alt) Wn.push(where + ": add a description to the image.");
        if (w.type === "image" && !w.src) Wn.push(where + ": no image chosen yet.");
        if (w.type === "gallery") (w.items || []).forEach((g, i) => { if (g.src && !g.alt) Wn.push(`${where}: photo ${i + 1} needs a description.`); });
        if (w.type === "faq") (w.items || []).forEach((q, i) => { if (!q.q || !q.a) E.push(`${where}: question ${i + 1} needs both a question and an answer.`); });
      }));
    });
    if (!page.builtin && h1 === 0) Wn.push("No main heading (H1). Set one heading's level to H1 for Google.");
    if (h1 > 1) Wn.push("More than one H1 heading. Google prefers one per page.");
    return { errors: E, warnings: Wn };
  }
  KB.validate = validate;

  /* ===================== Editor ===================== */
  const ICONS = {
    hero: '<rect x="2" y="4" width="18" height="4" rx="1"/><rect x="2" y="11" width="14" height="2" rx="1"/><rect x="2" y="16" width="8" height="5" rx="1.5"/><rect x="25" y="4" width="17" height="17" rx="2"/>',
    text: '<rect x="6" y="5" width="20" height="4" rx="1"/><rect x="6" y="12" width="32" height="2" rx="1"/><rect x="6" y="17" width="28" height="2" rx="1"/><rect x="6" y="22" width="30" height="2" rx="1"/>',
    imgtext: '<rect x="2" y="4" width="18" height="18" rx="2"/><rect x="24" y="6" width="16" height="3" rx="1"/><rect x="24" y="12" width="18" height="2" rx="1"/><rect x="24" y="17" width="14" height="2" rx="1"/>',
    cards: '<rect x="2" y="5" width="12" height="17" rx="2"/><rect x="16" y="5" width="12" height="17" rx="2"/><rect x="30" y="5" width="12" height="17" rx="2"/>',
    prices: '<rect x="4" y="5" width="22" height="2" rx="1"/><rect x="32" y="5" width="8" height="2" rx="1"/><rect x="4" y="12" width="22" height="2" rx="1"/><rect x="32" y="12" width="8" height="2" rx="1"/><rect x="4" y="19" width="22" height="2" rx="1"/><rect x="32" y="19" width="8" height="2" rx="1"/>',
    faq: '<rect x="3" y="3" width="38" height="6" rx="2"/><rect x="3" y="12" width="38" height="6" rx="2"/><rect x="3" y="21" width="38" height="5" rx="2"/>',
    gallery: '<rect x="2" y="3" width="12" height="10" rx="1.5"/><rect x="16" y="3" width="12" height="10" rx="1.5"/><rect x="30" y="3" width="12" height="10" rx="1.5"/><rect x="2" y="15" width="12" height="10" rx="1.5"/><rect x="16" y="15" width="12" height="10" rx="1.5"/><rect x="30" y="15" width="12" height="10" rx="1.5"/>',
    quotes: '<path d="M6 8h6v6H9c0 3 1 4 3 5v2c-4-1-6-4-6-8z"/><path d="M18 8h6v6h-3c0 3 1 4 3 5v2c-4-1-6-4-6-8z"/><rect x="28" y="10" width="12" height="2" rx="1"/><rect x="28" y="15" width="10" height="2" rx="1"/>',
    stats: '<text x="3" y="18" font-size="13" font-weight="700" font-family="system-ui">12</text><text x="24" y="18" font-size="13" font-weight="700" font-family="system-ui">9+</text><rect x="3" y="21" width="14" height="2" rx="1"/><rect x="24" y="21" width="14" height="2" rx="1"/>',
    cta: '<rect x="2" y="3" width="40" height="22" rx="3"/><rect x="12" y="8" width="20" height="3" rx="1" fill="#fff"/><rect x="16" y="15" width="12" height="5" rx="2" fill="#fff"/>',
    contact: '<rect x="2" y="5" width="16" height="2" rx="1"/><rect x="2" y="10" width="13" height="2" rx="1"/><rect x="2" y="15" width="15" height="2" rx="1"/><rect x="22" y="3" width="20" height="21" rx="2"/><circle cx="32" cy="12" r="3" fill="#fff"/>',
    c1: '<rect x="3" y="4" width="38" height="20" rx="2"/>', c2: '<rect x="3" y="4" width="18" height="20" rx="2"/><rect x="23" y="4" width="18" height="20" rx="2"/>',
    c3: '<rect x="2" y="4" width="12" height="20" rx="2"/><rect x="16" y="4" width="12" height="20" rx="2"/><rect x="30" y="4" width="12" height="20" rx="2"/>',
    c4: '<rect x="2" y="4" width="9" height="20" rx="2"/><rect x="13" y="4" width="9" height="20" rx="2"/><rect x="24" y="4" width="9" height="20" rx="2"/><rect x="35" y="4" width="8" height="20" rx="2"/>',
    heading: '<text x="6" y="21" font-size="20" font-weight="800" font-family="Georgia">H</text><rect x="22" y="10" width="18" height="3" rx="1"/><rect x="22" y="16" width="12" height="3" rx="1"/>',
    buttons: '<rect x="2" y="8" width="18" height="11" rx="4"/><rect x="24" y="8" width="18" height="11" rx="4" fill="none" stroke="currentColor" stroke-width="2"/>',
    image: '<rect x="4" y="3" width="36" height="22" rx="2"/><path d="M8 21l8-9 6 6 4-4 8 7z" fill="#fff"/>',
    list: '<rect x="4" y="5" width="4" height="4" rx="1"/><rect x="11" y="6" width="26" height="2" rx="1"/><rect x="4" y="12" width="4" height="4" rx="1"/><rect x="11" y="13" width="22" height="2" rx="1"/><rect x="4" y="19" width="4" height="4" rx="1"/><rect x="11" y="20" width="24" height="2" rx="1"/>',
    card: '<rect x="10" y="2" width="24" height="24" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><rect x="10" y="2" width="24" height="10" rx="3"/><rect x="14" y="16" width="14" height="2" rx="1"/><rect x="14" y="20" width="10" height="2" rx="1"/>',
    quote: '<path d="M10 8h7v7h-4c0 3 1 5 4 6v2c-5-1-7-5-7-9z"/><path d="M24 8h7v7h-4c0 3 1 5 4 6v2c-5-1-7-5-7-9z"/>',
    embed: '<rect x="4" y="3" width="36" height="22" rx="3"/><path d="M19 9l8 5-8 5z" fill="#fff"/>',
    spacer: '<path d="M22 4v20M17 8l5-4 5 4M17 20l5 4 5-4" fill="none" stroke="currentColor" stroke-width="2"/>',
    divider: '<rect x="4" y="13" width="36" height="2" rx="1"/>',
    site: '<rect x="4" y="4" width="36" height="20" rx="3" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="4 3"/><circle cx="22" cy="14" r="4"/>'
  };
  const ico = k => `<svg viewBox="0 0 44 28" fill="currentColor" aria-hidden="true">${ICONS[k] || ICONS.site}</svg>`;

  KB.open = async function (opts) {
    const cfg = opts.config, store = opts.store;
    if (document.querySelector(".kbx")) return;
    const app = document.createElement("div"); app.className = "kbx"; app.setAttribute("role", "dialog"); app.setAttribute("aria-label", "Website builder");
    document.body.appendChild(app); document.documentElement.style.overflow = "hidden";
    const canAdv = cfg.allowAdvanced !== false;
    let savedMode = "simple"; try { savedMode = localStorage.getItem("kbMode") || "simple"; } catch (e) {}
    const st = { pages: [], page: null, sel: null, tab: "pages", dev: "d", undo: [], redo: [], dirty: false, data: null, settings: {}, mode: canAdv && savedMode === "advanced" ? "advanced" : "simple" };
    const simple = () => st.mode === "simple";
    const SIMPLE_TPL = ["text", "imgtext", "cards", "faq", "gallery", "prices", "quotes", "cta", "contact", "hero"];
    const ctxEdit = () => ctxOf({ img: cfg.imageUrl, btn: cfg.buttons, site: cfg.site, widgets: cfg.widgets || {}, edit: true, link: h => h });
    const toast = t => { const d = document.createElement("div"); d.className = "kbx-toast"; d.textContent = t; app.appendChild(d); setTimeout(() => d.remove(), 2600); };

    async function load() {
      st.data = await store.load();
      st.settings = st.data.settings || {};
      const pub = st.data.published || {}, dr = st.data.drafts || {};
      const built = (cfg.builtins || []).map(b => {
        const p = dr[b.id] || pub[b.id] || { id: b.id, builtin: true, title: b.title, slug: b.path.replace(/^\//, ""), seo: {}, sections: b.locked.map(l => ({ id: "L_" + l.key, type: "locked", key: l.key, label: l.label })) };
        // keep locked list in sync with what the site provides
        const keys = new Set(p.sections.filter(s => s.type === "locked").map(s => s.key));
        b.locked.forEach(l => { if (!keys.has(l.key)) p.sections.push({ id: "L_" + l.key, type: "locked", key: l.key, label: l.label }); });
        p.sections = p.sections.filter(s => s.type !== "locked" || b.locked.some(l => l.key === s.key)).map(s => s.type === "locked" ? Object.assign(s, { label: (b.locked.find(l => l.key === s.key) || {}).label || s.label }) : s);
        return Object.assign(p, { builtin: true, title: b.title, path: b.path, hasDraft: !!dr[b.id], live: !!pub[b.id] || true });
      });
      const ids = new Set([...Object.keys(pub), ...Object.keys(dr)].filter(id => !(cfg.builtins || []).some(b => b.id === id)));
      const custom = [...ids].map(id => Object.assign(clone(dr[id] || pub[id]), { builtin: false, hasDraft: !!dr[id], live: !!pub[id] }));
      st.pages = [...built, ...custom.sort((a, b) => String(a.title).localeCompare(String(b.title)))];
    }
    const cur = () => st.page;
    const findS = id => cur().sections.find(s => s.id === id);
    function findW(id) { for (const s of cur().sections) for (const c of (s.cols || [])) { const i = c.findIndex(w => w.id === id); if (i > -1) return { s, c, i, w: c[i] }; } return null; }

    // ---------- history ----------
    let snapT = 0;
    const snapNow = () => { const j = JSON.stringify(cur()); if (st.undo[st.undo.length - 1] !== j) { st.undo.push(j); if (st.undo.length > 80) st.undo.shift(); st.redo = []; } };
    const changed = (now) => { st.dirty = true; clearTimeout(snapT); if (now) snapNow(); else snapT = setTimeout(snapNow, 350); topbar(); };
    function undo() { if (st.undo.length < 2) return; st.redo.push(st.undo.pop()); st.page = JSON.parse(st.undo[st.undo.length - 1]); st.dirty = true; full(); }
    function redo() { if (!st.redo.length) return; const j = st.redo.pop(); st.undo.push(j); st.page = JSON.parse(j); st.dirty = true; full(); }

    // ---------- layout ----------
    app.innerHTML = `<div class="kbx-top"></div><div class="kbx-body"><aside class="kbx-side"><div class="kbx-tabs"><button data-tab="pages">Pages</button><button data-tab="add">Add</button><button data-tab="layers">Layers</button></div><div class="kbx-pane"></div></aside><main class="kbx-cv"><iframe class="kbx-frame" title="Page preview"></iframe></main><aside class="kbx-insp"></aside></div>`;
    const top = $(".kbx-top", app), pane = $(".kbx-pane", app), insp = $(".kbx-insp", app), frame = $(".kbx-frame", app), cv = $(".kbx-cv", app);

    function topbar() {
      const p = cur();
      top.innerHTML = `<button class="kbx-tb mob" data-x="side" title="Panels">☰</button><span class="t"><i></i>${esc(cfg.name || "Kimya Builder")}</span><span class="pg">${p ? esc(p.title) + (p.builtin ? "" : " · /" + esc(p.slug || "")) : ""}</span><span class="sp"></span>${canAdv ? `<div class="kbx-dev" title="Simple is safest for everyday edits"><button data-mode="simple" class="${simple() ? "on" : ""}">Simple</button><button data-mode="advanced" class="${simple() ? "" : "on"}">Advanced</button></div>` : ""}
      <div class="kbx-dev">${[["d", "Desktop"], ["t", "Tablet"], ["m", "Phone"]].map(([k, l]) => `<button data-dev="${k}" class="${st.dev === k ? "on" : ""}">${l}</button>`).join("")}</div>
      <button class="kbx-tb" data-x="undo" title="Undo (Ctrl Z)" ${st.undo.length < 2 ? "disabled" : ""}>↶</button><button class="kbx-tb" data-x="redo" title="Redo" ${st.redo.length ? "" : "disabled"}>↷</button>
      <button class="kbx-tb" data-x="preview" ${p ? "" : "disabled"}>Preview</button><button class="kbx-tb" data-x="draft" ${p && st.dirty ? "" : "disabled"}>${st.dirty ? "Save draft" : "Saved"}</button><button class="kbx-tb go" data-x="publish" ${p ? "" : "disabled"}>Publish</button>
      <button class="kbx-tb mob" data-x="insp" title="Settings">⚙</button><button class="kbx-tb" data-x="close" title="Close builder">✕</button>`;
    }

    // ---------- canvas ----------
    function hostStyles() { return $$('style,link[rel="stylesheet"]').filter(n => !n.closest(".kbx")).map(n => n.outerHTML).join(""); }
    function frameDoc() { return frame.contentDocument; }
    function canvasHTML() {
      const p = cur(), c = ctxEdit();
      if (!p) return `<div class="kbc-pageempty">Choose a page on the left, or create a new one.</div>`;
      if (!p.sections.length) return `<div class="kbc-pageempty">This page is empty. Drag a section from Add, or click one to add it.</div>`;
      const addAt = i => simple() ? `<div class="kbc-add"><button data-addat="${i}">+ Add a section here</button></div>` : "";
      return addAt(0) + p.sections.map(s => {
        if (s.type !== "locked") return renderSection(s, c);
        let inner = ""; try { inner = cfg.lockedPreview ? cfg.lockedPreview(p.id, s.key) || "" : ""; } catch (e) {}
        inner = String(inner).replace(/<script[\s\S]*?<\/script>/gi, "");
        const bar = `<div class="kbc-bar"><button data-a="drag" title="Drag to move">⠿</button><button data-a="up" title="Move up">↑</button><button data-a="down" title="Move down">↓</button><button data-a="hide" title="Hide or show">${s.off ? "Show" : "Hide"}</button></div>`;
        return inner ? `<div class="kbc-sec kbc-lk${s.off ? " kbc-off" : ""}" data-s="${esc(s.id)}">${bar}<span class="kbc-badge">Locked: ${esc(s.label)}</span><div class="kbc-lkbody" inert>${inner}</div></div>`
          : `<div class="kbc-sec kbc-lock${s.off ? " kbc-off" : ""}" data-s="${esc(s.id)}">${bar}${esc(s.label)}<small>Built in part of the site. Move it or hide it.</small></div>`;
      }).map((h, i) => h + addAt(i + 1)).join("");
    }
    let frameReady = false;
    function initFrame() {
      frame.srcdoc = `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><base href="${esc(location.origin)}/">${hostStyles()}<style>body{margin:0}${cfg.canvasCss || ""}</style></head><body class="${esc(cfg.canvasClass || "")}${simple() ? " kb-simple" : ""}">${cfg.canvasPrefix ? cfg.canvasPrefix() : ""}<div id="kbroot"></div></body></html>`;
      frame.onload = () => { frameReady = true; bindFrame(); paint(); };
    }
    function paint() {
      if (!frameReady) return;
      const d = frameDoc(), r = d.getElementById("kbroot"), y = d.scrollingElement.scrollTop; d.body.classList.toggle("kb-simple", simple());
      r.innerHTML = canvasHTML(); markSel(); d.scrollingElement.scrollTop = y;
    }
    function markSel() {
      const d = frameDoc(); if (!d) return;
      $$(".sel", d).forEach(n => n.classList.remove("sel"));
      if (st.sel) { const n = d.querySelector(st.sel.t === "s" ? `[data-s="${st.sel.id}"]` : `[data-w="${st.sel.id}"]`); if (n) n.classList.add("sel"); }
    }
    let paintT = 0; const repaint = () => { clearTimeout(paintT); paintT = setTimeout(paint, 120); };
    function full() { topbar(); side(); inspector(); paint(); }

    function bindFrame() {
      const d = frameDoc();
      d.addEventListener("click", e => {
        const a = e.target.closest("a"); if (a && !e.target.closest("[contenteditable]")) e.preventDefault();
        const ad = e.target.closest("[data-addat]"); if (ad) { e.preventDefault(); pickSection(+ad.dataset.addat); return; }
        const b = e.target.closest(".kbc-bar button"); if (b) { e.preventDefault(); act(b.dataset.a, b.closest("[data-w]") && b.closest(".kbc-bar").parentElement.dataset.w ? { t: "w", id: b.closest(".kbc-bar").parentElement.dataset.w } : { t: "s", id: b.closest("[data-s]").dataset.s }); return; }
        const w = e.target.closest("[data-w]"), s = e.target.closest("[data-s]");
        select(w ? { t: "w", id: w.dataset.w } : s ? { t: "s", id: s.dataset.s } : null);
      });
      d.addEventListener("mousedown", e => { if (e.target.closest('.kbc-bar button')) e.preventDefault(); });
      d.addEventListener("pointerdown", e => { const b = e.target.closest('.kbc-bar button[data-a="drag"]'); if (!b) return; e.preventDefault(); try { b.releasePointerCapture(e.pointerId); } catch (x) {} const host = b.closest(".kbc-bar").parentElement; const isW = !!host.dataset.w; const lbl = isW ? (W[findW(host.dataset.w).w.type] || {}).label : "Section"; startDrag(isW ? { kind: "w", id: host.dataset.w } : { kind: "s", id: host.dataset.s }, lbl, e, true); });
      d.addEventListener("input", e => {
        const n = e.target.closest("[data-ek]"); if (!n) return;
        const [id, k] = n.dataset.ek.split("|"); const f = findW(id);
        if (f) { if (k === "html") f.w.html = cleanRich(n.innerHTML); else f.w[k] = cut(n.textContent.replace(/\s+/g, " "), 400); }
        else { const s = findS(id); if (s && k === "head.title") s.head.title = cut(n.textContent.replace(/\s+/g, " "), 120); }
        changed(); if (st.sel && st.sel.id === id) inspectorSoft();
      });
      d.addEventListener("focusout", e => { const n = e.target.closest('[data-ek$="|html"]'); if (n) { const f = findW(n.dataset.ek.split("|")[0]); if (f) n.innerHTML = cleanRich(f.w.html); } });
      d.addEventListener("paste", e => { const n = e.target.closest("[data-ek]"); if (!n) return; e.preventDefault(); const t = (e.clipboardData || window.clipboardData).getData("text/plain"); d.execCommand("insertText", false, t); });
      d.addEventListener("keydown", keys);
    }

    // ---------- actions ----------
    function act(a, target) {
      const p = cur(); if (!p) return;
      if (target.t === "s") {
        const i = p.sections.findIndex(s => s.id === target.id); if (i < 0) return; const s = p.sections[i];
        if (a === "up" && i > 0) [p.sections[i - 1], p.sections[i]] = [p.sections[i], p.sections[i - 1]];
        else if (a === "down" && i < p.sections.length - 1) [p.sections[i + 1], p.sections[i]] = [p.sections[i], p.sections[i + 1]];
        else if (a === "dup" && s.type !== "locked") { const c = reid(clone(s)); p.sections.splice(i + 1, 0, c); target = { t: "s", id: c.id }; }
        else if (a === "hide") s.off = !s.off;
        else if (a === "del") { if (s.type === "locked") { toast("Built in parts can be hidden, not deleted"); return; } p.sections.splice(i, 1); target = null; toast("Section deleted. Press undo to bring it back."); }
        else return;
      } else {
        const f = findW(target.id); if (!f) return;
        if (a === "wup" && f.i > 0) [f.c[f.i - 1], f.c[f.i]] = [f.c[f.i], f.c[f.i - 1]];
        else if (a === "wdown" && f.i < f.c.length - 1) [f.c[f.i + 1], f.c[f.i]] = [f.c[f.i], f.c[f.i + 1]];
        else if (a === "wdup") { const c = reid(clone(f.w)); f.c.splice(f.i + 1, 0, c); target = { t: "w", id: c.id }; }
        else if (a === "wdel") { f.c.splice(f.i, 1); target = { t: "s", id: f.s.id }; }
        else return;
      }
      st.sel = target; changed(true); full();
    }
    function reid(o) { if (o && typeof o === "object") { if (o.id && (o.type === "section" || W[o.type] || String(o.type).startsWith("site:"))) o.id = uid(); Object.values(o).forEach(reid); } return o; }
    function select(sel) { st.sel = sel; markSel(); inspector(); if (st.tab === "layers") side(); if (sel) app.classList.add("pi"); }

    function insertSection(tplKey, at) {
      const p = cur(); if (!p) return; const s = TPL[tplKey].make();
      let i = at != null ? at : (() => { if (!st.sel) return p.sections.length; const id = st.sel.t === "s" ? st.sel.id : (findW(st.sel.id) || {}).s && findW(st.sel.id).s.id; const k = p.sections.findIndex(x => x.id === id); return k < 0 ? p.sections.length : k + 1; })();
      p.sections.splice(i, 0, s); st.sel = { t: "s", id: s.id }; changed(true); full(); scrollToSel();
    }
    function insertWidget(type, target) {
      const p = cur(); if (!p) return;
      const w = type.startsWith("site:") ? Object.assign({ id: uid(), type }, ((cfg.widgets || {})[type.slice(5)] || {}).def ? cfg.widgets[type.slice(5)].def() : {}) : mkW(type);
      if (target) { target.col.splice(target.i, 0, w); }
      else if (st.sel && st.sel.t === "w") { const f = findW(st.sel.id); f.c.splice(f.i + 1, 0, w); }
      else if (st.sel && st.sel.t === "s" && findS(st.sel.id) && findS(st.sel.id).type === "section") findS(st.sel.id).cols[0].push(w);
      else { const s = mkS("1", [[w]]); p.sections.push(s); }
      st.sel = { t: "w", id: w.id }; changed(true); full(); scrollToSel();
    }
    function scrollToSel() { setTimeout(() => { const d = frameDoc(); const n = d && st.sel && d.querySelector(st.sel.t === "s" ? `[data-s="${st.sel.id}"]` : `[data-w="${st.sel.id}"]`); if (n) n.scrollIntoView({ block: "center", behavior: "smooth" }); }, 180); }

    // ---------- drag and drop (mouse and touch, across the preview frame) ----------
    let drag = null;
    function startDrag(payload, label, e, fromFrame) {
      const g = document.createElement("div"); g.className = "kbx-ghost"; g.textContent = label; document.body.appendChild(g);
      drag = { payload, g, ind: null, target: null, moved: false, sx: e.clientX, sy: e.clientY, fromFrame };
      frame.style.pointerEvents = "none"; app.classList.add("dragging"); try { window.getSelection().removeAllRanges(); frameDoc().getSelection().removeAllRanges(); } catch (x) {}
      const r = frame.getBoundingClientRect(); const pos = fromFrame ? { x: e.clientX + r.left, y: e.clientY + r.top } : { x: e.clientX, y: e.clientY };
      g.style.left = pos.x + "px"; g.style.top = pos.y + "px";
      window.addEventListener("pointermove", onMove); window.addEventListener("pointerup", onUp, { once: true }); window.addEventListener("pointercancel", onUp, { once: true });
    }
    function onMove(e) {
      if (!drag) return; drag.moved = true;
      drag.g.style.left = e.clientX + "px"; drag.g.style.top = e.clientY + "px";
      const r = frame.getBoundingClientRect(), d = frameDoc();
      if (drag.ind) { drag.ind.remove(); drag.ind = null; } drag.target = null;
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom || !d) return;
      const x = e.clientX - r.left, y = e.clientY - r.top;
      // auto scroll
      if (y < 50) d.scrollingElement.scrollTop -= 14; else if (y > r.height - 50) d.scrollingElement.scrollTop += 14;
      const el = d.elementFromPoint(x, y); const k = drag.payload.kind;
      const rootEl = d.getElementById("kbroot");
      const wantsCol = k === "w" || k === "nw";
      const col = wantsCol && el && el.closest(".kbc-col");
      if (col) {
        const items = $$(":scope > .kbc-w", col).filter(n => !(k === "w" && n.dataset.w === drag.payload.id));
        let i = items.findIndex(n => { const b = n.getBoundingClientRect(); return y < b.top + b.height / 2; }); if (i < 0) i = items.length;
        const ind = d.createElement("div"); ind.className = "kbc-drop";
        if (i < items.length) col.insertBefore(ind, items[i]); else col.appendChild(ind);
        drag.ind = ind; drag.target = { col: col, sid: col.closest("[data-s]").dataset.s, c: +col.dataset.c, before: items[i] ? items[i].dataset.w : null };
        return;
      }
      const secs = $$(":scope > [data-s]", rootEl).filter(n => !(k === "s" && n.dataset.s === drag.payload.id));
      let i = secs.findIndex(n => { const b = n.getBoundingClientRect(); return y < b.top + b.height / 2; }); if (i < 0) i = secs.length;
      const ind = d.createElement("div"); ind.className = "kbc-drop"; ind.style.margin = "0";
      if (i < secs.length) rootEl.insertBefore(ind, secs[i]); else rootEl.appendChild(ind);
      drag.ind = ind; drag.target = { sec: true, before: secs[i] ? secs[i].dataset.s : null };
    }
    function onUp() {
      window.removeEventListener("pointermove", onMove); frame.style.pointerEvents = ""; app.classList.remove("dragging");
      if (!drag) return; const { payload, target, g, ind, moved } = drag; g.remove(); if (ind) ind.remove(); drag = null;
      if (!moved) { if (payload.kind === "ns") insertSection(payload.tpl); else if (payload.kind === "nw") insertWidget(payload.type); return; }
      if (!target) return;
      const p = cur(), idxOf = id => id ? p.sections.findIndex(s => s.id === id) : p.sections.length;
      if (target.sec) {
        if (payload.kind === "ns") { insertSection(payload.tpl, idxOf(target.before)); return; }
        if (payload.kind === "s") { const i = p.sections.findIndex(s => s.id === payload.id); const [s] = p.sections.splice(i, 1); p.sections.splice(idxOf(target.before), 0, s); st.sel = { t: "s", id: s.id }; }
        if (payload.kind === "nw" || payload.kind === "w") {
          let w; if (payload.kind === "w") { const f = findW(payload.id); w = f.c.splice(f.i, 1)[0]; } else w = payload.type.startsWith("site:") ? Object.assign({ id: uid(), type: payload.type }, (cfg.widgets[payload.type.slice(5)].def || (() => ({})))()) : mkW(payload.type);
          const s = mkS("1", [[w]]); p.sections.splice(idxOf(target.before), 0, s); st.sel = { t: "w", id: w.id };
        }
      } else {
        const s = findS(target.sid); const col = s.cols[target.c];
        let w; if (payload.kind === "w") { const f = findW(payload.id); w = f.c.splice(f.i, 1)[0]; } else if (payload.kind === "nw") w = payload.type.startsWith("site:") ? Object.assign({ id: uid(), type: payload.type }, (cfg.widgets[payload.type.slice(5)].def || (() => ({})))()) : mkW(payload.type); else return;
        let i = target.before ? col.findIndex(x => x.id === target.before) : col.length; if (i < 0) i = col.length;
        col.splice(i, 0, w); st.sel = { t: "w", id: w.id };
      }
      changed(true); full();
    }

    // ---------- side panel ----------
    function side() {
      if (simple() && st.tab === "layers") st.tab = "add";
      $$(".kbx-tabs button", app).forEach(b => { b.classList.toggle("on", b.dataset.tab === st.tab); b.hidden = simple() && b.dataset.tab === "layers"; if (b.dataset.tab === "add") b.textContent = simple() ? "Sections" : "Add"; });
      if (st.tab === "pages") {
        pane.innerHTML = `<button class="kbx-btn pri" data-x="newpage" style="width:100%;margin-bottom:10px">+ New page</button><div class="kbx-h">Main pages</div><div class="kbx-pages">${st.pages.filter(p => p.builtin).map(pageRow).join("")}</div><div class="kbx-h">Your pages</div><div class="kbx-pages">${st.pages.filter(p => !p.builtin).map(pageRow).join("") || `<p class="kbx-empty" style="padding:10px">No extra pages yet. Create landing pages, events, offers and more.</p>`}</div><div class="kbx-h">Whole site</div><button class="kbx-btn" data-x="siteset" style="width:100%">Google and site settings</button>`;
      } else if (st.tab === "add") {
        if (!cur()) { pane.innerHTML = `<p class="kbx-empty">Open a page first.</p>`; return; }
        if (simple()) {
          pane.innerHTML = `<div class="kbx-tip"><b>How to edit</b><ol><li>Click any words on the page and type.</li><li>Click a photo to change it on the right.</li><li>Use <b>+ Add a section here</b> on the page, or pick one below to add it at the end.</li><li>Press <b>Publish</b> when you are happy.</li></ol></div><div class="kbx-h">Add a section</div><div class="kbx-lib">${SIMPLE_TPL.map(k => `<div class="kbx-li" data-ns="${k}">${ico(k)}${esc(TPL[k].label)}</div>`).join("")}</div>`;
          return;
        }
        const sw = Object.entries(cfg.widgets || {});
        pane.innerHTML = `<div class="kbx-h">Sections</div><p style="margin:0 0 8px;color:var(--x-mute);font-size:12.5px">Click to add, or drag onto the page.</p><div class="kbx-lib">${Object.entries(TPL).map(([k, t]) => `<div class="kbx-li" data-ns="${k}">${ico(k)}${esc(t.label)}</div>`).join("")}</div><div class="kbx-h">Elements</div><div class="kbx-lib">${Object.entries(W).map(([k, t]) => `<div class="kbx-li" data-nw="${k}">${ico(k)}${esc(t.label)}</div>`).join("")}</div>${sw.length ? `<div class="kbx-h">${esc(cfg.siteName || "This site")} parts</div><div class="kbx-lib">${sw.map(([k, t]) => `<div class="kbx-li" data-nw="site:${esc(k)}">${ico("site")}${esc(t.label)}</div>`).join("")}</div>` : ""}`;
      } else {
        const p = cur(); if (!p) { pane.innerHTML = `<p class="kbx-empty">Open a page first.</p>`; return; }
        pane.innerHTML = `<p style="margin:0 0 8px;color:var(--x-mute);font-size:12.5px">Drag the dots onto the page to move. Click to select.</p><ul class="kbx-lay">${p.sections.map((s, i) => `<li class="${s.type === "locked" ? "lk" : ""}${s.off ? " off" : ""}${st.sel && st.sel.id === s.id ? " on" : ""}" data-ls="${esc(s.id)}"><b class="g" data-gs="${esc(s.id)}">⠿⠿</b><span>${esc(s.type === "locked" ? s.label : (s.head && s.head.title) || secName(s, i))}</span><button class="kbx-mini" data-lh="${esc(s.id)}" title="Hide or show">${s.off ? "Show" : "Hide"}</button></li>${(s.cols || []).flat().map(w => `<li class="w${w.off ? " off" : ""}${st.sel && st.sel.id === w.id ? " on" : ""}" data-lw="${esc(w.id)}"><b class="g" data-gw="${esc(w.id)}">⠿</b><span>${esc(wName(w))}</span></li>`).join("")}`).join("")}</ul>`;
      }
    }
    const secName = (s, i) => { const ws = (s.cols || []).flat(); const h = ws.find(w => w.type === "heading"); return h ? h.text : `Section ${i + 1}`; };
    const wName = w => { const d = W[w.type]; if (d) return d.label + ": " + cut(String((d.title && d.title(w)) || "").trim(), 40); const sw = (cfg.widgets || {})[w.type.slice(5)]; return sw ? sw.label : w.type; };
    function pageRow(p) { return `<div class="kbx-pr${cur() && cur().id === p.id ? " on" : ""}" data-pg="${esc(p.id)}"><div><b>${esc(p.title || "Untitled")}</b><small>/${esc(p.builtin ? p.path.replace(/^\//, "") : p.slug)}</small></div>${p.hasDraft ? `<span class="kbx-badge d">Draft</span>` : ""}${p.builtin ? "" : p.live ? `<span class="kbx-badge p">Live</span>` : ""}${p.seo && p.seo.hide ? `<span class="kbx-badge">Hidden</span>` : ""}</div>`; }

    // ---------- inspector ----------
    function field(f, obj, path) {
      const v = obj[f.k], id = "f" + uid(), dp = `data-p="${esc(path + f.k)}"`;
      const cnt = f.max ? `<span class="cnt${String(v || "").length > f.max ? " over" : ""}">${String(v || "").replace(/<[^>]+>/g, "").length}/${f.max}</span>` : "";
      const lab = `<label for="${id}">${esc(f.label)}${f.req ? " *" : ""}${cnt}</label>`;
      if (f.t === "text" || f.t === "url") return `<div class="kbx-f">${lab}<input id="${id}" type="${f.t === "url" ? "url" : "text"}" ${dp} value="${esc(v)}" maxlength="${f.max || 500}">${f.hint ? `<small style="color:var(--x-mute)">${esc(f.hint)}</small>` : ""}</div>`;
      if (f.t === "textarea") return `<div class="kbx-f">${lab}<textarea id="${id}" ${dp} maxlength="${f.max || 2000}">${esc(v)}</textarea></div>`;
      if (f.t === "rich") return `<div class="kbx-f"><div class="lb">${esc(f.label)}${cnt}</div><div class="rtb"><button data-cmd="bold" title="Bold"><b>B</b></button><button data-cmd="italic" title="Italic"><i>I</i></button><button data-cmd="insertUnorderedList" title="List">•</button><button data-cmd="link" title="Link">🔗</button><button data-cmd="unlink" title="Remove link">⨯</button></div><div class="rich" contenteditable="true" ${dp}>${cleanRich(v)}</div></div>`;
      if (f.t === "seg") return `<div class="kbx-f"><div class="lb">${esc(f.label)}</div><div class="kbx-seg">${f.opts.map(([k, l]) => `<button ${dp} data-v="${esc(k)}" class="${String(v) === String(k) ? "on" : ""}">${esc(l)}</button>`).join("")}</div></div>`;
      if (f.t === "toggle") return `<label class="kbx-tog"><input type="checkbox" ${dp} ${v ? "checked" : ""}>${esc(f.label)}</label>`;
      if (f.t === "link") { const L = (cfg.links ? cfg.links() : []).concat(st.pages.filter(p => !p.builtin && p.live).map(p => ({ label: p.title, href: "/" + p.slug }))); const inList = L.some(l => l.href === v); return `<div class="kbx-f">${lab}<select ${dp} data-link="1"><option value="">Choose a page…</option>${L.map(l => `<option value="${esc(l.href)}" ${l.href === v ? "selected" : ""}>${esc(l.label)}</option>`).join("")}<option value="__custom" ${v && !inList ? "selected" : ""}>Another address…</option></select>${v && !inList ? `<input type="url" ${dp} value="${esc(v)}" placeholder="https://… or /page">` : ""}${v && !safeUrl(v) ? `<small style="color:#c0392b">This link is not allowed. Use https://, a page, tel: or mailto:</small>` : ""}</div>`; }
      if (f.t === "image") return `<div class="kbx-f"><div class="lb">${esc(f.label)}</div><div class="kbx-imgp"><img src="${esc(v ? (cfg.imageUrl(v) || PH) : PH)}" alt=""><div style="display:flex;gap:6px"><label class="kbx-btn" style="flex:1;text-align:center">${v ? "Replace" : "Upload"}<input type="file" accept="image/*" ${dp} hidden></label>${v ? `<button class="kbx-btn red" ${dp} data-clear="1">Remove</button>` : ""}</div></div></div>`;
      if (f.t === "rep") { const items = v || []; return `<div class="kbx-f"><div class="lb">${esc(f.label)} <span class="cnt">${items.length}/${f.max}</span></div><div class="kbx-rep">${items.map((it, i) => `<div class="kbx-ri"><div class="rh"><span>${i + 1}. ${esc(cut(String(it[f.name] || "").replace(/<[^>]+>/g, ""), 40))}</span><button class="kbx-mini" data-rep="up" data-rp="${esc(path + f.k)}" data-ri="${i}" title="Move up">↑</button><button class="kbx-mini" data-rep="down" data-rp="${esc(path + f.k)}" data-ri="${i}" title="Move down">↓</button><button class="kbx-mini del" data-rep="del" data-rp="${esc(path + f.k)}" data-ri="${i}" title="Remove" ${items.length <= (f.min || 0) ? "disabled" : ""}>✕</button></div>${f.item.map(sf => field(sf, it, path + f.k + "." + i + ".")).join("")}</div>`).join("")}${items.length < f.max ? `<button class="kbx-btn" data-rep="add" data-rp="${esc(path + f.k)}">+ Add</button>` : ""}</div></div>`; }
      return "";
    }
    function common(o, path) { return `<div class="kbx-h">Show on</div>${field({ k: "hm", t: "toggle", label: "Hide on phones" }, o, path)}${field({ k: "hd", t: "toggle", label: "Hide on computers" }, o, path)}`; }
    function inspector() {
      const p = cur();
      if (!p) { insp.innerHTML = `<div class="kbx-empty">Pick a page to start editing.</div>`; return; }
      if (!st.sel) { insp.innerHTML = pageSettings(p); return; }
      if (st.sel.t === "s") {
        const s = findS(st.sel.id); if (!s) { st.sel = null; return inspector(); }
        if (s.type === "locked") { insp.innerHTML = `<div class="kbx-ih"><b>${esc(s.label)}</b><button class="kbx-mini" data-x="desel">✕</button></div><div class="kbx-ib"><p>This is a built in part of the site, so it is protected. You can move it up or down, or hide it.</p>${field({ k: "off", t: "toggle", label: "Hide this part" }, s, "S.")}<p style="color:var(--x-mute)">To change its words, close the builder, open the page and use Edit this page.</p></div>`; return; }
        if (simple()) {
          insp.innerHTML = `<div class="kbx-ih"><b>Section</b><button class="kbx-mini" data-x="desel" title="Back to page settings">✕</button></div><div class="kbx-ib"><p style="margin-top:0;color:var(--x-mute)">Click words or photos inside this section to change them. Use the arrows on the page to move it.</p>
          <div class="kbx-h">Section title</div>${field({ k: "title", t: "text", label: "Title", max: 90 }, s.head, "S.head.")}${field({ k: "intro", t: "textarea", label: "Intro", max: 300 }, s.head, "S.head.")}
          <div class="kbx-h">Background</div><div class="kbx-sw">${[["white", "#fff", "White"], ["soft", "var(--kb-soft,#f2f4fb)", "Light"], ["brand", "var(--kb-primary,#13277e)", "Brand colour"]].map(([k, c, t]) => `<button data-p="S.bg" data-v="${k}" class="${s.bg === k ? "on" : ""}" style="background:${c}" title="${t}"></button>`).join("")}</div>
          <div style="display:flex;gap:6px;margin-top:16px"><button class="kbx-btn" data-x="sup" style="flex:1">Move up</button><button class="kbx-btn" data-x="sdown" style="flex:1">Move down</button></div><div style="display:flex;gap:6px;margin-top:6px"><button class="kbx-btn" data-x="shide" style="flex:1">${s.off ? "Show" : "Hide"}</button><button class="kbx-btn red" data-x="sdel" style="flex:1">Delete</button></div></div>`;
          return;
        }
        insp.innerHTML = `<div class="kbx-ih"><b>Section</b><button class="kbx-mini" data-x="desel" title="Back to page settings">✕</button></div><div class="kbx-ib">
        <div class="kbx-f"><div class="lb">Columns</div><div class="kbx-seg">${LAYOUTS.map(([k, l]) => `<button data-p="S.layout" data-v="${k}" class="${s.layout === k ? "on" : ""}">${l}</button>`).join("")}</div></div>
        <div class="kbx-h">Section title</div>${field({ k: "kicker", t: "text", label: "Small label", max: 40 }, s.head, "S.head.")}${field({ k: "title", t: "text", label: "Title", max: 90 }, s.head, "S.head.")}${field({ k: "intro", t: "textarea", label: "Intro", max: 300 }, s.head, "S.head.")}
        <div class="kbx-h">Look</div><div class="kbx-f"><div class="lb">Background</div><div class="kbx-sw">${[["white", "#fff"], ["soft", "var(--kb-soft,#f2f4fb)"], ["brand", "var(--kb-primary,#13277e)"], ["accent", "var(--kb-accent,#f2b134)"]].map(([k, c]) => `<button data-p="S.bg" data-v="${k}" class="${s.bg === k ? "on" : ""}" style="background:${c}" title="${k}"></button>`).join("")}</div></div>
        ${field({ k: "pad", t: "seg", label: "Space above and below", opts: SEG([["s", "Small"], ["m", "Medium"], ["l", "Large"]]) }, s, "S.")}${field({ k: "width", t: "seg", label: "Width", opts: SEG([["narrow", "Narrow"], ["normal", "Normal"], ["full", "Full"]]) }, s, "S.")}${field({ k: "align", t: "seg", label: "Text", opts: SEG([["left", "Left"], ["center", "Centre"]]) }, s, "S.")}${field({ k: "vc", t: "toggle", label: "Line up columns in the middle" }, s, "S.")}
        ${common(s, "S.")}<div class="kbx-h">Advanced</div>${field({ k: "anchor", t: "text", label: "Jump link name (for #links)", max: 40 }, s, "S.")}</div>`;
        return;
      }
      const f = findW(st.sel.id); if (!f) { st.sel = null; return inspector(); }
      const d = W[f.w.type] || (cfg.widgets || {})[f.w.type.slice(5)] || { label: f.w.type, fields: [] };
      const fl = simple() ? (d.fields || []).filter(x => !["tag", "size", "ratio", "style", "cols"].includes(x.k)) : (d.fields || []);
      insp.innerHTML = `<div class="kbx-ih"><b>${esc(d.label)}</b><button class="kbx-mini" data-x="parent" title="Select its section">↰</button><button class="kbx-mini" data-x="desel">✕</button></div><div class="kbx-ib">${fl.map(x => field(x, f.w, "W.")).join("") || `<p style="color:var(--x-mute)">Nothing to set for this part.</p>`}${simple() ? "" : common(f.w, "W.")}</div>`;
    }
    function inspectorSoft() { $$("[data-p]", insp).forEach(n => { if (document.activeElement === n) return; }); }
    function pageSettings(p) {
      const seo = p.seo || (p.seo = {}), def = p.builtin ? ((cfg.builtins.find(b => b.id === p.id) || {}).seo || {}) : {};
      const t = seo.t || def.t || (p.title + " | " + (cfg.siteName || "")), dsc = seo.d || def.d || "", url = (cfg.siteUrl || location.origin) + (p.builtin ? p.path : "/" + (p.slug || ""));
      return `<div class="kbx-ih"><b>Page settings</b></div><div class="kbx-ib">
      ${p.builtin ? `<p style="margin-top:0;color:var(--x-mute)">This is a main page. Its built in parts are protected; add your own sections around them.</p>` : `${field({ k: "title", t: "text", label: "Page name", max: 80, req: 1 }, p, "P.")}<div class="kbx-f"><label>Page address</label><div style="display:flex;gap:6px;align-items:center"><span style="color:var(--x-mute)">/</span><input type="text" data-p="P.slug" value="${esc(p.slug || "")}" maxlength="60"><button class="kbx-mini" data-x="genslug" title="Make from the name">↻</button></div></div>${field({ k: "menu", t: "toggle", label: "Show in the menu" }, p, "P.")}`}
      <div class="kbx-h">Google</div><div class="kbx-snip"><span class="u">${esc(url)}</span><span class="tt">${esc(cut(t, 65))}${t.length > 65 ? "…" : ""}</span><span class="dd">${esc(cut(dsc, 160)) || "<i>Add a description so people know what this page is about.</i>"}</span></div><p style="color:var(--x-mute);font-size:12px;margin:6px 0 10px">How this page could look in Google.</p>
      ${field({ k: "t", t: "text", label: "Google title", max: 65 }, seo, "P.seo.")}${field({ k: "d", t: "textarea", label: "Google description", max: 160 }, seo, "P.seo.")}${field({ k: "hide", t: "toggle", label: "Hide this page from Google" }, seo, "P.seo.")}
      <div class="kbx-h">Versions</div><button class="kbx-btn" data-x="history" style="width:100%">Earlier versions</button>
      ${p.builtin ? "" : `<div class="kbx-h">Page</div><div style="display:flex;gap:6px"><button class="kbx-btn" data-x="duppage" style="flex:1">Duplicate</button><button class="kbx-btn red" data-x="delpage" style="flex:1">Delete</button></div>`}</div>`;
    }

    // ---------- binding inspector inputs ----------
    function setPath(path, val) {
      const [root, ...rest] = path.split("."); let o = root === "P" ? cur() : root === "S" ? findS(st.sel.id) : findW(st.sel.id).w;
      for (let i = 0; i < rest.length - 1; i++) { const k = rest[i]; if (o[k] == null) o[k] = {}; o = o[k]; }
      const k = rest[rest.length - 1];
      if (root === "S" && k === "layout") { const s = o, n = ncols(val), old = s.cols; const cols = Array.from({ length: n }, (_, i) => old[i] || []); if (old.length > n) old.slice(n).forEach(c => cols[n - 1].push(...c)); s.cols = cols; }
      o[k] = val;
    }
    const getPath = path => { const [root, ...rest] = path.split("."); let o = root === "P" ? cur() : root === "S" ? findS(st.sel.id) : findW(st.sel.id).w; for (const k of rest) { if (o == null) return; o = o[k]; } return o; };
    insp.addEventListener("input", e => {
      const n = e.target; const p = n.dataset.p; if (!p) return;
      if (n.classList.contains("rich")) setPath(p, cleanRich(n.innerHTML));
      else if (n.type === "checkbox") setPath(p, n.checked);
      else if (n.tagName === "SELECT") return;
      else if (n.type !== "file") setPath(p, n.value);
      const c = n.closest(".kbx-f") && n.closest(".kbx-f").querySelector(".cnt"); if (c && n.maxLength > 0) { const len = n.value.length; c.textContent = len + "/" + n.maxLength; }
      if (p.startsWith("P.")) { topbar(); if (p === "P.title" || p.startsWith("P.seo")) { const sn = $(".kbx-snip", insp); if (sn) { const tmp = document.createElement("div"); tmp.innerHTML = pageSettings(cur()); sn.replaceWith($(".kbx-snip", tmp)); } } side(); }
      changed(); repaint();
    });
    insp.addEventListener("change", async e => {
      const n = e.target, p = n.dataset.p; if (!p) return;
      if (n.type === "checkbox") { setPath(p, n.checked); changed(true); repaint(); if (p.startsWith("P.")) side(); return; }
      if (n.tagName === "SELECT" && n.dataset.link) { if (n.value === "__custom") { setPath(p, "https://"); } else setPath(p, n.value); changed(true); inspector(); repaint(); return; }
      if (n.type === "file" && n.files[0]) {
        const file = n.files[0]; if (!/^image\//.test(file.type)) { toast("Please choose an image file"); return; }
        if (file.size > 15e6) { toast("That image is too big. Use one under 15 MB."); return; }
        toast("Uploading…"); try { const ref = await store.upload(file); setPath(p, ref); changed(true); inspector(); paint(); toast("Image added"); } catch (err) { toast("Upload failed. Try a smaller image."); }
      }
      if (p === "P.slug") { n.value = KB.slugify(n.value); setPath(p, n.value); changed(true); }
    });
    insp.addEventListener("click", e => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.dataset.cmd) { e.preventDefault(); const ed = $(".rich", b.closest(".kbx-f")); ed.focus(); if (b.dataset.cmd === "link") { const u = prompt("Link address (https://… or /page)"); if (u && safeUrl(u)) document.execCommand("createLink", false, safeUrl(u)); else if (u) toast("That link is not allowed"); } else document.execCommand(b.dataset.cmd); setPath(ed.dataset.p, cleanRich(ed.innerHTML)); changed(); repaint(); return; }
      if (b.dataset.v != null && b.dataset.p) { setPath(b.dataset.p, b.dataset.v); changed(true); inspector(); repaint(); return; }
      if (b.dataset.clear) { setPath(b.dataset.p, ""); changed(true); inspector(); repaint(); return; }
      if (b.dataset.rep) {
        const arr = getPath(b.dataset.rp), i = +b.dataset.ri, def = repDef(b.dataset.rp);
        if (b.dataset.rep === "add") arr.push(def.newItem ? def.newItem() : {});
        else if (b.dataset.rep === "del") arr.splice(i, 1);
        else if (b.dataset.rep === "up" && i > 0) [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]];
        else if (b.dataset.rep === "down" && i < arr.length - 1) [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]];
        changed(true); inspector(); repaint(); return;
      }
    });
    function repDef(path) { const w = findW(st.sel.id).w, d = W[w.type] || (cfg.widgets || {})[w.type.slice(5)]; const k = path.split(".")[1]; return (d.fields || []).find(f => f.k === k) || {}; }

    // ---------- top bar and side actions ----------
    app.addEventListener("click", async e => {
      const b = e.target.closest("[data-x],[data-dev],[data-tab],[data-pg],[data-ns],[data-nw],[data-ls],[data-lw],[data-lh],[data-mode]"); if (!b) return;
      if (b.dataset.tab) { st.tab = b.dataset.tab; side(); return; }
      if (b.dataset.mode) { st.mode = b.dataset.mode; try { localStorage.setItem("kbMode", st.mode); } catch (e) {} app.classList.toggle("simple", simple()); if (simple() && st.tab === "layers") st.tab = "add"; if (simple() && st.sel && st.sel.t === "w") {} const d = frameDoc(); if (d) d.body.classList.toggle("kb-simple", simple()); full(); return; }
      if (b.dataset.addat != null) { pickSection(+b.dataset.addat); return; }
      if (b.dataset.dev) { st.dev = b.dataset.dev; frame.className = "kbx-frame" + (st.dev === "d" ? "" : " d-" + st.dev); topbar(); return; }
      if (b.dataset.pg) { await openPage(b.dataset.pg); return; }
      if (b.dataset.ns && !drag) return; if (b.dataset.nw && !drag) return; // handled by pointer up
      if (b.dataset.lh) { act("hide", { t: "s", id: b.dataset.lh }); return; }
      if (b.dataset.ls) { select({ t: "s", id: b.dataset.ls }); scrollToSel(); return; }
      if (b.dataset.lw) { select({ t: "w", id: b.dataset.lw }); scrollToSel(); return; }
      const x = b.dataset.x;
      if (x === "undo") undo(); else if (x === "redo") redo();
      else if (x === "close") close();
      else if (x === "draft") saveDraft();
      else if (x === "publish") publish();
      else if (x === "preview") { await saveDraft(true); window.open(cfg.previewUrl(cur()), "_blank", "noopener"); }
      else if (x === "desel") select(null);
      else if (x === "sup" || x === "sdown" || x === "shide" || x === "sdel") { const sid = st.sel && st.sel.t === "s" ? st.sel.id : null; if (!sid) return; if (x === "sdel" && !await confirmBox("Delete this section?", "You can undo this with the arrow at the top.", "Delete")) return; act({ sup: "up", sdown: "down", shide: "hide", sdel: "del" }[x], { t: "s", id: sid }); }
      else if (x === "parent") { const f = findW(st.sel.id); if (f) select({ t: "s", id: f.s.id }); }
      else if (x === "side") app.classList.toggle("ps");
      else if (x === "insp") app.classList.toggle("pi");
      else if (x === "newpage") newPage();
      else if (x === "siteset") siteSettings();
      else if (x === "genslug") { const p = cur(); p.slug = KB.slugify(p.title); changed(true); inspector(); topbar(); }
      else if (x === "history") history();
      else if (x === "duppage") { const p = reid(clone(cur())); p.id = "p" + uid(); p.title += " copy"; p.slug = KB.slugify(p.title); p.live = false; p.hasDraft = true; st.pages.push(p); await store.saveDraft(strip(p)); await openPage(p.id); toast("Page duplicated"); }
      else if (x === "delpage") { const p = cur(); if (!await confirmBox("Delete this page?", `“${p.title}” and its address /${p.slug} will stop working. You cannot undo this.`, "Delete page")) return; await store.remove(p.id); st.pages = st.pages.filter(q => q.id !== p.id); st.page = null; st.sel = null; st.undo = []; st.dirty = false; full(); toast("Page deleted"); }
    });
    // pointer down on library items and layer grips starts drag (click = insert)
    app.addEventListener("mousedown", e => { if (e.target.closest(".kbx-li,[data-gs],[data-gw]")) e.preventDefault(); });
    app.addEventListener("pointerdown", e => {
      const li = e.target.closest(".kbx-li"); const g = e.target.closest("[data-gs],[data-gw]");
      if (li && simple()) { e.preventDefault(); const k = li.dataset.ns; if (k) { const p = cur(); insertSection(k, p ? p.sections.length : 0); } return; }
      if (li) { e.preventDefault(); startDrag(li.dataset.ns ? { kind: "ns", tpl: li.dataset.ns } : { kind: "nw", type: li.dataset.nw }, li.textContent.trim(), e, false); }
      else if (g) { e.preventDefault(); startDrag(g.dataset.gs ? { kind: "s", id: g.dataset.gs } : { kind: "w", id: g.dataset.gw }, "Move", e, false); }
    });

    function keys(e) {
      const typing = e.target.closest && e.target.closest("input,textarea,select,[contenteditable]");
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "s") { e.preventDefault(); saveDraft(); return; }
      if (typing) return;
      if (mod && e.key.toLowerCase() === "z") { e.preventDefault(); e.shiftKey ? redo() : undo(); }
      else if (mod && e.key.toLowerCase() === "y") { e.preventDefault(); redo(); }
      else if ((e.key === "Delete" || e.key === "Backspace") && st.sel) { e.preventDefault(); act(st.sel.t === "s" ? "del" : "wdel", st.sel); }
      else if (e.key === "Escape") select(null);
    }
    document.addEventListener("keydown", keys);
    const beforeUnload = e => { if (st.dirty) { e.preventDefault(); e.returnValue = ""; } };
    window.addEventListener("beforeunload", beforeUnload);

    // ---------- modals ----------
    function modal(html) { const m = document.createElement("div"); m.className = "kbx-modal"; m.innerHTML = `<div role="dialog" aria-modal="true">${html}</div>`; app.appendChild(m); return m; }
    function confirmBox(title, body, ok, no) { return new Promise(res => { const m = modal(`<h3>${esc(title)}</h3><p>${esc(body)}</p><div style="display:flex;gap:8px;justify-content:flex-end"><button class="kbx-btn" data-n>${esc(no || "Cancel")}</button><button class="kbx-btn pri" data-y>${esc(ok)}</button></div>`); m.addEventListener("click", e => { if (e.target.closest("[data-y]")) { m.remove(); res(true); } else if (e.target.closest("[data-n]") || e.target === m) { m.remove(); res(false); } }); }); }
    function pickSection(at) {
      const keys = simple() ? SIMPLE_TPL : Object.keys(TPL);
      const m = modal(`<h3>Add a section</h3><p style="margin:0 0 12px;color:var(--x-mute)">Pick one. You can change the words and photos straight after.</p><div class="kbx-lib">${keys.map(k => `<button class="kbx-li" data-pick="${k}" style="cursor:pointer">${ico(k)}${esc(TPL[k].label)}</button>`).join("")}</div><div style="display:flex;justify-content:flex-end;margin-top:12px"><button class="kbx-btn" data-n>Cancel</button></div>`);
      m.addEventListener("click", e => { const k = e.target.closest("[data-pick]"); if (k) { m.remove(); insertSection(k.dataset.pick, at); return; } if (e.target.closest("[data-n]") || e.target === m) m.remove(); });
    }
    function newPage() {
      const m = modal(`<h3>New page</h3><div class="kbx-f"><label>Page name</label><input type="text" id="kbnT" maxlength="80" placeholder="For example Easter Holiday Club"></div><div class="kbx-f"><div class="lb">Start from</div><div class="kbx-pages">${Object.entries(PAGE_TPL).map(([k, t], i) => `<label class="kbx-pr"><input type="radio" name="kbtpl" value="${k}" ${i === 0 ? "checked" : ""}><div><b>${esc(t.label)}</b></div></label>`).join("")}</div></div><div style="display:flex;gap:8px;justify-content:flex-end"><button class="kbx-btn" data-n>Cancel</button><button class="kbx-btn pri" data-y>Create page</button></div>`);
      setTimeout(() => $("#kbnT", m).focus(), 30);
      m.addEventListener("click", async e => {
        if (e.target.closest("[data-n]") || e.target === m) { m.remove(); return; }
        if (!e.target.closest("[data-y]")) return;
        const title = $("#kbnT", m).value.trim(); if (!title) { $("#kbnT", m).focus(); return; }
        let slug = KB.slugify(title) || "page"; const taken = s => (cfg.reserved || []).includes(s) || st.pages.some(p => p.slug === s); let n = 2, base = slug; while (taken(slug)) slug = base + "-" + n++;
        const tpl = $('input[name="kbtpl"]:checked', m).value;
        const p = { id: "p" + uid(), title, slug, menu: false, seo: { t: "", d: "", hide: false }, sections: PAGE_TPL[tpl].sections(), builtin: false, live: false, hasDraft: true, v: 1 };
        const h1 = p.sections.flatMap(s => s.cols || []).flat().find(w => w.type === "heading"); if (h1) { h1.tag = "h1"; h1.text = title; }
        m.remove(); st.pages.push(p); await store.saveDraft(strip(p)); await openPage(p.id); toast("Page created as a draft");
      });
    }
    function siteSettings() {
      const s = st.settings;
      const m = modal(`<h3>Google and site settings</h3><div class="kbx-f"><label>Google Search Console code</label><input type="text" id="kbG" value="${esc(s.gsc || "")}" placeholder="Paste only the code from content=&quot;…&quot;" maxlength="120"><small style="color:var(--x-mute)">In Search Console choose the HTML tag method and paste the code inside content.</small></div><label class="kbx-tog"><input type="checkbox" id="kbH" ${s.hideAll ? "checked" : ""}>Hide the whole site from Google (use before launch)</label><p style="color:var(--x-mute)">Sitemap: <b>${esc((cfg.siteUrl || location.origin) + "/sitemap.xml")}</b></p><div style="display:flex;gap:8px;justify-content:flex-end"><button class="kbx-btn" data-n>Cancel</button><button class="kbx-btn pri" data-y>Save</button></div>`);
      m.addEventListener("click", async e => {
        if (e.target.closest("[data-n]") || e.target === m) { m.remove(); return; }
        if (!e.target.closest("[data-y]")) return;
        const g = $("#kbG", m).value.trim().replace(/^.*content="([^"]+)".*$/, "$1");
        if (g && !/^[\w-]{10,100}$/.test(g)) { toast("That code does not look right"); return; }
        st.settings = { gsc: g, hideAll: $("#kbH", m).checked }; await store.saveSettings(st.settings); m.remove(); toast("Settings saved");
      });
    }
    async function history() {
      const p = cur(); const list = await store.history(p.id).catch(() => []);
      const m = modal(`<h3>Earlier versions</h3>${list.length ? `<div class="kbx-hist">${list.map((h, i) => `<div><span>${esc(new Date(h.at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }))}${h.by ? " · " + esc(h.by) : ""}</span><button class="kbx-btn" data-r="${i}">Restore</button></div>`).join("")}</div>` : `<p>No published versions yet.</p>`}<div style="display:flex;justify-content:flex-end;margin-top:12px"><button class="kbx-btn" data-n>Close</button></div>`);
      m.addEventListener("click", e => {
        const r = e.target.closest("[data-r]"); if (r) { const v = clone(list[+r.dataset.r].page); st.page = Object.assign(v, { id: p.id, builtin: p.builtin, path: p.path, live: p.live }); changed(true); m.remove(); full(); toast("Version restored. Publish to make it live."); return; }
        if (e.target.closest("[data-n]") || e.target === m) m.remove();
      });
    }

    // ---------- open, save, publish ----------
    const strip = p => { const o = clone(p); delete o.hasDraft; delete o.live; return o; };
    async function openPage(id) {
      if (st.dirty && !await confirmBox("Save your changes first?", "You have changes on this page that are not saved.", "Save draft and continue", "Discard changes")) { /* discard */ }
      else if (st.dirty) await saveDraft(true);
      const p = st.pages.find(q => q.id === id); if (!p) return;
      st.page = clone(p); st.sel = null; st.undo = [JSON.stringify(st.page)]; st.redo = []; st.dirty = false;
      if (st.tab === "pages") st.tab = "add"; app.classList.remove("ps"); full();
      if (cfg.onOpenPage) cfg.onOpenPage(st.page);
    }
    async function saveDraft(quiet) {
      const p = cur(); if (!p) return;
      try { await store.saveDraft(strip(p)); st.dirty = false; const i = st.pages.findIndex(q => q.id === p.id); st.pages[i] = Object.assign(clone(p), { hasDraft: true, live: st.pages[i].live }); topbar(); side(); if (!quiet) toast("Draft saved. Not live yet."); }
      catch (e) { toast("Could not save. Check you are signed in."); }
    }
    async function publish() {
      const p = cur(); if (!p) return;
      const v = validate(p, cfg, st.pages);
      if (v.errors.length || v.warnings.length) {
        const ok = await new Promise(res => { const m = modal(`<h3>${v.errors.length ? "Fix these before publishing" : "Check these first"}</h3><ul class="kbx-issues">${v.errors.map(x => `<li class="e">${esc(x)}</li>`).join("")}${v.warnings.map(x => `<li class="w">${esc(x)}</li>`).join("")}</ul><div style="display:flex;gap:8px;justify-content:flex-end"><button class="kbx-btn" data-n>Back to editing</button>${v.errors.length ? "" : `<button class="kbx-btn pri" data-y>Publish anyway</button>`}</div>`); m.addEventListener("click", e => { if (e.target.closest("[data-y]")) { m.remove(); res(true); } else if (e.target.closest("[data-n]") || e.target === m) { m.remove(); res(false); } }); });
        if (!ok) return;
      }
      try { await store.publish(strip(p)); st.dirty = false; const i = st.pages.findIndex(q => q.id === p.id); st.pages[i] = Object.assign(clone(p), { hasDraft: false, live: true }); topbar(); side(); toast("Published. It is live now."); }
      catch (e) { toast("Could not publish. Check you are signed in as a manager."); }
    }
    async function close() {
      if (st.dirty && !await confirmBox("Leave without saving?", "Your latest changes are not saved.", "Leave")) return;
      document.removeEventListener("keydown", keys); window.removeEventListener("beforeunload", beforeUnload);
      app.remove(); document.documentElement.style.overflow = ""; if (cfg.onClose) cfg.onClose();
    }

    // ---------- go ----------
    app.classList.toggle("simple", simple()); topbar(); side(); inspector(); initFrame();
    try { await load(); } catch (e) { toast("Could not load pages. Check you are signed in as a manager."); }
    side();
    if (opts.pageId && st.pages.some(p => p.id === opts.pageId)) await openPage(opts.pageId); else full();
    KB.refresh = () => { paint(); inspector(); };
  };

  root.KimyaBuilder = KB;
})(window);
