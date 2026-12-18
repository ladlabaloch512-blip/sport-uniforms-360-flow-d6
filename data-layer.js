/* Sport Uniforms 360 storefront data layer (Stage 2 integration, v21).
 *
 * Contract (flow-d6/admin/README.md):
 *  - If localStorage "su360.storefront.override.v1" exists (written by the
 *    admin on every save, same schema as data/seed.json minus users /
 *    activityLog / quotes / newsletterSubscribers), the storefront renders
 *    from it: settings, hero, home sections, categories, products, sport
 *    tiles, reviews, blog, FAQ and page content. Draft products and hidden
 *    items are not shown. "idb:<id>" image refs resolve from the
 *    "su360-admin" IndexedDB "images" store on this origin.
 *  - With no override, nothing visual changes: the static seeded HTML is
 *    the fallback and stays fully visible without JavaScript.
 *  - Quote form, newsletter form and WhatsApp order intent append to
 *    localStorage "su360.submissions.v1" in preview mode. In production
 *    (window.SU360_PRODUCTION = { apiBase: "backend/api.php" } set by an
 *    inline script before this file) they POST to
 *    api.php?action=quote / ?action=newsletter instead.
 *  - Production content (v22): with SU360_PRODUCTION set, every page load
 *    also fetches GET api.php?action=store in the background and caches
 *    the public document as the override above. The current page never
 *    re-renders mid-load (the static HTML / previous cache stays fully
 *    visible, slider and forms keep their bindings); the next page the
 *    visitor opens renders the fresh admin content. If the API is down
 *    or slow, nothing breaks: the static seeded HTML is the fallback.
 * This file loads BEFORE app.js so the slider, store search/sort, gallery,
 * tabs and FAQ animation bind to the re-rendered DOM. No libraries.
 */
(function () {
  "use strict";
  var OVERRIDE_KEY = "su360.storefront.override.v1";
  var SUBMISSIONS_KEY = "su360.submissions.v1";
  var DEFAULT_WA = "https://wa.me/14067438678";
  var DEFAULT_PHONE = "+1 (406) 743-8678";
  var STATIC_CATS = ["retro-soccer", "modern-soccer-jerseys", "mens-polo-shirt",
    "hoodie-sweatshirt", "tracksuit", "basketball-uniforms",
    "volleyball-uniforms", "modern-soccer-kits", "top-notch-jerseys", "t-shirt"];
  var UNIFORM_CATS = ["retro-soccer", "modern-soccer-jerseys",
    "basketball-uniforms", "volleyball-uniforms", "modern-soccer-kits",
    "top-notch-jerseys"];
  var GRIP_FILE = "product-soccer-grip-socks.html";

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel));
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }
  /* No em dash anywhere in visible text (v32, Snow standing rule).
     Review name lines read "Coach Bilal Hussain, Youth Football".
     Applied to rendered review cards and swept over the whole page
     at the end, so saved database content can never bring an em
     dash back. The character is written as an escape so this file
     itself carries none. */
  var EM_DASH = /\s*\u2014\s*/g;
  function noEmDash(s) {
    return String(s == null ? "" : s)
      .replace(EM_DASH, ", ").replace(/,\s*,/g, ",")
      .replace(/^\s*,\s*/, "");
  }
  function stripEmDashes() {
    if (document.title && document.title.indexOf("\u2014") !== -1) {
      document.title = noEmDash(document.title);
    }
    if (!document.body) return;
    var walker = document.createTreeWalker(
      document.body, NodeFilter.SHOW_TEXT, null);
    var node, dead = [];
    while ((node = walker.nextNode())) {
      if (node.nodeValue.indexOf("\u2014") !== -1) dead.push(node);
    }
    dead.forEach(function (t) { t.nodeValue = noEmDash(t.nodeValue); });
    $$("[aria-label], [title], [alt], [placeholder]").forEach(
      function (el) {
        ["aria-label", "title", "alt", "placeholder"].forEach(
          function (attr) {
            var v = el.getAttribute(attr);
            if (v && v.indexOf("\u2014") !== -1) {
              el.setAttribute(attr, noEmDash(v));
            }
          });
      });
    var metaDesc = $('meta[name="description"]');
    if (metaDesc) {
      var mc = metaDesc.getAttribute("content") || "";
      if (mc.indexOf("\u2014") !== -1) {
        metaDesc.setAttribute("content", noEmDash(mc));
      }
    }
  }
  function sorted(list) {
    return (list || []).slice().sort(function (a, b) {
      return (a.sort || 0) - (b.sort || 0);
    });
  }
  function pageFile() {
    var p = location.pathname.split("/").pop();
    return p || "index.html";
  }
  function queryParam(name) {
    var m = new RegExp("[?&]" + name + "=([^&]+)").exec(location.search);
    return m ? decodeURIComponent(m[1]) : "";
  }

  var DOC = null;
  try {
    var raw = localStorage.getItem(OVERRIDE_KEY);
    if (raw) DOC = JSON.parse(raw);
  } catch (e) { DOC = null; }
  var S = (DOC && DOC.settings) || {};
  /* WhatsApp number: ONE field in Settings (v25). The display number
     is the single source of truth and the wa.me digits are derived
     from it, so editing that one field can never silently do
     nothing. whatsappNumber / whatsappLink stay in the saved data
     for back-compat, but a stale pair (display edited alone in an
     older save, or an old production row) loses to the display.
     An empty/invalid display (under 7 or over 15 digits) falls back
     to the saved digits, then the seeded default, so wa.me links
     are never broken. */
  function waDigits(v) {
    var d = String(v == null ? "" : v).replace(/\D/g, "");
    return (d.length >= 7 && d.length <= 15) ? d : "";
  }
  function formatPhone(digits) {
    var d = String(digits || "").replace(/\D/g, "");
    if (d.length === 11 && d.charAt(0) === "1") {
      return "+1 (" + d.slice(1, 4) + ") " + d.slice(4, 7) + "-" + d.slice(7);
    }
    return d ? "+" + d : DEFAULT_PHONE;
  }
  var WA_NUM = waDigits(S.whatsappDisplay) || waDigits(S.whatsappNumber) ||
    waDigits(String(S.whatsappLink || "").replace(/^https:\/\/wa\.me\//, ""));
  window.SU360_WA_LINK = WA_NUM ? "https://wa.me/" + WA_NUM : DEFAULT_WA;
  function waDisplay() {
    var disp = String(S.whatsappDisplay || "").trim();
    if (disp && waDigits(disp)) return disp;
    return WA_NUM ? formatPhone(WA_NUM) : DEFAULT_PHONE;
  }

  /* ---------- images (incl. idb: refs) ---------- */
  var idbPending = [];
  function imgAttrs(path, alt, lazy) {
    var a = ' alt="' + esc(alt || "") + '"' + (lazy ? ' loading="lazy"' : "");
    if (!path) return 'src=""' + a;
    if (String(path).indexOf("idb:") === 0) {
      return 'src="" data-idb-src="' + esc(String(path).slice(4)) + '"' + a;
    }
    return 'src="' + esc(path) + '"' + a;
  }
  function setImg(img, path, alt) {
    if (!img || !path) return;
    if (alt != null) img.alt = alt;
    if (String(path).indexOf("idb:") === 0) {
      img.setAttribute("data-idb-src", String(path).slice(4));
      idbPending.push(img);
    } else {
      img.removeAttribute("data-idb-src");
      img.src = path;
    }
  }
  function resolveIdbImages() {
    var imgs = $$("img[data-idb-src]");
    if (!imgs.length || !window.indexedDB) return;
    var req = indexedDB.open("su360-admin");
    req.onsuccess = function () {
      var db = req.result;
      if (!db.objectStoreNames.contains("images")) return;
      var store = db.transaction("images", "readonly").objectStore("images");
      var keysReq = store.getAllKeys();
      var valsReq = store.getAll();
      valsReq.onsuccess = function () {
        var map = {};
        (keysReq.result || []).forEach(function (k, i) {
          map[k] = valsReq.result[i];
        });
        imgs.forEach(function (img) {
          var v = map[img.getAttribute("data-idb-src")];
          if (v) img.src = v;
        });
      };
    };
  }

  /* ---------- prices (below the picture, never on it) ---------- */
  function money(v) {
    var cur = S.currency || "USD";
    var sym = cur === "USD" ? "$" : cur + " ";
    return sym + Number(v).toLocaleString("en-US", {
      minimumFractionDigits: Number(v) % 1 ? 2 : 0,
      maximumFractionDigits: 2
    });
  }
  function priceOn() { return !!(DOC && S.priceDisplay); }
  function cardPriceHtml(p) {
    if (!priceOn() || p.price == null || p.price === "") return "";
    var html = '<span class="card-price">' + esc(money(p.price));
    if (p.comparePrice != null && Number(p.comparePrice) > Number(p.price)) {
      html += ' <s>' + esc(money(p.comparePrice)) + "</s>";
    }
    return html + "</span>";
  }

  /* ---------- product / category helpers ---------- */
  function publishedProducts() {
    return (DOC.products || []).filter(function (p) {
      return p.status !== "draft";
    });
  }
  function gridProducts(catSlug) {
    /* The grip socks product lives in the Home featured block and on its
       own page, not in the Retro Soccer grid (matches the static site). */
    var list = publishedProducts().filter(function (p) {
      return p.categorySlug === catSlug && p.file !== GRIP_FILE;
    });
    return list.sort(function (a, b) {
      var fa = a.featured ? 0 : 1, fb = b.featured ? 0 : 1;
      return fa - fb || (a.sort || 0) - (b.sort || 0);
    });
  }
  function categoryBySlug(slug) {
    return (DOC.categories || []).filter(function (c) {
      return c.slug === slug;
    })[0] || null;
  }
  function visibleCategories() {
    return sorted(DOC.categories).filter(function (c) {
      return c.visible !== false;
    });
  }
  function isStaticProductFile(file) {
    if (file === GRIP_FILE) return true;
    var m = /^product-(.+)-(\d\d)\.html$/.exec(file || "");
    return !!(m && STATIC_CATS.indexOf(m[1]) !== -1);
  }
  function productHref(p) {
    /* Products created/duplicated in the admin have no static page yet;
       they open through a static product page template that this layer
       re-renders from the override (?product=<slug>). */
    if (isStaticProductFile(p.file)) return p.file;
    var cat = categoryBySlug(p.categorySlug);
    var base = "product-retro-soccer-01.html";
    if (cat && STATIC_CATS.indexOf(cat.slug) !== -1) {
      var first = gridProducts(cat.slug).filter(function (x) {
        return isStaticProductFile(x.file);
      })[0];
      if (first) base = first.file;
    }
    return base + "?product=" + encodeURIComponent(p.slug);
  }
  function categoryHref(cat) {
    if (STATIC_CATS.indexOf(cat.slug) !== -1) {
      return "category-" + cat.slug + ".html";
    }
    return "category-retro-soccer.html?cat=" + encodeURIComponent(cat.slug);
  }
  function cardHtml(p) {
    var img = (p.images || [])[0] || "";
    return '<a class="ref-card" href="' + esc(productHref(p)) +
      '" data-product-file="' + esc(p.file) + '" data-title="' +
      esc(String(p.title || "").toLowerCase()) +
      '" aria-label="View sample design: ' + esc(p.title) + '">' +
      '<span class="ref-img"><img ' +
      imgAttrs(img, "Sample " + String(p.title || "").toLowerCase(), true) +
      "></span>" + cardPriceHtml(p) + "</a>";
  }
  function categoryCardHtml(cat) {
    var first = gridProducts(cat.slug)[0];
    var img = cat.image || (first && (first.images || [])[0]) || "";
    var count = gridProducts(cat.slug).length;
    return '<a class="ref-card" href="' + esc(categoryHref(cat)) +
      '" data-category-card="' + esc(cat.slug) + '">' +
      '<span class="ref-img"><img ' +
      imgAttrs(img, "Sample " + String(cat.title || "").toLowerCase() +
        " design", true) + "></span>" +
      '<span class="ref-body"><span class="ref-name" data-cat-name>' +
      esc(cat.title) + '</span><span class="ref-meta">' +
      '<span class="ref-price" data-cat-count>' + count +
      ' sample designs</span><span class="ref-arrow" aria-hidden="true">' +
      '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" ' +
      'stroke="currentColor" stroke-width="2.4" stroke-linecap="round" ' +
      'stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>' +
      "</span></span></span></a>";
  }

  /* ---------- settings: WhatsApp, announcement, SEO, logo, footer --- */
  function applySettings() {
    var wa = window.SU360_WA_LINK;
    var display = waDisplay();
    $$("a[href]").forEach(function (a) {
      var href = a.getAttribute("href") || "";
      if (href.indexOf("https://wa.me/") === 0) {
        var q = href.indexOf("?text=");
        a.setAttribute("href", wa + (q !== -1 ? href.slice(q) : ""));
      }
    });
    var ann = S.announcement || {};
    var topbar = $("[data-announcement]");
    if (topbar) {
      topbar.hidden = ann.enabled === false;
      var link = $("[data-ann-link]", topbar);
      if (link && ann.text) link.textContent = ann.text;
      if (link && ann.link) {
        link.setAttribute("href",
          ann.link.indexOf("https://wa.me/") === 0 ? wa : ann.link);
      }
      var sub = $("[data-ann-sub]", topbar);
      if (sub && ann.subtext != null) sub.textContent = ann.subtext;
    }
    if (S.seo) {
      if (pageFile() === "index.html" && S.seo.title) {
        document.title = S.seo.title;
      }
      var meta = $('meta[name="description"]');
      if (meta && S.seo.description) {
        meta.setAttribute("content", S.seo.description);
      }
    }
    if (S.logo) setImg($("[data-logo]"), S.logo);
    if (S.logoWhite) setImg($("[data-logo-white]"), S.logoWhite);
    if (S.brandName) {
      var word = $("[data-brand-word]");
      if (word) {
        var parts = S.brandName.trim().split(/\s+/);
        var last = parts.pop();
        word.innerHTML = esc(parts.join(" ")) +
          (parts.length ? " " : "") + "<strong>" + esc(last) + "</strong>";
      }
      var brand = $(".brand");
      if (brand) brand.setAttribute("aria-label", S.brandName);
    }
    var foot = (DOC.pages && DOC.pages.footer) || {};
    var setText = function (sel, val) {
      var el = $(sel);
      if (el && val != null && val !== "") el.textContent = val;
    };
    setText("[data-footer-about]", foot.aboutText);
    setText("[data-footer-contact]", foot.contactText);
    setText("[data-footer-samples]", foot.samplesLine);
    var credit = $("[data-credit]");
    if (credit) {
      /* Agency credit stays linked to ABIZ on every page (standing rule);
         the admin credit text applies, the link target does not change. */
      if (foot.creditText) credit.textContent = foot.creditText;
      credit.setAttribute("href", "https://abizglobalservices.com");
      credit.setAttribute("target", "_blank");
      credit.setAttribute("rel", "noopener");
    }
    /* Footer collections nav follows visible categories + counts. */
    var footCats = $("[data-footer-cats]");
    if (footCats) {
      footCats.innerHTML = visibleCategories().map(function (c) {
        return '<a href="' + esc(categoryHref(c)) + '">' +
          esc(c.title.replace(/ Collection$/, "")) + "</a>";
      }).join("");
    }
    /* Email + socials appear only when set in Settings (empty = hidden,
       exactly like the static site). */
    var socialBox = $("[data-socials]");
    if (socialBox) {
      var links = [];
      if (S.email) {
        links.push('<a href="mailto:' + esc(S.email) + '">' +
          esc(S.email) + "</a>");
      }
      ["facebook", "instagram", "tiktok", "youtube"].forEach(function (k) {
        var url = S.socials && S.socials[k];
        if (url) {
          links.push('<a href="' + esc(url) +
            '" target="_blank" rel="noopener">' +
            k.charAt(0).toUpperCase() + k.slice(1) + "</a>");
        }
      });
      socialBox.innerHTML = links.join("");
      socialBox.hidden = !links.length;
    }
    /* Every visible WhatsApp number follows Settings (v24 bug fix).
       Sweep ALL text nodes, not just leaf elements: Chat buttons and
       the footer number sit beside an SVG icon, so the old leaf-only
       pass skipped them. Runs last in applySettings so announcement /
       footer / page copy written above (which may still carry the old
       seeded number) is corrected too. Attributes that show the
       number (aria-label, title, meta description) follow as well. */
    if (display !== DEFAULT_PHONE) {
      var walker = document.createTreeWalker(
        document.body, NodeFilter.SHOW_TEXT, null);
      var node;
      while ((node = walker.nextNode())) {
        if (node.nodeValue.indexOf(DEFAULT_PHONE) !== -1) {
          node.nodeValue = node.nodeValue.split(DEFAULT_PHONE).join(display);
        }
      }
      $$("[aria-label], [title]").forEach(function (el) {
        ["aria-label", "title"].forEach(function (attr) {
          var v = el.getAttribute(attr);
          if (v && v.indexOf(DEFAULT_PHONE) !== -1) {
            el.setAttribute(attr, v.split(DEFAULT_PHONE).join(display));
          }
        });
      });
      var metaDesc = $('meta[name="description"]');
      if (metaDesc) {
        var mc = metaDesc.getAttribute("content") || "";
        if (mc.indexOf(DEFAULT_PHONE) !== -1) {
          metaDesc.setAttribute("content",
            mc.split(DEFAULT_PHONE).join(display));
        }
      }
    }
    /* No number inside any WhatsApp button (v28, Snow phone check).
       Button text is "Chat on WhatsApp" / "Talk to us on WhatsApp"
       only; the number stays in plain contact text outside buttons.
       Enforced here as well as in the static markup so saved
       announcement / CTA label text from the database can never put
       a number back inside a button. Links still follow Settings. */
    $$('a[href*="wa.me"]').forEach(function (a) {
      if (a.classList.contains("textlink")) return;
      /* v30: the floating WhatsApp button is ICON ONLY. The v28
         empty-text rule below appended "Chat on WhatsApp" into it,
         spilling white text over the green circle (Snow phone
         screenshot 2026-12-18). Strip any text nodes, keep the
         glyph and the aria-label, never add text. */
      if (a.classList.contains("float-wa")) {
        var fw = document.createTreeWalker(a, NodeFilter.SHOW_TEXT, null);
        var fn, fdead = [];
        while ((fn = fw.nextNode())) fdead.push(fn);
        fdead.forEach(function (t) { t.parentNode.removeChild(t); });
        if (!a.getAttribute("aria-label")) {
          a.setAttribute("aria-label", "Chat on WhatsApp");
        }
        return;
      }
      var label = a.getAttribute("aria-label");
      if (label) {
        a.setAttribute("aria-label", label
          .split(display).join("").split(DEFAULT_PHONE).join("")
          .replace(/\s+/g, " ").trim() || "Chat on WhatsApp");
      }
      var walker = document.createTreeWalker(a, NodeFilter.SHOW_TEXT, null);
      var node;
      while ((node = walker.nextNode())) {
        if (node.nodeValue.indexOf(display) !== -1 ||
            node.nodeValue.indexOf(DEFAULT_PHONE) !== -1) {
          node.nodeValue = node.nodeValue
            .split(display).join("").split(DEFAULT_PHONE).join("")
            .replace(/\s+/g, " ");
        }
      }
      var text = (a.textContent || "").replace(/\s+/g, " ").trim();
      if (text === "" || text === "WhatsApp") {
        a.appendChild(document.createTextNode("Chat on WhatsApp"));
      }
    });
    /* Media alt text from the library applies to matching pictures. */
    var altByPath = {};
    (DOC.media || []).forEach(function (m) {
      if (m.alt) altByPath[m.path] = m.alt;
    });
    $$("img[src]").forEach(function (img) {
      var src = img.getAttribute("src");
      if (altByPath[src]) img.alt = altByPath[src];
    });
  }

  /* ---------- hero ---------- */
  function applyHero() {
    var track = $("[data-hero-track]");
    if (!track) return;
    var slides = sorted(DOC.heroSlides).filter(function (s) {
      return s.visible !== false;
    });
    var hero = track.closest(".ref-hero");
    if (!slides.length) { if (hero) hero.hidden = true; return; }
    track.innerHTML = slides.map(function (s, i) {
      return '<article class="hero-slide"><div class="hero-copy">' +
        '<p class="hero-small">' + esc(s.eyebrow) + "</p><h2>" +
        esc(s.heading) + '</h2><p class="hero-sub">' + esc(s.subtext) +
        '</p><p class="hero-actions"><a class="hero-btn" href="' +
        esc(s.ctaHref || "collections.html") + '">' +
        esc(s.ctaLabel || "Shop Now") + "</a></p>" +
        (s.secondaryLabel
          ? '<p class="hero-size-row"><a class="hero-size" href="' +
            esc(s.secondaryHref || "size-guide.html") + '">' +
            esc(s.secondaryLabel) + "</a></p>"
          : "") +
        '</div><div class="hero-img"><img ' +
        imgAttrs(s.image, "Sample custom team garments in blue, black and white",
          i !== 0) + "></div></article>";
    }).join("");
    var dots = $("[data-hero-dots]");
    if (dots) {
      dots.innerHTML = slides.map(function (s, i) {
        return '<button type="button" class="hero-dot' +
          (i === 0 ? " act" : "") + '" data-hero-dot="' + i +
          '" aria-label="Go to hero slide ' + (i + 1) + '"></button>';
      }).join("");
    }
    var ctr = $("[data-hero-counter]");
    if (ctr) ctr.textContent = "1 / " + slides.length;
  }

  /* ---------- home sections ---------- */
  function reviewCardHtml(r) {
    var stars = "";
    var n = Math.max(0, Math.min(5, parseInt(r.rating, 10) || 5));
    for (var i = 0; i < n; i++) stars += "★";
    return '<article class="review-card"><p class="review-stars" ' +
      'aria-label="' + n + ' out of 5 stars">' + stars + "</p>" +
      (r.sample ? '<p class="review-sample">Sample</p>' : "") +
      "<h3>" + esc(noEmDash(r.title)) + "</h3><p>" +
      esc(noEmDash(r.text)) + "</p>" +
      '<p class="review-name">' + esc(noEmDash(r.name)) +
      "</p></article>";
  }
  function blogCardHtml(b) {
    var dateParts = String(b.dateLabel || "").split(/\s+/);
    var num = dateParts[0] || "";
    var rest = dateParts.slice(1).join(" ");
    return '<a class="blog-card" href="' + esc(b.href || "collections.html") +
      '"><span class="blog-img"><img ' +
      imgAttrs(b.image, "Sample guide article image", true) + "></span>" +
      '<span class="blog-meta"><span class="blog-date">' + esc(num) +
      (rest ? "<small>" + esc(rest) + "</small>" : "") + "</span>" +
      '<span class="blog-copy"><span class="blog-author">Author: ' +
      esc(b.author || S.brandName || "Sport Uniforms 360") + "</span>" +
      '<span class="blog-title">' + esc(b.title) + "</span>" +
      '<span class="blog-text">' + esc(b.excerpt || b.body) + "</span>" +
      '<span class="blog-read">Read the guide</span></span></span></a>';
  }
  function tileHtml(t) {
    return '<a class="sport-tile" href="' + esc(t.href) +
      '" data-sport-tile="' + esc(t.slug) + '">' +
      '<span class="sport-tile-img"><img ' +
      imgAttrs(t.image, t.name + " players in custom uniforms", true) +
      '></span><span class="sport-tile-name">' + esc(t.name) +
      "</span></a>";
  }
  function setSectionHead(el, sec) {
    var kicker = $("[data-sec-kicker]", el);
    if (kicker && sec.kicker != null) kicker.textContent = sec.kicker;
    var heading = $("[data-sec-heading]", el);
    if (heading && sec.heading) heading.textContent = sec.heading;
    var body = $("[data-sec-body]", el);
    if (body && sec.body) body.textContent = sec.body.split("\n")[0];
    var cta = $("[data-sec-cta]", el);
    if (cta && sec.ctaLabel) {
      /* View All buttons keep their live count (handled per section). */
      if (!cta.hasAttribute("data-viewall")) cta.textContent = sec.ctaLabel;
      if (sec.ctaHref && !cta.hasAttribute("data-viewall")) {
        cta.setAttribute("href", sec.ctaHref);
      }
    }
    var img = $("[data-sec-image]", el);
    if (img && sec.image) setImg(img, sec.image);
  }
  function applyHomeSection(el, sec) {
    el.hidden = sec.visible === false;
    if (el.hidden) return;
    setSectionHead(el, sec);
    if (sec.ground != null && sec.type === "collection") {
      el.classList.remove("ground-pale", "ground-dark");
      if (sec.ground) el.classList.add("ground-" + sec.ground);
    }
    var grid = $("[data-sec-grid]", el);
    if (sec.type === "collection" && grid) {
      var cat = categoryBySlug(sec.categorySlug);
      var prods = cat && cat.visible !== false
        ? gridProducts(sec.categorySlug) : [];
      var start = parseInt(sec.start, 10) || 0;
      var shown = parseInt(sec.cardsShown, 10) || 8;
      var picked = null;
      if (Array.isArray(sec.productIds) && sec.productIds.length) {
        var byId = {};
        prods.forEach(function (pr) { byId[pr.id] = pr; });
        picked = sec.productIds.map(function (id) { return byId[id]; })
          .filter(Boolean);
        if (!picked.length) picked = null;
      }
      grid.innerHTML = (picked || prods.slice(start, start + shown))
        .slice(0, shown).map(cardHtml).join("");
      var viewAll = $("[data-viewall]", el);
      if (viewAll && cat) {
        viewAll.setAttribute("href", categoryHref(cat));
        viewAll.textContent = (sec.ctaLabel || "View All") + " " + prods.length;
      }
      if (!prods.length) el.hidden = true;
    }
    if (sec.type === "sportTiles") {
      var tileGrid = $(".sport-tile-grid", el);
      if (tileGrid) {
        tileGrid.innerHTML = sorted(DOC.sportTiles).filter(function (t) {
          return t.visible !== false;
        }).slice(0, parseInt(sec.cardsShown, 10) || 6).map(tileHtml).join("");
      }
    }
    if (sec.type === "trust") {
      var trustIn = $(".trust-in", el);
      var items = String(sec.body || "").split("|").map(function (x) {
        return x.trim();
      }).filter(Boolean);
      if (trustIn && items.length) {
        trustIn.innerHTML = items.map(function (t) {
          return '<p><span class="trust-full">' + esc(t) + '</span><span class="trust-short">' + esc(t) + "</span></p>";
        }).join("");
      }
    }
    if (sec.type === "why") {
      var list = $(".why-checks", el);
      var lines = String(sec.body || "").split("\n").filter(Boolean);
      if (list && lines.length) {
        var ctaLi = $(".why-cta", list);
        list.innerHTML = lines.slice(0, parseInt(sec.cardsShown, 10) || lines.length)
          .map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("");
        if (ctaLi) list.appendChild(ctaLi);
        var ctaA = $(".why-cta a", el);
        if (ctaA && sec.ctaLabel) ctaA.textContent = sec.ctaLabel;
        if (ctaA && sec.ctaHref) ctaA.setAttribute("href", sec.ctaHref);
      }
    }
    if (sec.type === "featured" || sec.type === "promo") {
      var lines2 = String(sec.body || "").split("\n").filter(Boolean);
      var txtBox = $(".ref-feat-txt", el) || $(".ref-polo-txt", el);
      if (txtBox && lines2.length) {
        var h3 = $("h3", txtBox);
        var intro = $(".ref-polo-intro", txtBox);
        var paras = $$("p", txtBox).filter(function (p) {
          return !p.querySelector("a.btn-solid");
        });
        if (sec.type === "featured") {
          if (h3 && lines2[0]) h3.textContent = lines2[0];
          var priceLine = $(".ref-feat-price", txtBox);
          var grip = (DOC.products || []).filter(function (p) {
            return p.file === GRIP_FILE;
          })[0];
          if (priceLine) {
            priceLine.textContent = priceOn() && grip && grip.price != null
              ? money(grip.price) + " - " + (S.priceNote || "")
              : (lines2[1] || priceLine.textContent);
          }
          var specP = paras.filter(function (p) {
            return !p.classList.contains("ref-feat-price");
          })[0];
          if (specP && lines2[2]) specP.textContent = lines2[2];
        } else {
          if (intro && lines2[0]) intro.textContent = lines2[0];
          if (paras.length && lines2[1]) {
            paras[paras.length - 1].textContent = lines2[1];
          }
        }
      }
      var thumbs = $(".ref-feat-thumbs", el);
      var gripP = (DOC.products || []).filter(function (p) {
        return p.file === GRIP_FILE;
      })[0];
      if (thumbs && gripP && (gripP.images || []).length > 1) {
        thumbs.innerHTML = gripP.images.slice(1, 4).map(function (im) {
          return "<img " + imgAttrs(im, "Sample grip socks colourway", true) + ">";
        }).join("");
      }
    }
    if (sec.type === "reviews") {
      var rGrid = $("[data-reviews-grid]", el);
      if (rGrid) {
        rGrid.innerHTML = sorted(DOC.reviews).filter(function (r) {
          return r.visible !== false;
        }).slice(0, parseInt(sec.cardsShown, 10) || 6)
          .map(reviewCardHtml).join("");
      }
      /* v31: explanatory sample text block removed (Snow order);
         only the small Sample label on each card stays. Remove the
         element so saved database body text cannot resurrect it. */
      var summary = $(".reviews-summary", el);
      if (summary && summary.parentNode) {
        summary.parentNode.removeChild(summary);
      }
    }
    if (sec.type === "blog") {
      var bGrid = $("[data-blog-grid]", el);
      if (bGrid) {
        bGrid.innerHTML = sorted(DOC.blog).filter(function (b) {
          return b.visible !== false && b.status !== "draft";
        }).slice(0, parseInt(sec.cardsShown, 10) || 3)
          .map(blogCardHtml).join("");
      }
      var sub = $("[data-sec-body]", el);
      if (sub && sec.body) sub.textContent = sec.body;
    }
    if (sec.type === "newsletter") {
      var nBody = $("[data-sec-body]", el);
      if (nBody && sec.body) nBody.textContent = sec.body;
      var btn = $(".newsletter-form button", el);
      if (btn && sec.ctaLabel) btn.textContent = sec.ctaLabel;
    }
    if (sec.type === "need") {
      var needBody = $("[data-sec-body]", el);
      if (needBody && sec.body) {
        needBody.innerHTML = esc(sec.body).replace(/WhatsApp$/,
          '<a class="textlink" href="' + esc(window.SU360_WA_LINK) +
          '" target="_blank" rel="noopener">WhatsApp</a>');
      }
    }
  }
  function newSectionElement(sec) {
    var el = document.createElement("section");
    el.setAttribute("data-home-section", sec.id);
    if (sec.type === "collection") {
      el.className = "ref-collection" +
        (sec.ground ? " ground-" + sec.ground : "");
      el.innerHTML = '<div class="wrap"><div class="ref-col-head">' +
        '<div class="ref-col-title"><h2 data-sec-heading>' +
        esc(sec.heading) + '</h2></div></div><div class="home-grid" ' +
        'data-sec-grid></div><p class="viewall-row">' +
        '<a class="btn-solid home-viewall" data-sec-cta data-viewall href="#">' +
        "View All</a></p></div>";
    } else {
      el.className = "ref-need";
      el.innerHTML = '<div class="wrap ref-need-in"><div>' +
        '<h2 data-sec-heading>' + esc(sec.heading) + "</h2>" +
        '<p data-sec-body>' + esc(sec.body) + "</p></div>" +
        (sec.ctaLabel
          ? '<a class="btn-solid" data-sec-cta href="' +
            esc(sec.ctaHref || "contact.html") + '">' +
            esc(sec.ctaLabel) + "</a>"
          : "") + "</div>";
    }
    return el;
  }
  function applyHome() {
    if (!$("[data-hero-track]")) return;
    applyHero();
    var sections = sorted(DOC.homeSections);
    var footer = $("footer.footer");
    var byId = {};
    $$("[data-home-section]").forEach(function (el) {
      byId[el.getAttribute("data-home-section")] = el;
    });
    /* Sections deleted in the admin disappear; new ones are created. */
    Object.keys(byId).forEach(function (id) {
      if (!sections.some(function (s) { return s.id === id; })) {
        byId[id].hidden = true;
      }
    });
    sections.forEach(function (sec) {
      /* v31: trust strip never renders on mobile widths (empty dot
         pills, Snow phone 2026-12-18). Skip insertion entirely so
         the async data refresh cannot resurrect what app.js removed
         from the DOM. Desktop keeps the strip with its text. */
      if (sec.type === "trust" && window.innerWidth <= 760) {
        var dead = byId[sec.id];
        if (dead && dead.parentNode) dead.parentNode.removeChild(dead);
        return;
      }
      var el = byId[sec.id];
      if (!el) {
        el = newSectionElement(sec);
        byId[sec.id] = el;
      }
      applyHomeSection(el, sec);
      if (footer) footer.parentNode.insertBefore(el, footer);
    });
    /* Collection jump chips follow the collection sections. */
    var chips = $(".cat-chips");
    if (chips) {
      var cols = sections.filter(function (s) {
        return s.type === "collection" && s.visible !== false;
      });
      chips.innerHTML = cols.map(function (s) {
        var cat = categoryBySlug(s.categorySlug);
        var label = cat ? cat.title.replace(/ Collection$/, "") : s.heading;
        return '<a href="#' + esc(s.id) + '">' + esc(label) + "</a>";
      }).join("");
      var tilesEl = byId["sport-tiles"];
      if (tilesEl && tilesEl.parentNode) {
        tilesEl.parentNode.insertBefore(chips, tilesEl.nextSibling);
      }
    }
  }

  /* ---------- category / index pages ---------- */
  function applySidebar(activeFile) {
    var catsNav = $("[data-sidebar-cats]");
    if (catsNav) {
      catsNav.innerHTML = visibleCategories().map(function (c) {
        var href = categoryHref(c);
        return '<a href="' + esc(href) + '"' +
          (href === activeFile ? ' class="act"' : "") + ">" + esc(c.title) +
          " <span>(" + gridProducts(c.slug).length + ")</span></a>";
      }).join("");
    }
    var tags = $("[data-sidebar-tags]");
    if (tags) {
      tags.innerHTML = visibleCategories().map(function (c) {
        return '<a class="tag-chip" href="' + esc(categoryHref(c)) + '">' +
          esc(c.title) + "</a>";
      }).join("");
    }
    var recent = $("[data-recent-grid]");
    if (recent) {
      var picks = [];
      ["retro-soccer", "mens-polo-shirt", "basketball-uniforms"]
        .forEach(function (slug) {
          var p = gridProducts(slug)[0];
          if (p) picks.push(p);
        });
      recent.innerHTML = picks.map(function (p) {
        return '<a class="recent-row" href="' + esc(productHref(p)) +
          '" data-product-file="' + esc(p.file) +
          '" aria-label="View sample design: ' + esc(p.title) + '"><img ' +
          imgAttrs((p.images || [])[0],
            "Sample " + String(p.title || "").toLowerCase(), true) +
          "></a>";
      }).join("");
    }
  }
  function applyCategoryPage() {
    var wrap = $("[data-category-page]");
    if (!wrap) return;
    var slug = queryParam("cat") || wrap.getAttribute("data-category-page");
    var cat = categoryBySlug(slug);
    applySidebar(cat ? categoryHref(cat) : pageFile());
    if (!cat || cat.visible === false) {
      var grid0 = $("[data-store-grid]");
      if (grid0) grid0.innerHTML = "";
      var note0 = $("[data-cat-note]");
      if (note0) {
        note0.textContent = "This collection is not available right now. " +
          "Browse the other sample collections or ask on WhatsApp.";
      }
      return;
    }
    document.title = (S.brandName || "Sport Uniforms 360") +
      " - Showcase Store | " + cat.title;
    var band = $("[data-band-title]");
    if (band) band.textContent = cat.title;
    var crumbLast = $('[data-crumb="1"]');
    if (crumbLast) crumbLast.textContent = cat.title;
    var h1 = $("[data-cat-h1]");
    if (h1) h1.textContent = cat.title + " - Sample Products";
    var note = $("[data-cat-note]");
    if (note && cat.description) note.textContent = cat.description;
    var prods = gridProducts(cat.slug);
    var grid = $("[data-store-grid]");
    if (grid) grid.innerHTML = prods.map(cardHtml).join("");
    var showing = $("[data-showing]");
    if (showing) {
      showing.textContent = "Showing 1 - " + prods.length + " of " +
        prods.length + " sample products";
    }
  }
  function applyIndexPages() {
    var kind = document.body.getAttribute("data-index-page") ||
      ($("[data-index-page]") &&
       $("[data-index-page]").getAttribute("data-index-page"));
    var grid = $("[data-index-grid]");
    if (!grid) return;
    var pages = DOC.pages || {};
    if (kind === "collections") {
      grid.innerHTML = visibleCategories().map(categoryCardHtml).join("");
      var band = $("[data-band-title]");
      if (band && pages.collections) band.textContent = pages.collections.heading;
      var note = $("[data-index-note]");
      if (note && pages.collections) note.textContent = pages.collections.intro;
    } else if (kind === "uniforms") {
      grid.innerHTML = visibleCategories().filter(function (c) {
        return UNIFORM_CATS.indexOf(c.slug) !== -1;
      }).map(categoryCardHtml).join("");
      var band2 = $("[data-band-title]");
      if (band2 && pages.uniforms) band2.textContent = pages.uniforms.heading;
      var note2 = $("[data-index-note]");
      if (note2 && pages.uniforms) note2.textContent = pages.uniforms.intro;
      var sportLinks = $("[data-uniform-sports]");
      if (sportLinks) {
        sportLinks.innerHTML = sorted(DOC.sportTiles).filter(function (t) {
          return t.visible !== false;
        }).map(function (t) {
          return '<a class="tag-chip" href="' + esc(t.href) + '">' +
            esc(t.name) + " Uniforms</a>";
        }).join("");
      }
    }
  }

  /* ---------- product page ---------- */
  function applyProductPage() {
    var box = $("[data-product]");
    if (!box) return;
    var slugParam = queryParam("product");
    var file = pageFile();
    var prod = (DOC.products || []).filter(function (p) {
      return slugParam ? p.slug === slugParam : p.file === file;
    })[0];
    var cat = prod ? categoryBySlug(prod.categorySlug) : null;
    if (!prod || prod.status === "draft" || (cat && cat.visible === false)) {
      var h1 = $("[data-prod-title]");
      if (h1) h1.textContent = "Sample design not available";
      var desc = $("[data-prod-short]");
      if (desc) {
        desc.textContent = "This sample design is not available right " +
          "now. Browse the collections or ask us on WhatsApp.";
      }
      $$(".buy-row, .product-info .btn-dark, [data-order-btn]").forEach(
        function (el) { el.hidden = true; });
      return;
    }
    document.title = (S.brandName || "Sport Uniforms 360") +
      " - Showcase Store | " + prod.title;
    box.setAttribute("data-title", prod.title);
    box.setAttribute("data-category", cat ? cat.title : prod.categorySlug);
    box.setAttribute("data-product-file", prod.file);
    var band = $("[data-band-title]");
    if (band) band.textContent = prod.title;
    var crumbCat = $('[data-crumb="1"]');
    if (crumbCat && cat) {
      crumbCat.textContent = cat.title;
      crumbCat.setAttribute("href", categoryHref(cat));
    }
    var crumbProd = $('[data-crumb="2"]');
    if (crumbProd) crumbProd.textContent = prod.title;
    var title = $("[data-prod-title]");
    if (title) title.textContent = prod.title;
    var price = $("[data-prod-price]");
    if (price) {
      price.textContent = priceOn() && prod.price != null
        ? money(prod.price) +
          (prod.comparePrice != null &&
           Number(prod.comparePrice) > Number(prod.price)
            ? " (was " + money(prod.comparePrice) + ")" : "")
        : (S.priceNote || "Price confirmed on WhatsApp");
    }
    var sample = $("[data-prod-sample]");
    if (sample) {
      sample.textContent = (prod.sample ? "Sample design" : "Design") +
        (cat ? " - " + cat.title : "");
      sample.hidden = false;
    }
    var short = $("[data-prod-short]");
    if (short && prod.shortDescription) {
      short.textContent = prod.shortDescription;
    }
    var images = (prod.images || []).filter(Boolean);
    var main = $("[data-gallery-main]");
    if (main && images.length) {
      setImg(main, images[0],
        "Sample " + String(prod.title).toLowerCase());
    }
    var thumbRow = $("[data-thumb-row]");
    if (thumbRow && images.length) {
      thumbRow.innerHTML = images.map(function (im, i) {
        var isIdb = String(im).indexOf("idb:") === 0;
        return '<button type="button" class="thumb' +
          (i === 0 ? " act" : "") + '" data-thumb="' +
          (isIdb ? "" : esc(im)) + '"' +
          (isIdb ? ' data-thumb-idb="' + esc(im.slice(4)) + '"' : "") +
          ' aria-label="View sample design image ' + (i + 1) + '"><img ' +
          imgAttrs(im, "", true) + "></button>";
      }).join("");
    }
    var sizeRow = $("[data-size-row]");
    if (sizeRow && (prod.sizes || []).length) {
      sizeRow.innerHTML = prod.sizes.map(function (s, i) {
        var act = s === "L" || (i === 0 && prod.sizes.indexOf("L") === -1);
        return '<button type="button" class="opt-btn' +
          (act ? " act" : "") + '" data-size="' + esc(s) +
          '" aria-pressed="' + (act ? "true" : "false") + '">' +
          esc(s) + "</button>";
      }).join("");
    }
    var colourRow = $("[data-colour-row]");
    if (colourRow && (prod.colours || []).length) {
      colourRow.innerHTML = prod.colours.map(function (c, i) {
        return '<button type="button" class="swatch' +
          (i === 0 ? " act" : "") + '" data-colour="' + esc(c.name) +
          '" aria-label="' + esc(c.name) + '" aria-pressed="' +
          (i === 0 ? "true" : "false") + '"><span style="background:' +
          esc(c.hex || "#0a5cad") + '"></span></button>';
      }).join("");
    }
    var descH = $("[data-prod-desc-title]");
    if (descH) descH.textContent = prod.title;
    var descP = $("[data-prod-desc]");
    if (descP && prod.description) descP.textContent = prod.description;
    var specs = $("[data-prod-specs]");
    if (specs && (prod.specs || []).length) {
      specs.innerHTML = prod.specs.map(function (s) {
        return "<li>" + esc(s) + "</li>";
      }).join("");
    }
    var related = $("[data-related-grid]");
    if (related) {
      related.innerHTML = gridProducts(prod.categorySlug)
        .filter(function (p) { return p.id !== prod.id; })
        .slice(0, 4).map(cardHtml).join("");
      var relHead = $("[data-related-note]");
      if (relHead && cat) {
        relHead.textContent = "More sample designs from " + cat.title + ".";
      }
    }
    var also = $("[data-also-grid]");
    if (also) {
      var cats = visibleCategories();
      var idx = cats.map(function (c) { return c.slug; })
        .indexOf(prod.categorySlug);
      var other = cats[(idx + 1) % cats.length] || cats[0];
      if (other) {
        also.innerHTML = gridProducts(other.slug).slice(0, 4)
          .map(cardHtml).join("");
        var alsoNote = $("[data-also-note]");
        if (alsoNote) {
          alsoNote.textContent = "Sample designs from " + other.title + ".";
        }
      }
    }
    var revGrid = $("[data-product-reviews]");
    if (revGrid) {
      revGrid.innerHTML = sorted(DOC.reviews).filter(function (r) {
        return r.visible !== false;
      }).slice(0, 3).map(reviewCardHtml).join("");
    }
  }

  /* ---------- inner pages (about / ordering / sizes / faq / contact /
     sports / catalogue / sport pages) ---------- */
  function sizeTableHtml(sg) {
    var cols = sg.columns || ["Size", "Chest (inches)", "Waist (inches)"];
    var head = cols.map(function (c) {
      return "<th>" + esc(c) + "</th>";
    }).join("");
    var rows = (sg.rows || []).map(function (r) {
      return "<tr>" + r.map(function (c) {
        return "<td>" + esc(c) + "</td>";
      }).join("") + "</tr>";
    }).join("");
    return '<div class="tablewrap"><table class="sizetable"><thead><tr>' +
      head + "</tr></thead><tbody>" + rows + "</tbody></table></div>" +
      '<p class="samples-note">' + esc(sg.note || "") + "</p>";
  }
  function applyPages() {
    var pages = DOC.pages || {};
    var file = pageFile();
    var tiles = sorted(DOC.sportTiles).filter(function (t) {
      return t.visible !== false;
    });
    if (file === "about.html" && pages.about) {
      var a = pages.about;
      var h = $("[data-page-heading]");
      if (h && a.heading) h.textContent = a.heading;
      var body = $("[data-about-body]");
      if (body && a.body) {
        body.innerHTML = a.body.split(/\n\s*\n/).map(function (p) {
          return "<p>" + esc(p.trim()) + "</p>";
        }).join("");
      }
      setImg($("[data-about-image]"), a.image);
      var cta = $("[data-about-cta]");
      if (cta && a.ctaLabel) cta.textContent = a.ctaLabel;
      /* v29 (Snow order): About Get a Quote always opens the quote
         form directly; saved page content must not rewrite it back
         to ordering.html (same enforcement as WhatsApp buttons). */
      if (cta) cta.setAttribute("href", "quote.html");
      var chips = $("[data-sport-chips]");
      if (chips) {
        chips.innerHTML = tiles.map(function (t) {
          return '<a class="tag-chip" href="' + esc(t.href) + '">' +
            esc(t.name) + " Uniforms</a>";
        }).join("");
      }
    }
    if (file === "ordering.html" && pages.ordering) {
      var o = pages.ordering;
      var oh = $("[data-page-heading]");
      if (oh && o.heading) oh.textContent = o.heading;
      var oi = $("[data-page-intro]");
      if (oi && o.intro) oi.textContent = o.intro;
      var steps = $("[data-ordering-steps]");
      if (steps && (o.steps || []).length) {
        steps.innerHTML = o.steps.map(function (s) {
          return '<div class="step" data-anim><p class="step-n">' +
            esc(s.number) + "</p><div><h3>" + esc(s.title) + "</h3><p>" +
            esc(s.text) + "</p></div></div>";
        }).join("");
      }
    }
    if (pages.sizeGuide) {
      $$("[data-size-guide]").forEach(function (box) {
        box.innerHTML = sizeTableHtml(pages.sizeGuide);
      });
      if (file === "size-guide.html") {
        var sh = $("[data-page-heading]");
        if (sh && pages.sizeGuide.heading) {
          sh.textContent = pages.sizeGuide.heading;
        }
      }
    }
    if (file === "faq.html") {
      var list = $("[data-faq-list]");
      if (list) {
        list.innerHTML = sorted(DOC.faq).filter(function (f) {
          return f.visible !== false;
        }).map(function (f) {
          return "<details data-hanim><summary>" + esc(f.question) +
            '</summary><div class="faq-body"><p>' + esc(f.answer) +
            "</p></div></details>";
        }).join("");
      }
    }
    if (file === "contact.html" && pages.contact) {
      var ch = $("[data-page-heading]");
      if (ch && pages.contact.heading) ch.textContent = pages.contact.heading;
      var cb = $("[data-contact-body]");
      if (cb && pages.contact.body) cb.textContent = pages.contact.body;
      var cchips = $("[data-sport-chips]");
      if (cchips) {
        cchips.innerHTML = tiles.map(function (t) {
          return '<a class="tag-chip" href="' + esc(t.href) + '">' +
            esc(t.name) + " Uniforms</a>";
        }).join("");
      }
    }
    if (file === "sports.html") {
      if (pages.sports) {
        var sph = $("[data-page-heading]");
        if (sph) sph.textContent = pages.sports.heading;
        var spi = $("[data-page-intro]");
        if (spi) spi.textContent = pages.sports.intro;
      }
      var rows = $("[data-sport-rows]");
      if (rows) {
        rows.innerHTML = tiles.map(function (t) {
          return '<article class="sportrow" data-anim data-sport-tile="' +
            esc(t.slug) + '"><a class="sr-img" href="' + esc(t.href) +
            '"><img ' + imgAttrs(t.image,
              t.name + " players in custom uniforms", true) + "></a>" +
            '<div class="sr-txt"><h3>Custom ' + esc(t.name) +
            ' Uniforms</h3><p class="sr-g">' + esc(t.garmentsLine) +
            "</p><p>Your team name, player names and numbers, your " +
            "colours and sizes, and artwork placed where you want it.</p>" +
            '<p class="sr-links"><a class="textlink" href="' + esc(t.href) +
            '">See ' + esc(t.name) + " Uniforms</a></p></div>" +
            '<a class="sr-wa" href="' + esc(window.SU360_WA_LINK) +
            '" target="_blank" rel="noopener">Ask on WhatsApp</a></article>';
        }).join("");
      }
    }
    if (file === "catalogue.html") {
      if (pages.catalogue) {
        var cah = $("[data-page-heading]");
        if (cah) cah.textContent = pages.catalogue.heading;
        var cai = $("[data-page-intro]");
        if (cai) cai.textContent = pages.catalogue.intro;
        var can = $("[data-page-note]");
        if (can) can.textContent = pages.catalogue.note;
      }
      var cards = $("[data-catalogue-grid]");
      if (cards) {
        cards.innerHTML = tiles.map(function (t) {
          return '<a class="catcard" href="' + esc(t.href) +
            '" data-anim data-sport-tile="' + esc(t.slug) + '">' +
            '<span class="pimg"><img ' +
            imgAttrs(t.image, t.name + " uniform sample photograph", true) +
            '></span><span class="pbody"><span class="ptag">Sample</span>' +
            '<span class="pname">' + esc(t.name) + "</span>" +
            '<span class="pline">' + esc(t.garmentsLine) + "</span>" +
            '<span class="viewline">View Samples</span></span></a>';
        }).join("");
      }
    }
    /* Individual sport pages follow their sport tile. */
    var tile = tiles.filter(function (t) { return t.href === file; })[0];
    var allTile = sorted(DOC.sportTiles).filter(function (t) {
      return t.href === file;
    })[0];
    if (allTile && $("[data-sport-page]")) {
      if (!tile) {
        var main = $("[data-sport-page]");
        if (main) main.hidden = true;
      } else {
        var sh1 = $("[data-page-heading]");
        if (sh1) sh1.textContent = "Custom " + tile.name + " Uniforms";
        var line = $("[data-sport-line]");
        if (line) line.textContent = tile.garmentsLine;
        var gh = $("[data-sport-garments-head]");
        if (gh) gh.textContent = tile.name + " Garments";
        var g = $("[data-sport-garments]");
        if (g) g.textContent = tile.garments;
        setImg($("[data-sport-image]"), tile.image,
          tile.name + " players in custom uniforms");
        var sizeHead = $("[data-size-heading]");
        if (sizeHead) sizeHead.textContent = tile.name + " Size Guide";
      }
    }
  }

  /* ---------- submissions (preview store / production POST) ---------- */
  function productionApi() {
    var cfg = window.SU360_PRODUCTION;
    return cfg && cfg.apiBase ? String(cfg.apiBase) : "";
  }
  function uid(prefix) {
    return prefix + "-" + Date.now().toString(36) + "-" +
      Math.random().toString(36).slice(2, 8);
  }
  function recordSubmission(kind, entry) {
    var api = productionApi();
    if (api) {
      try {
        fetch(api + "?action=" + kind, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(entry)
        }).catch(function () {});
      } catch (e) {}
      return;
    }
    try {
      var subs = JSON.parse(localStorage.getItem(SUBMISSIONS_KEY) || "{}");
      subs.quotes = subs.quotes || [];
      subs.newsletter = subs.newsletter || [];
      if (kind === "quote") subs.quotes.push(entry);
      else subs.newsletter.push(entry);
      localStorage.setItem(SUBMISSIONS_KEY, JSON.stringify(subs));
    } catch (e) {}
  }
  function bindForms() {
    $$("[data-quote-form]").forEach(function (form) {
      form.addEventListener("submit", function () {
        var get = function (name) {
          var el = form.elements[name];
          return el ? el.value.trim() : "";
        };
        /* Same validation as the form UI: an invalid submit is
           never saved to the Quote Inbox. */
        if (!get("name") || !get("sport")) return;
        if (!get("phone") && !get("email")) return;
        if (get("email") &&
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(get("email"))) return;
        if (get("qty") && !/^\d+$/.test(get("qty"))) return;
        recordSubmission("quote", {
          id: uid("quote"),
          name: get("name"), email: get("email"), phone: get("phone"),
          sport: get("sport"), garment: get("garment"),
          quantity: get("qty"), sizes: get("sizes"),
          colours: get("colours"),
          notes: get("notes"), status: "new",
          createdAt: new Date().toISOString()
        });
      });
    });
    $$("[data-newsletter-form]").forEach(function (form) {
      form.addEventListener("submit", function () {
        var el = form.elements.email;
        var email = el ? el.value.trim() : "";
        if (email) {
          recordSubmission("newsletter", {
            id: uid("sub"), email: email,
            createdAt: new Date().toISOString()
          });
        }
      });
    });
    var order = $("[data-order-btn]");
    if (order) {
      order.addEventListener("click", function () {
        var box = $("[data-product]");
        var sizeEl = box && $("[data-size-row] .act", box);
        var colourEl = box && $("[data-colour-row] .act", box);
        var qtyEl = $("[data-qty-input]");
        recordSubmission("quote", {
          id: uid("quote"),
          name: "WhatsApp order intent",
          email: "", phone: "",
          sport: box ? box.getAttribute("data-category") || "" : "",
          quantity: qtyEl ? qtyEl.value : "1",
          notes: "Order intent: " +
            (box ? box.getAttribute("data-title") : "") +
            ", Size: " + (sizeEl ? sizeEl.getAttribute("data-size") : "") +
            ", Colour: " +
            (colourEl ? colourEl.getAttribute("data-colour") : ""),
          status: "new",
          createdAt: new Date().toISOString()
        });
      });
    }
  }

  function refreshProductionCache() {
    var api = productionApi();
    if (!api || !window.fetch) return;
    try {
      fetch(api + "?action=store", { credentials: "same-origin" })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (data) {
          var doc = data && data.document;
          if (!doc || !doc.settings || !doc.products) return;
          try {
            localStorage.setItem(OVERRIDE_KEY, JSON.stringify(doc));
          } catch (e) {}
        })
        .catch(function () {});
    } catch (e) {}
  }

  bindForms();
  refreshProductionCache();
  if (DOC) {
    try {
      applySettings();
      applyHome();
      applyCategoryPage();
      applyIndexPages();
      applyProductPage();
      applyPages();
      /* WhatsApp hrefs created during re-render already use the current
         number; run the patch once more for any static leftovers. */
      applySettings();
    } catch (e) {
      if (window.console) console.error("SU360 data layer:", e);
    }
    resolveIdbImages();
  }
  /* Final sweep, with or without saved content: static fallback
     markup (for example product page review cards) is cleaned too. */
  try { stripEmDashes(); } catch (e) {}
  window.SU360_DATA_LAYER = { override: !!DOC, version: 32 };
})();
