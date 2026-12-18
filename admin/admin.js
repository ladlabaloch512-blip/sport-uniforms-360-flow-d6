/* Sport Uniforms 360 admin.
 * Preview mode: data in localStorage, uploaded images in IndexedDB,
 * seeded from ../data/seed.json. Every save also writes the public
 * storefront override document (see README.md for the key + schema).
 * API mode: same UI against the PHP backend (session + CSRF).
 */
(function () {
"use strict";
var CFG = window.SU360_ADMIN_CONFIG || { mode: "preview", seedUrl: "../data/seed.json" };
var LS_DATA = "su360.admin.data.v1";
var LS_OVERRIDE = "su360.storefront.override.v1";
var LS_SUBMISSIONS = "su360.submissions.v1";
var SS_SESSION = "su360.admin.session.v1";
var MAX_IMAGE_BYTES = 1500000;

var DATA = null;          // full admin document
var SESSION = null;       // {username, role, csrf}
var CURRENT = "dashboard";
var mediaCache = {};      // idb id -> data URL
var saveTimer = null;

/* ---------- helpers ---------- */
function $(sel, root) { return (root || document).querySelector(sel); }
function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}
function uid(prefix) {
  return (prefix || "id") + "-" + Date.now().toString(36) + "-" +
    Math.random().toString(36).slice(2, 8);
}
function slugify(s) {
  return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || uid("item");
}
function clone(o) { return JSON.parse(JSON.stringify(o)); }
function fmtDate(iso) {
  if (!iso) return "";
  var d = new Date(iso);
  return isNaN(d) ? String(iso) : d.toLocaleString();
}
function resolveImg(path) {
  if (!path) return "";
  if (path.indexOf("idb:") === 0) return mediaCache[path.slice(4)] || "";
  if (/^(https?:|data:|blob:|\/)/.test(path)) return path;
  return "../" + path.replace(/^\.\//, "");
}
function toast(msg, isErr) {
  var t = document.createElement("div");
  t.className = "toast" + (isErr ? " err" : "");
  t.textContent = msg;
  $("#toastRoot").appendChild(t);
  setTimeout(function () { t.remove(); }, 3400);
}
function confirmDialog(title, body, confirmLabel) {
  return new Promise(function (resolve) {
    var root = $("#modalRoot");
    root.innerHTML =
      '<div class="modal-scrim"><div class="modal confirm-modal" role="alertdialog" aria-modal="true">' +
      "<h2>" + esc(title) + "</h2><p class=\"modal-sub\">" + esc(body) + "</p>" +
      '<div class="modal-actions"><button type="button" class="btn btn-ghost" data-no>Cancel</button>' +
      '<button type="button" class="btn btn-danger" data-yes>' + esc(confirmLabel || "Delete") + "</button></div>" +
      "</div></div>";
    function done(v) { root.innerHTML = ""; resolve(v); }
    $("[data-no]", root).onclick = function () { done(false); };
    $("[data-yes]", root).onclick = function () { done(true); };
    $(".modal-scrim", root).addEventListener("click", function (e) {
      if (e.target === e.currentTarget) done(false);
    });
  });
}

/* SHA-256 (pure JS fallback so preview login also works where
   crypto.subtle is unavailable, e.g. plain http on a LAN address). */
function sha256hex(ascii) {
  function rr(v, a) { return (v >>> a) | (v << (32 - a)); }
  var maxWord = Math.pow(2, 32), i, j, result = "";
  var words = [], asciiBitLength = ascii.length * 8;
  var hash = sha256hex.h = sha256hex.h || [], k = sha256hex.k = sha256hex.k || [];
  var primeCounter = k.length, isComposite = {};
  for (var candidate = 2; primeCounter < 64; candidate++) {
    if (!isComposite[candidate]) {
      for (i = 0; i < 313; i += candidate) isComposite[i] = candidate;
      hash[primeCounter] = (Math.pow(candidate, 0.5) * maxWord) | 0;
      k[primeCounter++] = (Math.pow(candidate, 1 / 3) * maxWord) | 0;
    }
  }
  ascii += "\x80";
  while (ascii.length % 64 - 56) ascii += "\x00";
  for (i = 0; i < ascii.length; i++) {
    j = ascii.charCodeAt(i);
    if (j >> 8) return sha256hex(unescape(encodeURIComponent(arguments[0])));
    words[i >> 2] |= j << ((3 - i) % 4) * 8;
  }
  words[words.length] = (asciiBitLength / maxWord) | 0;
  words[words.length] = asciiBitLength;
  for (j = 0; j < words.length;) {
    var w = words.slice(j, j += 16), oldHash = hash;
    hash = hash.slice(0, 8);
    for (i = 0; i < 64; i++) {
      var w15 = w[i - 15], w2 = w[i - 2];
      var a = hash[0], e = hash[4];
      var temp1 = hash[7] +
        (rr(e, 6) ^ rr(e, 11) ^ rr(e, 25)) +
        ((e & hash[5]) ^ ((~e) & hash[6])) + k[i] +
        (w[i] = i < 16 ? w[i] : (w[i - 16] +
          (rr(w15, 7) ^ rr(w15, 18) ^ (w15 >>> 3)) + w[i - 7] +
          (rr(w2, 17) ^ rr(w2, 19) ^ (w2 >>> 10))) | 0);
      var temp2 = (rr(a, 2) ^ rr(a, 13) ^ rr(a, 22)) +
        ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
      hash = [(temp1 + temp2) | 0].concat(hash);
      hash[4] = (hash[4] + temp1) | 0;
    }
    for (i = 0; i < 8; i++) hash[i] = (hash[i] + oldHash[i]) | 0;
  }
  for (i = 0; i < 8; i++) {
    for (j = 3; j + 1; j--) {
      var b = (hash[i] >> (j * 8)) & 255;
      result += (b < 16 ? "0" : "") + b.toString(16);
    }
  }
  return result;
}
function passwordHash(salt, password) {
  return "sha256:" + sha256hex(salt + ":" + password);
}
function newSalt() {
  var a = new Uint8Array(16);
  (window.crypto || {}).getRandomValues ? crypto.getRandomValues(a) :
    a.forEach(function (_, i) { a[i] = Math.floor(Math.random() * 256); });
  return Array.prototype.map.call(a, function (b) {
    return (b < 16 ? "0" : "") + b.toString(16);
  }).join("");
}

/* ---------- IndexedDB for uploaded images ---------- */
var idbPromise = null;
function idb() {
  if (!idbPromise) {
    idbPromise = new Promise(function (resolve, reject) {
      var req = indexedDB.open("su360-admin", 1);
      req.onupgradeneeded = function () { req.result.createObjectStore("images"); };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }
  return idbPromise;
}
function idbPut(id, dataUrl) {
  mediaCache[id] = dataUrl;
  return idb().then(function (db) {
    return new Promise(function (resolve, reject) {
      var tx = db.transaction("images", "readwrite");
      tx.objectStore("images").put(dataUrl, id);
      tx.oncomplete = resolve;
      tx.onerror = function () { reject(tx.error); };
    });
  }).catch(function () { /* cache still holds it for this session */ });
}
function idbDelete(id) {
  delete mediaCache[id];
  return idb().then(function (db) {
    return new Promise(function (resolve) {
      var tx = db.transaction("images", "readwrite");
      tx.objectStore("images").delete(id);
      tx.oncomplete = resolve;
      tx.onerror = resolve;
    });
  }).catch(function () {});
}
function idbLoadAll() {
  return idb().then(function (db) {
    return new Promise(function (resolve) {
      var store = db.transaction("images").objectStore("images");
      var keysReq = store.getAllKeys(), valsReq = store.getAll();
      valsReq.onsuccess = function () {
        (keysReq.result || []).forEach(function (k, i) {
          mediaCache[k] = valsReq.result[i];
        });
        resolve();
      };
      valsReq.onerror = function () { resolve(); };
    });
  }).catch(function () {});
}

/* ---------- data layer ---------- */
function publicDocument() {
  var d = clone(DATA);
  delete d.users;
  delete d.activityLog;
  delete d.quotes;
  delete d.newsletterSubscribers;
  d.meta = d.meta || {};
  d.meta.overrideUpdatedAt = new Date().toISOString();
  return d;
}
function logActivity(action, detail) {
  if (!DATA) return; /* forced password change: document not loaded yet */
  DATA.activityLog = DATA.activityLog || [];
  DATA.activityLog.unshift({
    id: uid("log"), at: new Date().toISOString(),
    user: SESSION ? SESSION.username : "system",
    action: action, detail: detail || ""
  });
  DATA.activityLog = DATA.activityLog.slice(0, 500);
}
function persist(action, detail) {
  if (!DATA) return Promise.resolve();
  if (action) logActivity(action, detail);
  if (CFG.mode === "api") {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(apiSave, 250);
    return Promise.resolve();
  }
  try {
    localStorage.setItem(LS_DATA, JSON.stringify(DATA));
    localStorage.setItem(LS_OVERRIDE, JSON.stringify(publicDocument()));
  } catch (e) {
    toast("Browser storage is full. Export a backup, then remove large uploaded images.", true);
  }
  return Promise.resolve();
}
function apiFetch(action, opts) {
  opts = opts || {};
  var url = CFG.apiBase + "?action=" + encodeURIComponent(action) + (opts.query || "");
  var init = { method: opts.method || "GET", credentials: "same-origin", headers: {} };
  if (SESSION && SESSION.csrf && init.method !== "GET") {
    init.headers["X-CSRF-Token"] = SESSION.csrf;
  }
  if (opts.body !== undefined) {
    init.headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(opts.body);
  }
  if (opts.formData) init.body = opts.formData;
  return fetch(url, init).then(function (r) {
    return r.json().catch(function () { return { ok: false, error: "Bad server response" }; })
      .then(function (j) {
        if (!r.ok || j.ok === false) throw new Error(j.error || ("Request failed (" + r.status + ")"));
        return j;
      });
  });
}
function apiSave() {
  apiFetch("store", { method: "PUT", body: { document: DATA } })
    .then(function () { /* saved */ })
    .catch(function (e) { toast("Save failed: " + e.message, true); });
}
function mergeSubmissions() {
  /* Storefront integration pushes quote / newsletter submissions to
     su360.submissions.v1 in preview mode. Merge anything new, then
     CONSUME the store: entries left behind re-merged on every admin
     load, resurrecting quotes/subscribers the admin had deleted
     (v24 bug fix). Only entries read in this pass are consumed, so a
     submission arriving mid-merge in another tab survives. */
  try {
    var raw = localStorage.getItem(LS_SUBMISSIONS);
    if (!raw) return;
    var subs = JSON.parse(raw);
    var changed = false;
    (subs.quotes || []).forEach(function (q) {
      if (!DATA.quotes.some(function (x) { return x.id === q.id; })) {
        DATA.quotes.unshift(q); changed = true;
      }
    });
    (subs.newsletter || []).forEach(function (n) {
      if (!DATA.newsletterSubscribers.some(function (x) { return x.email === n.email; })) {
        DATA.newsletterSubscribers.unshift(n); changed = true;
      }
    });
    if (changed) persist();
    var seenQ = (subs.quotes || []).map(function (q) { return q.id; });
    var seenN = (subs.newsletter || []).map(function (n) { return n.email; });
    var now = JSON.parse(localStorage.getItem(LS_SUBMISSIONS) || "{}");
    var leftQ = (now.quotes || []).filter(function (q) {
      return seenQ.indexOf(q.id) === -1;
    });
    var leftN = (now.newsletter || []).filter(function (n) {
      return seenN.indexOf(n.email) === -1;
    });
    if (leftQ.length || leftN.length) {
      localStorage.setItem(LS_SUBMISSIONS,
        JSON.stringify({ quotes: leftQ, newsletter: leftN }));
    } else {
      localStorage.removeItem(LS_SUBMISSIONS);
    }
  } catch (e) { /* malformed submissions store: ignore */ }
}
function purgeSubmission(kind, key) {
  /* Belt and braces on delete: drop any matching entry still sitting
     in the preview submissions store so it can never re-merge. */
  try {
    var subs = JSON.parse(localStorage.getItem(LS_SUBMISSIONS) || "{}");
    if (kind === "quotes") {
      subs.quotes = (subs.quotes || []).filter(function (q) {
        return q.id !== key;
      });
    } else {
      subs.newsletter = (subs.newsletter || []).filter(function (n) {
        return (n.id || n.email) !== key && n.email !== key;
      });
    }
    if ((subs.quotes || []).length || (subs.newsletter || []).length) {
      localStorage.setItem(LS_SUBMISSIONS, JSON.stringify(subs));
    } else {
      localStorage.removeItem(LS_SUBMISSIONS);
    }
  } catch (e) { /* ignore */ }
}
function apiDeleteItem(collection, id) {
  /* Production: delete server-side immediately instead of relying on
     the debounced whole-document save, so a reload cannot resurrect
     the item and a stale save cannot re-add it. */
  if (CFG.mode !== "api" || !id) return;
  /* name/id go in opts.query, NOT inside the action string: apiFetch
     encodeURIComponent()s the action, so "collection&name=..." became
     one unknown action server-side and every production delete 404'd
     silently, resurrecting quotes/subscribers on reload (v27 fix). */
  apiFetch("collection", { method: "DELETE",
    query: "&name=" + encodeURIComponent(collection) +
      "&id=" + encodeURIComponent(id) })
    .catch(function (e) {
      toast("Server delete failed: " + e.message +
        " Reload the admin and try again.", true);
    });
}
function loadPreviewData() {
  var raw = null;
  try { raw = localStorage.getItem(LS_DATA); } catch (e) {}
  if (raw) {
    try { DATA = JSON.parse(raw); return Promise.resolve(); } catch (e) {}
  }
  return fetch(CFG.seedUrl).then(function (r) {
    if (!r.ok) throw new Error("seed fetch " + r.status);
    return r.json();
  }).then(function (seed) {
    DATA = seed;
    persist();
  });
}

/* ---------- auth ---------- */
function currentUser() {
  if (!DATA || !SESSION) return null;
  return (DATA.users || []).filter(function (u) {
    return u.username === SESSION.username;
  })[0] || null;
}
function showLogin(message) {
  $("#appView").hidden = true;
  $("#loginView").hidden = false;
  var isApi = CFG.mode === "api";
  var badge = $("#loginModeBadge");
  badge.textContent = isApi ? "Live backend" : "Preview mode";
  badge.classList.toggle("live", isApi);
  $("#loginNote").textContent = isApi
    ? "Production admin. Changes save to the store database."
    : "Preview admin. Edits are stored in this browser only and are not live on the store.";
  var err = $("#loginError");
  if (message) {
    err.textContent = message;
    err.hidden = false;
  } else {
    err.textContent = "";
    err.hidden = true;
  }
}
function showApp() {
  $("#loginView").hidden = true;
  $("#appView").hidden = false;
  var isApi = CFG.mode === "api";
  var badge = $("#topModeBadge");
  badge.textContent = isApi ? "Live backend" : "Preview mode";
  badge.classList.toggle("live", isApi);
  $("#topUser").textContent = SESSION.username;
  var user = currentUser();
  if (isApi && (SESSION.mustChangePassword ||
      (user && user.mustChangePassword))) {
    /* The backend blocks admin-store (403) until the temporary
       password changes, so DATA is not loaded yet at this point.
       Land on the forced-change form first; it loads DATA after. */
    renderForcePasswordChange();
    return;
  }
  buildNav();
  render(CURRENT);
}
function doLogin(username, password) {
  if (CFG.mode === "api") {
    return apiFetch("login", { method: "POST", body: { username: username, password: password } })
      .then(function (res) {
        SESSION = { username: res.user.username, role: res.user.role,
          csrf: res.csrf, mustChangePassword: !!res.user.mustChangePassword };
        try { localStorage.setItem("su360.api.session", "1"); } catch (e) {}
        if (SESSION.mustChangePassword) { DATA = null; return null; }
        return apiFetch("admin-store").then(function (r) { DATA = r.document; })
          .catch(function (e) {
            /* Defensive: if the login response ever omits the flag,
               admin-store's 403 is the signal. Land on the forced
               form immediately instead of showing the 403 text as a
               login error and needing a reload (v27 fix). */
            if (/password change required/i.test(e.message)) {
              SESSION.mustChangePassword = true;
              DATA = null;
              return null;
            }
            throw e;
          });
      });
  }
  return loadPreviewData().then(function () {
    var user = (DATA.users || []).filter(function (u) {
      return u.username === username && u.active !== false;
    })[0];
    if (!user || passwordHash(user.passwordSalt || "", password) !== user.passwordHash) {
      throw new Error("Wrong username or password.");
    }
    SESSION = { username: user.username, role: user.role };
    try { sessionStorage.setItem(SS_SESSION, JSON.stringify(SESSION)); } catch (e) {}
    mergeSubmissions();
  });
}
function doLogout() {
  var finish = function () {
    SESSION = null;
    try { localStorage.removeItem("su360.api.session"); } catch (e) {}
    try { sessionStorage.removeItem(SS_SESSION); } catch (e) {}
    showLogin();
  };
  if (CFG.mode === "api") apiFetch("logout", { method: "POST", body: {} }).then(finish, finish);
  else finish();
}

/* ---------- navigation ---------- */
var NAV = [
  { group: "Store" },
  { id: "dashboard", label: "Dashboard" },
  { id: "products", label: "Products", count: function () { return DATA.products.length; } },
  { id: "categories", label: "Categories", count: function () { return DATA.categories.length; } },
  { id: "homeSections", label: "Home Sections", count: function () { return DATA.homeSections.length; } },
  { id: "heroSlides", label: "Hero Slides", count: function () { return DATA.heroSlides.length; } },
  { id: "sportTiles", label: "Sport Tiles", count: function () { return DATA.sportTiles.length; } },
  { group: "Content" },
  { id: "reviews", label: "Reviews", count: function () { return DATA.reviews.length; } },
  { id: "blog", label: "Blog / Guides", count: function () { return DATA.blog.length; } },
  { id: "faq", label: "FAQ", count: function () { return DATA.faq.length; } },
  { id: "pages", label: "Pages" },
  { id: "media", label: "Media Library", count: function () { return DATA.media.length; } },
  { group: "Inbox" },
  { id: "quotes", label: "Quote Inbox", count: function () {
      return DATA.quotes.filter(function (q) { return q.status === "new"; }).length || "";
    } },
  { id: "newsletter", label: "Newsletter", count: function () { return DATA.newsletterSubscribers.length; } },
  { group: "System" },
  { id: "settings", label: "Settings" },
  { id: "users", label: "Users", count: function () { return DATA.users.length; } },
  { id: "backup", label: "Backup" },
  { id: "activity", label: "Activity Log" }
];
function buildNav() {
  $("#sidebar").innerHTML = NAV.map(function (n) {
    if (n.group) return '<p class="side-group">' + esc(n.group) + "</p>";
    var c = (n.count && DATA) ? n.count() : "";
    return '<button type="button" class="side-link' + (CURRENT === n.id ? " act" : "") +
      '" data-nav="' + n.id + '">' + esc(n.label) +
      (c !== "" && c !== undefined ? '<span class="count">' + esc(c) + "</span>" : "") +
      "</button>";
  }).join("");
  $$("[data-nav]").forEach(function (b) {
    b.onclick = function () {
      if (!DATA) { closeSidebar(); return; }
      render(b.getAttribute("data-nav")); closeSidebar();
    };
  });
}
function closeSidebar() {
  $("#sidebar").classList.remove("open");
  $("#scrim").hidden = true;
  $("#burgerBtn").setAttribute("aria-expanded", "false");
}
function pageHead(title, sub, actionsHtml) {
  return '<div class="page-head"><h1>' + esc(title) + '</h1><span class="spacer"></span>' +
    (actionsHtml || "") + "</div>" +
    (sub ? '<p class="page-sub">' + esc(sub) + "</p>" : "");
}
function render(module) {
  CURRENT = module;
  buildNav();
  var main = $("#main");
  var fn = RENDERERS[module] || RENDERERS.dashboard;
  main.innerHTML = '<div class="view">' + fn() + "</div>";
  if (BINDERS[module]) BINDERS[module]();
  main.scrollTop = 0;
  window.scrollTo(0, 0);
}
var RENDERERS = {};
var BINDERS = {};

/* ---------- dashboard ---------- */
RENDERERS.dashboard = function () {
  var published = DATA.products.filter(function (p) { return p.status === "published"; }).length;
  var newQuotes = DATA.quotes.filter(function (q) { return q.status === "new"; }).length;
  var stats = [
    ["products", DATA.products.length, "Products (" + published + " published)"],
    ["categories", DATA.categories.length, "Categories"],
    ["heroSlides", DATA.heroSlides.length, "Hero Slides"],
    ["homeSections", DATA.homeSections.filter(function (s) { return s.visible; }).length + " / " + DATA.homeSections.length, "Home Sections Visible"],
    ["reviews", DATA.reviews.length, "Reviews"],
    ["blog", DATA.blog.length, "Blog / Guides"],
    ["quotes", newQuotes, "New Quote Requests"],
    ["newsletter", DATA.newsletterSubscribers.length, "Newsletter Subscribers"],
    ["media", DATA.media.length, "Media Items"]
  ];
  var banner = CFG.mode === "api"
    ? '<div class="banner info">Live backend mode. Changes save to the store database.</div>'
    : '<div class="banner warn">Preview mode. Edits are stored in this browser only. ' +
      "The storefront integration reads the override document this admin writes on every save " +
      "(see admin/README.md). Nothing here is live for customers yet.</div>";
  var priceBanner = DATA.settings.priceDisplay
    ? '<div class="banner info">Price display is ON. Products with a price will show it on the store.</div>'
    : '<div class="banner info">Price display is OFF (clean cards). Prices are confirmed on WhatsApp. ' +
      "Turn it on in Settings when real prices are ready.</div>";
  return pageHead("Dashboard", "Sport Uniforms 360 store content at a glance.") + banner + priceBanner +
    '<div class="stat-grid">' + stats.map(function (s) {
      return '<a class="stat-card" href="#" data-goto="' + s[0] + '"><span class="num">' +
        esc(s[1]) + '</span><br><span class="lbl">' + esc(s[2]) + "</span></a>";
    }).join("") + "</div>" +
    '<div class="card"><h2>Quick Actions</h2><div class="quick-row">' +
    '<button type="button" class="btn btn-primary" data-goto="products">Manage Products</button>' +
    '<button type="button" class="btn btn-ghost" data-goto="homeSections">Home Sections</button>' +
    '<button type="button" class="btn btn-ghost" data-goto="settings">Settings</button>' +
    '<button type="button" class="btn btn-ghost" data-goto="backup">Backup / Export</button>' +
    "</div></div>" +
    '<div class="card"><h2>Recent Activity</h2>' + activityListHtml(6) + "</div>";
};
BINDERS.dashboard = function () { bindGoto(); };
function bindGoto() {
  $$("[data-goto]").forEach(function (el) {
    el.addEventListener("click", function (e) {
      e.preventDefault();
      render(el.getAttribute("data-goto"));
    });
  });
}
function activityListHtml(limit) {
  var rows = (DATA.activityLog || []).slice(0, limit || 100);
  if (!rows.length) return '<p>No activity yet. Edits you make will be listed here.</p>';
  return '<div class="log-list">' + rows.map(function (r) {
    return '<div class="log-row"><time>' + esc(fmtDate(r.at)) + "</time><span><strong>" +
      esc(r.user) + "</strong> " + esc(r.action) +
      (r.detail ? " - " + esc(r.detail) : "") + "</span></div>";
  }).join("") + "</div>";
}
RENDERERS.activity = function () {
  return pageHead("Activity Log", "Latest admin actions, newest first.") +
    '<div class="card">' + activityListHtml(200) + "</div>";
};

/* ---------- generic CRUD engine ---------- */
/* Field types: text, textarea, number, checkbox, select, image, lines
   (textarea <-> array of strings), csv (text <-> array). */
var MODULES = {
  categories: {
    title: "Categories", singular: "Category", collection: "categories",
    sub: "The 10 catalogue collections. Order here is the order on the store.",
    thumb: function (i) { return i.image; },
    rowTitle: function (i) { return i.title; },
    rowMeta: function (i) {
      return i.slug + " - " + DATA.products.filter(function (p) {
        return p.categorySlug === i.slug;
      }).length + " products";
    },
    fields: [
      { key: "title", label: "Title", type: "text", required: true },
      { key: "slug", label: "Slug", type: "text", required: true, hint: "Used in the category page address. Changing it breaks old links." },
      { key: "cardTitle", label: "Product Card Title Base", type: "text" },
      { key: "garments", label: "Garments Line", type: "text" },
      { key: "description", label: "Description", type: "textarea" },
      { key: "image", label: "Image", type: "image" },
      { key: "sport", label: "Sport", type: "select", options: ["", "soccer", "baseball", "football", "basketball", "softball", "flagfootball", "volleyball"] },
      { key: "visible", label: "Visible on store", type: "checkbox" },
      { key: "sample", label: "Sample content", type: "checkbox" }
    ],
    blank: function () {
      return { id: uid("cat"), slug: "", title: "", cardTitle: "", garments: "",
        description: "", image: "", sport: "", visible: true, sample: true };
    }
  },
  heroSlides: {
    title: "Hero Slides", singular: "Hero Slide", collection: "heroSlides",
    sub: "Home page hero slider, in order. The hero is the only slider on Home.",
    thumb: function (i) { return i.image; },
    rowTitle: function (i) { return i.heading; },
    rowMeta: function (i) { return i.eyebrow + " - links to " + i.ctaHref; },
    fields: [
      { key: "eyebrow", label: "Small Line", type: "text" },
      { key: "heading", label: "Heading", type: "text", required: true },
      { key: "subtext", label: "Subtext", type: "textarea" },
      { key: "ctaLabel", label: "Button Label", type: "text" },
      { key: "ctaHref", label: "Button Link", type: "text" },
      { key: "secondaryLabel", label: "Second Button Label", type: "text" },
      { key: "secondaryHref", label: "Second Button Link", type: "text" },
      { key: "image", label: "Image", type: "image" },
      { key: "visible", label: "Visible on store", type: "checkbox" }
    ],
    blank: function () {
      return { id: uid("hero"), eyebrow: "", heading: "", subtext: "",
        ctaLabel: "Shop Now", ctaHref: "collections.html",
        secondaryLabel: "Size Guide", secondaryHref: "size-guide.html",
        image: "", visible: true };
    }
  },
  homeSections: {
    title: "Home Sections", singular: "Home Section", collection: "homeSections",
    sub: "Home page sections in order. Hide, reorder, rename, or change how many cards a collection shows.",
    rowTitle: function (i) {
      if (i.heading) return i.heading;
      var names = { trust: "Trust Strip", sportTiles: "Shop by Sport",
        why: "Why Choose Us?", featured: "Featured Product",
        promo: "Promo Panel", reviews: "Reviews",
        newsletter: "Newsletter", blog: "Latest Blog",
        need: "Need More Details?", collection: "Collection" };
      return names[i.type] || i.id;
    },
    rowMeta: function (i) {
      var types = { trust: "Trust strip", sportTiles: "Sport tiles",
        collection: "Collection", why: "Why choose us",
        featured: "Featured", promo: "Promo", reviews: "Reviews",
        newsletter: "Newsletter", blog: "Blog / guides",
        need: "Contact strip" };
      return (types[i.type] || i.type) +
        (i.categorySlug ? " - " + i.categorySlug : "") +
        (i.type === "collection" ? " - shows " + i.cardsShown + " cards from " + (i.start || 0) : "");
    },
    fields: [
      { key: "type", label: "Section Type", type: "select",
        options: ["collection", "sportTiles", "trust", "why", "featured", "promo", "reviews", "newsletter", "blog", "need"] },
      { key: "kicker", label: "Kicker (kept in data, not shown on storefront)", type: "text" },
      { key: "productIds", label: "Home Grid Product IDs (comma list, collection sections)", type: "csv" },
      { key: "heading", label: "Heading", type: "text" },
      { key: "categorySlug", label: "Category (collection sections)", type: "category" },
      { key: "start", label: "Start At Product Number", type: "number" },
      { key: "cardsShown", label: "Cards Shown", type: "number" },
      { key: "ground", label: "Background", type: "select", options: ["", "pale", "dark"] },
      { key: "body", label: "Body Text (one line per point for Why / Trust)", type: "textarea" },
      { key: "ctaLabel", label: "Button Label", type: "text" },
      { key: "ctaHref", label: "Button Link", type: "text" },
      { key: "image", label: "Image", type: "image" },
      { key: "visible", label: "Visible on store", type: "checkbox" }
    ],
    blank: function () {
      return { id: uid("section"), type: "collection", kicker: "", productIds: [],
        heading: "", categorySlug: "", start: 0, cardsShown: 8, ground: "",
        body: "", ctaLabel: "View All", ctaHref: "", image: "", visible: true };
    }
  },
  sportTiles: {
    title: "Sport Tiles", singular: "Sport Tile", collection: "sportTiles",
    sub: "Shop by Sport tiles on Home and the sports pages. Six client sports.",
    thumb: function (i) { return i.image; },
    rowTitle: function (i) { return i.name; },
    rowMeta: function (i) { return i.garmentsLine + " - " + i.href; },
    fields: [
      { key: "name", label: "Sport Name", type: "text", required: true },
      { key: "slug", label: "Slug", type: "text", required: true },
      { key: "garments", label: "Garments", type: "text" },
      { key: "garmentsLine", label: "Garments Line", type: "text" },
      { key: "image", label: "Image", type: "image" },
      { key: "href", label: "Link", type: "text" },
      { key: "visible", label: "Visible on store", type: "checkbox" }
    ],
    blank: function () {
      return { id: uid("sport"), slug: "", name: "", garments: "",
        garmentsLine: "", image: "", href: "", visible: true };
    }
  },
  reviews: {
    title: "Reviews", singular: "Review", collection: "reviews",
    sub: "Review cards. Sample reviews stay labelled until real customer reviews replace them.",
    rowTitle: function (i) { return i.title; },
    rowMeta: function (i) { return i.name + " - " + i.rating + " stars"; },
    fields: [
      { key: "title", label: "Title", type: "text", required: true },
      { key: "text", label: "Review Text", type: "textarea" },
      { key: "name", label: "Customer Name", type: "text" },
      { key: "rating", label: "Stars (1-5)", type: "number" },
      { key: "sample", label: "Sample review (shows the sample label)", type: "checkbox" },
      { key: "visible", label: "Visible on store", type: "checkbox" }
    ],
    blank: function () {
      return { id: uid("review"), title: "", text: "", name: "", rating: 5,
        sample: true, visible: true };
    }
  },
  blog: {
    title: "Blog / Guides", singular: "Guide", collection: "blog",
    sub: "Latest Blog guide cards on Home.",
    thumb: function (i) { return i.image; },
    rowTitle: function (i) { return i.title; },
    rowMeta: function (i) { return i.dateLabel + " - " + i.href; },
    fields: [
      { key: "title", label: "Title", type: "text", required: true },
      { key: "slug", label: "Slug", type: "text" },
      { key: "excerpt", label: "Excerpt", type: "textarea" },
      { key: "body", label: "Body", type: "textarea" },
      { key: "image", label: "Image", type: "image" },
      { key: "href", label: "Link", type: "text" },
      { key: "author", label: "Author", type: "text" },
      { key: "dateLabel", label: "Date Label", type: "text" },
      { key: "status", label: "Status", type: "select", options: ["published", "draft"] },
      { key: "sample", label: "Sample content", type: "checkbox" },
      { key: "visible", label: "Visible on store", type: "checkbox" }
    ],
    blank: function () {
      return { id: uid("guide"), slug: "", title: "", excerpt: "", body: "",
        image: "", href: "", author: "Sport Uniforms 360", dateLabel: "",
        status: "draft", sample: true, visible: true };
    }
  },
  faq: {
    title: "FAQ", singular: "Question", collection: "faq",
    sub: "Frequently asked questions, in order.",
    rowTitle: function (i) { return i.question; },
    rowMeta: function (i) { return i.answer; },
    fields: [
      { key: "question", label: "Question", type: "text", required: true },
      { key: "answer", label: "Answer", type: "textarea" },
      { key: "visible", label: "Visible on store", type: "checkbox" }
    ],
    blank: function () {
      return { id: uid("faq"), question: "", answer: "", visible: true };
    }
  }
};

function sortedItems(collection) {
  return DATA[collection].slice().sort(function (a, b) {
    return (a.sort || 0) - (b.sort || 0);
  });
}
function renumber(collection) {
  sortedItems(collection).forEach(function (item, i) {
    var real = DATA[collection].filter(function (x) { return x.id === item.id; })[0];
    if (real) real.sort = i + 1;
  });
}
function moveItem(collection, id, dir) {
  var items = sortedItems(collection);
  var idx = items.map(function (x) { return x.id; }).indexOf(id);
  var swap = idx + dir;
  if (idx < 0 || swap < 0 || swap >= items.length) return;
  var a = DATA[collection].filter(function (x) { return x.id === items[idx].id; })[0];
  var b = DATA[collection].filter(function (x) { return x.id === items[swap].id; })[0];
  var t = a.sort; a.sort = b.sort; b.sort = t;
  renumber(collection);
}
function visibilityPill(item) {
  if (item.status) {
    return item.status === "published"
      ? '<span class="pill ok">Published</span>'
      : '<span class="pill off">Draft</span>';
  }
  return item.visible === false
    ? '<span class="pill off">Hidden</span>'
    : '<span class="pill ok">Visible</span>';
}
function genericListHtml(modKey, items) {
  var mod = MODULES[modKey];
  if (!items.length) {
    return '<div class="empty"><strong>Nothing here yet</strong>' +
      "Add the first " + esc(mod.singular.toLowerCase()) + " with the button above.</div>";
  }
  return '<div class="row-list">' + items.map(function (item) {
    var thumb = mod.thumb ? mod.thumb(item) : "";
    var thumbHtml = thumb
      ? '<img class="row-thumb" src="' + esc(resolveImg(thumb)) + '" alt="" loading="lazy">'
      : '<span class="row-thumb text">' + esc((mod.rowTitle(item) || "?").charAt(0)) + "</span>";
    return '<div class="row-card">' + thumbHtml +
      '<div class="row-main"><div class="row-title">' + esc(mod.rowTitle(item)) +
      visibilityPill(item) +
      (item.sample ? '<span class="pill sample">Sample</span>' : "") +
      '</div><div class="row-meta">' + esc(mod.rowMeta(item)) + "</div></div>" +
      '<div class="row-actions">' +
      '<button type="button" class="icon-btn" data-move="-1" data-id="' + esc(item.id) + '" aria-label="Move up">&#8593;</button>' +
      '<button type="button" class="icon-btn" data-move="1" data-id="' + esc(item.id) + '" aria-label="Move down">&#8595;</button>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-edit="' + esc(item.id) + '">Edit</button>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-duplicate="' + esc(item.id) + '">Duplicate</button>' +
      '<button type="button" class="icon-btn danger" data-delete="' + esc(item.id) + '" aria-label="Delete">&#10005;</button>' +
      "</div></div>";
  }).join("") + "</div>";
}
function bindGeneric(modKey) {
  var mod = MODULES[modKey];
  var addBtn = $("[data-add]");
  if (addBtn) addBtn.onclick = function () { openEditor(modKey, null); };
  $$("[data-edit]").forEach(function (b) {
    b.onclick = function () {
      var item = DATA[mod.collection].filter(function (x) {
        return x.id === b.getAttribute("data-edit");
      })[0];
      openEditor(modKey, item);
    };
  });
  $$("[data-duplicate]").forEach(function (b) {
    b.onclick = function () {
      var item = DATA[mod.collection].filter(function (x) {
        return x.id === b.getAttribute("data-duplicate");
      })[0];
      var copy = clone(item);
      copy.id = uid(mod.collection.slice(0, 4));
      if (copy.slug) copy.slug = copy.slug + "-copy";
      if (copy.title) copy.title = copy.title + " (Copy)";
      if (copy.heading) copy.heading = copy.heading + " (Copy)";
      if (copy.name) copy.name = copy.name + " (Copy)";
      copy.sort = DATA[mod.collection].length + 1;
      DATA[mod.collection].push(copy);
      persist("Duplicated " + mod.singular, mod.rowTitle(item));
      toast(mod.singular + " duplicated.");
      render(CURRENT);
    };
  });
  $$("[data-delete]").forEach(function (b) {
    b.onclick = function () {
      var item = DATA[mod.collection].filter(function (x) {
        return x.id === b.getAttribute("data-delete");
      })[0];
      confirmDialog("Delete this " + mod.singular.toLowerCase() + "?",
        '"' + mod.rowTitle(item) + '" will be removed. This cannot be undone.',
        "Delete").then(function (yes) {
        if (!yes) return;
        DATA[mod.collection] = DATA[mod.collection].filter(function (x) {
          return x.id !== item.id;
        });
        renumber(mod.collection);
        persist("Deleted " + mod.singular, mod.rowTitle(item));
        toast(mod.singular + " deleted.");
        render(CURRENT);
      });
    };
  });
  $$("[data-move]").forEach(function (b) {
    b.onclick = function () {
      moveItem(mod.collection, b.getAttribute("data-id"),
        parseInt(b.getAttribute("data-move"), 10));
      persist("Reordered " + mod.title, "");
      render(CURRENT);
    };
  });
}
Object.keys(MODULES).forEach(function (key) {
  RENDERERS[key] = function () {
    var mod = MODULES[key];
    return pageHead(mod.title, mod.sub,
      '<button type="button" class="btn btn-primary" data-add>+ Add ' +
      esc(mod.singular) + "</button>") +
      genericListHtml(key, sortedItems(mod.collection));
  };
  BINDERS[key] = function () { bindGeneric(key); };
});

/* ---------- editor modal ---------- */
function fieldHtml(field, value) {
  var v = value == null ? "" : value;
  var hint = field.hint ? '<span class="hint">' + esc(field.hint) + "</span>" : "";
  var name = 'name="f_' + field.key + '"';
  if (field.type === "checkbox") {
    return '<label class="check-row"><input type="checkbox" ' + name +
      (v ? " checked" : "") + "> " + esc(field.label) + "</label>";
  }
  if (field.type === "textarea" || field.type === "lines") {
    var text = field.type === "lines" && Array.isArray(v) ? v.join("\n") : v;
    return "<label>" + esc(field.label) + hint + "<textarea " + name + ">" +
      esc(text) + "</textarea></label>";
  }
  if (field.type === "select" || field.type === "category") {
    var options = field.type === "category"
      ? [""].concat(DATA.categories.map(function (c) { return c.slug; }))
      : field.options;
    return "<label>" + esc(field.label) + hint + "<select " + name + ">" +
      options.map(function (o) {
        return '<option value="' + esc(o) + '"' + (o === v ? " selected" : "") + ">" +
          esc(o || "(none)") + "</option>";
      }).join("") + "</select></label>";
  }
  if (field.type === "image") {
    return '<div class="full"><label>' + esc(field.label) + hint +
      '<input type="text" ' + name + ' value="' + esc(v) +
      '" placeholder="img/example.jpg or upload below"></label>' +
      '<img class="img-field-preview" data-img-preview src="' + esc(resolveImg(v)) +
      '" alt="" ' + (v ? "" : "hidden") + ">" +
      '<div class="quick-row">' +
      '<span class="btn btn-ghost btn-sm file-btn">Upload Image' +
      '<input type="file" accept="image/*" data-img-upload></span>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-img-pick>Choose From Media</button>' +
      "</div></div>";
  }
  var inputType = field.type === "number" ? "number" : "text";
  var display = field.type === "csv" && Array.isArray(v) ? v.join(", ") : v;
  return "<label>" + esc(field.label) + hint + '<input type="' + inputType +
    '" ' + name + ' value="' + esc(display) + '"' +
    (field.required ? " required" : "") + "></label>";
}
function readField(form, field) {
  var el = form.elements["f_" + field.key];
  if (!el) return undefined;
  if (field.type === "checkbox") return el.checked;
  if (field.type === "number") return el.value === "" ? null : Number(el.value);
  if (field.type === "lines") {
    return el.value.split("\n").map(function (s) { return s.trim(); })
      .filter(Boolean);
  }
  if (field.type === "csv") {
    return el.value.split(",").map(function (s) { return s.trim(); })
      .filter(Boolean);
  }
  return el.value.trim();
}
function bindImageFields(root) {
  $$("[data-img-upload]", root).forEach(function (input) {
    input.addEventListener("change", function () {
      if (!input.files.length) return;
      uploadImage(input.files[0]).then(function (path) {
        var wrap = input.closest(".full") || root;
        var text = $('input[type=text]', wrap);
        var preview = $("[data-img-preview]", wrap);
        if (text) text.value = path;
        if (preview) { preview.src = resolveImg(path); preview.hidden = false; }
        toast("Image uploaded.");
      }).catch(function (e) { toast(e.message, true); });
    });
  });
  $$("[data-img-pick]", root).forEach(function (btn) {
    btn.onclick = function () {
      /* The picker replaces the modal DOM, so the field must be
         re-queried after it closes; the old node is detached. */
      var wrap = btn.closest(".full") || root;
      var field = $('input[type=text]', wrap);
      var fieldName = field ? field.getAttribute("name") : "";
      openMediaPicker(function (path) {
        var text = fieldName
          ? $('input[name="' + fieldName + '"]', root)
          : $('input[type=text]', root);
        var liveWrap = text ? (text.closest(".full") || root) : root;
        var preview = $("[data-img-preview]", liveWrap);
        if (text) text.value = path;
        if (preview) { preview.src = resolveImg(path); preview.hidden = false; }
      });
    };
  });
}
function openEditor(modKey, item) {
  var mod = MODULES[modKey];
  var isNew = !item;
  var draft = isNew ? mod.blank() : clone(item);
  var root = $("#modalRoot");
  root.innerHTML =
    '<div class="modal-scrim"><form class="modal" id="editorForm">' +
    "<h2>" + (isNew ? "Add " : "Edit ") + esc(mod.singular) + "</h2>" +
    '<p class="modal-sub">Changes save to ' +
    (CFG.mode === "api" ? "the store database." : "this browser (preview).") + "</p>" +
    '<div class="form-grid">' +
    mod.fields.map(function (f) { return fieldHtml(f, draft[f.key]); }).join("") +
    "</div>" +
    '<div class="modal-actions"><button type="button" class="btn btn-ghost" data-cancel>Cancel</button>' +
    '<button type="submit" class="btn btn-primary">Save ' + esc(mod.singular) + "</button></div>" +
    "</form></div>";
  bindImageFields(root);
  $("[data-cancel]", root).onclick = function () { root.innerHTML = ""; };
  $("#editorForm").onsubmit = function (e) {
    e.preventDefault();
    var form = e.target;
    mod.fields.forEach(function (f) { draft[f.key] = readField(form, f); });
    if (draft.slug !== undefined && !draft.slug && draft.title) {
      draft.slug = slugify(draft.title);
    }
    if (isNew) {
      /* New items go first so they are visible on the store at once
         (home sections show a limited number of cards). Reorder with
         the arrows to move them down. */
      DATA[mod.collection].forEach(function (x) { x.sort = (x.sort || 0) + 1; });
      draft.sort = 1;
      DATA[mod.collection].push(draft);
    } else {
      var idx = DATA[mod.collection].map(function (x) { return x.id; }).indexOf(draft.id);
      DATA[mod.collection][idx] = draft;
    }
    persist((isNew ? "Added " : "Edited ") + mod.singular, mod.rowTitle(draft));
    root.innerHTML = "";
    toast(mod.singular + " saved.");
    render(CURRENT);
  };
}

/* ---------- image upload + media picker ---------- */
function uploadImage(file) {
  if (!/^image\/(jpeg|png|webp|gif|svg\+xml)$/.test(file.type)) {
    return Promise.reject(new Error("Only JPG, PNG, WebP, GIF or SVG images are allowed."));
  }
  if (CFG.mode === "api") {
    var fd = new FormData();
    fd.append("file", file);
    return apiFetch("upload", { method: "POST", formData: fd }).then(function (res) {
      DATA.media.unshift({ id: uid("media"), path: res.path, name: file.name,
        alt: "", source: "upload" });
      persist("Uploaded image", file.name);
      return res.path;
    });
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return Promise.reject(new Error(
      "Image is too large for preview storage (max 1.5 MB). Compress it first, " +
      "or use the production backend for larger uploads."));
  }
  return new Promise(function (resolve, reject) {
    var reader = new FileReader();
    reader.onerror = function () { reject(new Error("Could not read that file.")); };
    reader.onload = function () {
      var id = uid("img");
      idbPut(id, reader.result).then(function () {
        DATA.media.unshift({ id: uid("media"), path: "idb:" + id,
          name: file.name, alt: "", source: "upload" });
        persist("Uploaded image", file.name);
        resolve("idb:" + id);
      });
    };
    reader.readAsDataURL(file);
  });
}
function openMediaPicker(onPick, onCancel) {
  var root = $("#modalRoot");
  /* Overlay on top of the editor instead of replacing it: replacing
     the modal DOM destroys the editor form's submit/cancel handlers. */
  var scrim = document.createElement("div");
  scrim.className = "modal-scrim pick-scrim";
  scrim.innerHTML =
    '<div class="modal"><h2>Choose Image</h2>' +
    '<p class="modal-sub">Pick from the media library.</p>' +
    '<div class="toolbar"><div class="grow"><input type="search" id="pickSearch" placeholder="Search media by name or path"></div>' +
    '<button type="button" class="btn btn-ghost" data-pick-cancel>Cancel</button></div>' +
    '<div class="media-grid" id="pickGrid"></div></div>';
  root.appendChild(scrim);
  function draw(q) {
    var items = DATA.media.filter(function (m) {
      return !q || (m.name + " " + m.path).toLowerCase().indexOf(q) !== -1;
    }).slice(0, 60);
    $("#pickGrid").innerHTML = items.length ? items.map(function (m) {
      return '<button type="button" class="media-card pickable" data-pick="' +
        esc(m.path) + '"><img src="' + esc(resolveImg(m.path)) +
        '" alt="" loading="lazy"><span class="m-name">' + esc(m.name) +
        '</span><span class="m-path">' + esc(m.path) + "</span></button>";
    }).join("") : '<div class="empty"><strong>No media matches</strong>Try another search.</div>';
    $$("[data-pick]", scrim).forEach(function (b) {
      b.onclick = function () {
        var path = b.getAttribute("data-pick");
        scrim.remove();
        onPick(path);
      };
    });
  }
  draw("");
  $("#pickSearch", scrim).addEventListener("input", function (e) {
    draw(e.target.value.toLowerCase());
  });
  $("[data-pick-cancel]", scrim).onclick = function () {
    scrim.remove();
    if (onCancel) onCancel();
  };
}

/* ---------- products ---------- */
var productView = { q: "", category: "", status: "", page: 1, perPage: 30, selected: {} };
function filteredProducts() {
  var catOrder = {};
  sortedItems("categories").forEach(function (c, i) { catOrder[c.slug] = i; });
  return DATA.products.slice().sort(function (a, b) {
    var ca = catOrder[a.categorySlug] == null ? 99 : catOrder[a.categorySlug];
    var cb = catOrder[b.categorySlug] == null ? 99 : catOrder[b.categorySlug];
    return ca - cb || (a.sort || 0) - (b.sort || 0);
  }).filter(function (p) {
    if (productView.category && p.categorySlug !== productView.category) return false;
    if (productView.status && p.status !== productView.status) return false;
    if (productView.q && (p.title + " " + p.slug + " " + p.categorySlug)
      .toLowerCase().indexOf(productView.q) === -1) return false;
    return true;
  });
}
function categoryTitle(slug) {
  var c = DATA.categories.filter(function (x) { return x.slug === slug; })[0];
  return c ? c.title : slug;
}
RENDERERS.products = function () {
  var items = filteredProducts();
  var pages = Math.max(1, Math.ceil(items.length / productView.perPage));
  if (productView.page > pages) productView.page = pages;
  if (productView.page < 1) productView.page = 1;
  var pageStart = (productView.page - 1) * productView.perPage;
  var pageEnd = Math.min(items.length, pageStart + productView.perPage);
  var selectedCount = Object.keys(productView.selected).length;
  var html = pageHead("Products",
    DATA.products.length + " sample designs. Picture-only clean cards on the store; " +
    "price display is " + (DATA.settings.priceDisplay ? "ON" : "OFF") + " in Settings.",
    '<button type="button" class="btn btn-primary" data-add-product>+ Add Product</button>');
  html += '<div class="toolbar"><div class="grow">' +
    '<input type="search" id="prodSearch" placeholder="Search products by title or slug" value="' +
    esc(productView.q) + '"></div>' +
    '<select id="prodCategory" aria-label="Filter by category"><option value="">All Categories</option>' +
    DATA.categories.map(function (c) {
      return '<option value="' + esc(c.slug) + '"' +
        (productView.category === c.slug ? " selected" : "") + ">" + esc(c.title) + "</option>";
    }).join("") + "</select>" +
    '<select id="prodStatus" aria-label="Filter by status">' +
    ["", "published", "draft"].map(function (s) {
      return '<option value="' + s + '"' + (productView.status === s ? " selected" : "") +
        ">" + (s || "All Statuses") + "</option>";
    }).join("") + "</select></div>";
  if (selectedCount) {
    html += '<div class="bulk-bar"><strong>' + selectedCount + ' selected</strong>' +
      '<select id="bulkStatus" aria-label="Bulk status"><option value="published">Set Published</option>' +
      '<option value="draft">Set Draft</option></select>' +
      '<button type="button" class="btn btn-primary btn-sm" data-bulk-apply>Apply</button>' +
      '<button type="button" class="btn btn-danger btn-sm" data-bulk-delete>Delete Selected</button>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-bulk-clear>Clear</button></div>';
  }
  if (!items.length) {
    html += '<div class="empty"><strong>No products match</strong>' +
      "Try a different search or filter, or add a new product.</div>";
    return html;
  }
  html += '<div class="row-list">' + items.slice(pageStart, pageEnd).map(function (p) {
    var price = DATA.settings.priceDisplay && p.price != null
      ? " - $" + p.price : "";
    return '<div class="row-card">' +
      '<input type="checkbox" class="select-box" data-select="' + esc(p.id) + '"' +
      (productView.selected[p.id] ? " checked" : "") +
      ' aria-label="Select ' + esc(p.title) + '">' +
      '<img class="row-thumb" src="' + esc(resolveImg((p.images || [])[0])) +
      '" alt="" loading="lazy">' +
      '<div class="row-main"><div class="row-title">' + esc(p.title) +
      visibilityPill(p) +
      (p.featured ? '<span class="pill blue">Featured</span>' : "") +
      (p.sample ? '<span class="pill sample">Sample</span>' : "") +
      '</div><div class="row-meta">' + esc(categoryTitle(p.categorySlug)) +
      (p.sport ? " - " + esc(p.sport) : "") + " - sort " + esc(p.sort) + price +
      "</div></div>" +
      '<div class="row-actions">' +
      '<button type="button" class="btn btn-ghost btn-sm" data-edit-product="' + esc(p.id) + '">Edit</button>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-duplicate-product="' + esc(p.id) + '">Duplicate</button>' +
      '<button type="button" class="icon-btn danger" data-delete-product="' + esc(p.id) + '" aria-label="Delete">&#10005;</button>' +
      "</div></div>";
  }).join("") + "</div>";
  html += '<nav class="pager" aria-label="Product pages">' +
    '<button type="button" class="btn btn-ghost btn-sm" data-page-prev' +
    (productView.page <= 1 ? " disabled" : "") + ">Previous</button>" +
    "<span>Page " + productView.page + " of " + pages + " - showing " +
    (items.length ? pageStart + 1 : 0) + "-" + pageEnd + " of " +
    items.length + " products</span>" +
    '<button type="button" class="btn btn-ghost btn-sm" data-page-next' +
    (productView.page >= pages ? " disabled" : "") + ">Next</button></nav>";
  return html;
};
BINDERS.products = function () {
  var search = $("#prodSearch");
  search.addEventListener("input", function () {
    productView.q = search.value.toLowerCase();
    productView.page = 1;
    var pos = search.selectionStart;
    render("products");
    var again = $("#prodSearch");
    again.focus();
    try { again.setSelectionRange(pos, pos); } catch (e) {}
  });
  $("#prodCategory").onchange = function (e) {
    productView.category = e.target.value; productView.page = 1; render("products");
  };
  $("#prodStatus").onchange = function (e) {
    productView.status = e.target.value; productView.page = 1; render("products");
  };
  $("[data-add-product]").onclick = function () { openProductEditor(null); };
  $$("[data-edit-product]").forEach(function (b) {
    b.onclick = function () {
      openProductEditor(DATA.products.filter(function (p) {
        return p.id === b.getAttribute("data-edit-product");
      })[0]);
    };
  });
  $$("[data-duplicate-product]").forEach(function (b) {
    b.onclick = function () {
      var p = DATA.products.filter(function (x) {
        return x.id === b.getAttribute("data-duplicate-product");
      })[0];
      var copy = clone(p);
      copy.id = uid("product");
      copy.slug = p.slug + "-copy";
      copy.file = copy.slug + ".html";
      copy.title = p.title + " (Copy)";
      copy.sort = DATA.products.length + 1;
      DATA.products.push(copy);
      persist("Duplicated Product", p.title);
      toast("Product duplicated.");
      render("products");
    };
  });
  $$("[data-delete-product]").forEach(function (b) {
    b.onclick = function () {
      var p = DATA.products.filter(function (x) {
        return x.id === b.getAttribute("data-delete-product");
      })[0];
      confirmDialog("Delete this product?",
        '"' + p.title + '" will be removed. This cannot be undone.', "Delete")
        .then(function (yes) {
          if (!yes) return;
          DATA.products = DATA.products.filter(function (x) { return x.id !== p.id; });
          delete productView.selected[p.id];
          persist("Deleted Product", p.title);
          toast("Product deleted.");
          render("products");
        });
    };
  });
  $$("[data-select]").forEach(function (box) {
    box.onchange = function () {
      var id = box.getAttribute("data-select");
      if (box.checked) productView.selected[id] = true;
      else delete productView.selected[id];
      render("products");
    };
  });
  var prevPage = $("[data-page-prev]");
  if (prevPage) prevPage.onclick = function () {
    if (productView.page > 1) { productView.page -= 1; render("products"); }
  };
  var nextPage = $("[data-page-next]");
  if (nextPage) nextPage.onclick = function () {
    productView.page += 1; render("products");
  };
  var apply = $("[data-bulk-apply]");
  if (apply) apply.onclick = function () {
    var status = $("#bulkStatus").value;
    var n = 0;
    DATA.products.forEach(function (p) {
      if (productView.selected[p.id]) { p.status = status; n++; }
    });
    productView.selected = {};
    persist("Bulk status change", n + " products set to " + status);
    toast(n + " products set to " + status + ".");
    render("products");
  };
  var bulkDelete = $("[data-bulk-delete]");
  if (bulkDelete) bulkDelete.onclick = function () {
    var n = Object.keys(productView.selected).length;
    confirmDialog("Delete " + n + " products?",
      "The selected products will be removed. This cannot be undone.", "Delete")
      .then(function (yes) {
        if (!yes) return;
        DATA.products = DATA.products.filter(function (p) {
          return !productView.selected[p.id];
        });
        productView.selected = {};
        persist("Bulk delete", n + " products deleted");
        toast(n + " products deleted.");
        render("products");
      });
  };
  var clear = $("[data-bulk-clear]");
  if (clear) clear.onclick = function () { productView.selected = {}; render("products"); };
};
function openProductEditor(product) {
  var isNew = !product;
  var draft = isNew ? {
    id: uid("product"), slug: "", file: "", title: "",
    categorySlug: DATA.categories.length ? DATA.categories[0].slug : "",
    sport: "", sizes: ["S", "M", "L", "XL", "2XL", "3XL"],
    colours: [{ name: "Blue", hex: "#0a5cad" }, { name: "Black", hex: "#10161c" },
      { name: "White", hex: "#ffffff" }],
    shortDescription: "", description: "", specs: [], images: [],
    featured: false, sort: DATA.products.length + 1, status: "draft",
    price: null, comparePrice: null, sample: true
  } : clone(product);
  var fields = [
    { key: "title", label: "Title", type: "text", required: true },
    { key: "slug", label: "Slug", type: "text", hint: "Product page address base. Auto-filled from the title if left empty." },
    { key: "categorySlug", label: "Category", type: "category" },
    { key: "sport", label: "Sport", type: "select",
      options: ["", "soccer", "baseball", "football", "basketball", "softball", "flagfootball", "volleyball"] },
    { key: "status", label: "Status", type: "select", options: ["published", "draft"] },
    { key: "sort", label: "Sort Order", type: "number" },
    { key: "price", label: "Price (USD, optional)", type: "number",
      hint: "Only shown on the store when price display is ON in Settings." },
    { key: "comparePrice", label: "Compare Price (USD, optional)", type: "number" },
    { key: "sizes", label: "Sizes (comma separated)", type: "csv" },
    { key: "shortDescription", label: "Short Description", type: "textarea" },
    { key: "description", label: "Description", type: "textarea" },
    { key: "specs", label: "Specifications (one per line)", type: "lines" },
    { key: "featured", label: "Featured product", type: "checkbox" },
    { key: "sample", label: "Sample design", type: "checkbox" }
  ];
  var root = $("#modalRoot");
  function galleryHtml() {
    if (!draft.images.length) return '<p class="row-meta">No images yet. Upload or pick from media.</p>';
    return '<div class="gallery-edit">' + draft.images.map(function (img, i) {
      return '<div class="gallery-item"><img src="' + esc(resolveImg(img)) + '" alt="">' +
        '<div class="g-actions">' +
        '<button type="button" class="icon-btn" data-img-move="-1" data-i="' + i + '" aria-label="Move image left">&#8592;</button>' +
        '<button type="button" class="icon-btn" data-img-move="1" data-i="' + i + '" aria-label="Move image right">&#8594;</button>' +
        '<button type="button" class="icon-btn danger" data-img-remove="' + i + '" aria-label="Remove image">&#10005;</button>' +
        "</div></div>";
    }).join("") + "</div>";
  }
  function coloursHtml() {
    return draft.colours.map(function (c, i) {
      return '<div class="toolbar" data-colour-row="' + i + '">' +
        '<input type="text" data-colour-name value="' + esc(c.name) +
        '" placeholder="Colour name" aria-label="Colour name">' +
        '<input type="text" data-colour-hex value="' + esc(c.hex) +
        '" placeholder="#0a5cad" aria-label="Colour hex" style="max-width:140px">' +
        '<button type="button" class="icon-btn danger" data-colour-remove="' + i +
        '" aria-label="Remove colour">&#10005;</button></div>';
    }).join("");
  }
  root.innerHTML =
    '<div class="modal-scrim"><form class="modal" id="productForm">' +
    "<h2>" + (isNew ? "Add Product" : "Edit Product") + "</h2>" +
    '<p class="modal-sub">First image is the card picture. Reorder with the arrows.</p>' +
    '<div class="form-grid">' +
    fields.map(function (f) { return fieldHtml(f, draft[f.key]); }).join("") +
    "</div>" +
    "<label>Colours</label><div id=\"colourRows\">" + coloursHtml() + "</div>" +
    '<button type="button" class="btn btn-ghost btn-sm" data-colour-add>+ Add Colour</button>' +
    "<label style=\"margin-top:18px\">Images</label><div id=\"galleryBox\">" + galleryHtml() + "</div>" +
    '<div class="quick-row">' +
    '<span class="btn btn-ghost btn-sm file-btn">Upload Image' +
    '<input type="file" accept="image/*" multiple data-product-upload></span>' +
    '<button type="button" class="btn btn-ghost btn-sm" data-product-pick>Choose From Media</button>' +
    "</div>" +
    '<div class="modal-actions"><button type="button" class="btn btn-ghost" data-cancel>Cancel</button>' +
    '<button type="submit" class="btn btn-primary">Save Product</button></div>' +
    "</form></div>";
  function refreshGallery() {
    $("#galleryBox").innerHTML = galleryHtml();
    bindGallery();
  }
  function bindGallery() {
    $$("[data-img-move]", root).forEach(function (b) {
      b.onclick = function () {
        var i = parseInt(b.getAttribute("data-i"), 10);
        var j = i + parseInt(b.getAttribute("data-img-move"), 10);
        if (j < 0 || j >= draft.images.length) return;
        var t = draft.images[i]; draft.images[i] = draft.images[j]; draft.images[j] = t;
        refreshGallery();
      };
    });
    $$("[data-img-remove]", root).forEach(function (b) {
      b.onclick = function () {
        draft.images.splice(parseInt(b.getAttribute("data-img-remove"), 10), 1);
        refreshGallery();
      };
    });
  }
  function bindColours() {
    $$("[data-colour-remove]", root).forEach(function (b) {
      b.onclick = function () {
        readColours();
        draft.colours.splice(parseInt(b.getAttribute("data-colour-remove"), 10), 1);
        $("#colourRows").innerHTML = coloursHtml();
        bindColours();
      };
    });
  }
  function readColours() {
    draft.colours = $$("[data-colour-row]", root).map(function (row) {
      return {
        name: $("[data-colour-name]", row).value.trim(),
        hex: $("[data-colour-hex]", row).value.trim() || "#0a5cad"
      };
    }).filter(function (c) { return c.name; });
  }
  bindGallery();
  bindColours();
  $("[data-colour-add]", root).onclick = function () {
    readColours();
    draft.colours.push({ name: "", hex: "#0a5cad" });
    $("#colourRows").innerHTML = coloursHtml();
    bindColours();
  };
  $("[data-product-upload]", root).addEventListener("change", function (e) {
    var files = Array.prototype.slice.call(e.target.files);
    files.reduce(function (chain, file) {
      return chain.then(function () {
        return uploadImage(file).then(function (path) { draft.images.push(path); });
      });
    }, Promise.resolve()).then(function () {
      refreshGallery();
      toast("Image uploaded.");
    }).catch(function (err) { toast(err.message, true); });
  });
  $("[data-product-pick]", root).onclick = function () {
    var form = $("#productForm");
    fields.forEach(function (f) { draft[f.key] = readField(form, f); });
    readColours();
    openMediaPicker(function (path) {
      draft.images.push(path);
      openProductEditor(draft);
    }, function () {
      openProductEditor(draft);
    });
  };
  $("[data-cancel]", root).onclick = function () { root.innerHTML = ""; };
  $("#productForm").onsubmit = function (e) {
    e.preventDefault();
    var form = e.target;
    fields.forEach(function (f) { draft[f.key] = readField(form, f); });
    readColours();
    if (!draft.slug) draft.slug = slugify(draft.title);
    draft.file = draft.slug + ".html";
    var exists = DATA.products.some(function (p) { return p.id === draft.id; });
    if (exists) {
      var idx = DATA.products.map(function (p) { return p.id; }).indexOf(draft.id);
      DATA.products[idx] = draft;
    } else {
      DATA.products.push(draft);
    }
    persist((exists ? "Edited Product" : "Added Product"), draft.title);
    root.innerHTML = "";
    toast("Product saved.");
    render("products");
  };
}

/* ---------- quote inbox + newsletter ---------- */
RENDERERS.quotes = function () {
  var html = pageHead("Quote Inbox",
    "Quote requests from the store form. In preview mode these arrive through " +
    "the submissions store the storefront integration writes; production stores them in the database.");
  if (!DATA.quotes.length) {
    return html + '<div class="empty"><strong>No quote requests yet</strong>' +
      "New requests will appear here as soon as customers send them.</div>";
  }
  return html + '<div class="row-list">' + DATA.quotes.map(function (q) {
    return '<div class="row-card"><div class="row-main">' +
      '<div class="row-title">' + esc(q.name || "Quote request") +
      (q.status === "new" ? '<span class="pill new">New</span>' :
        '<span class="pill off">' + esc(q.status || "read") + "</span>") + "</div>" +
      '<div class="row-meta">' + esc([q.sport, q.email, q.phone, fmtDate(q.createdAt)]
        .filter(Boolean).join(" - ")) + "</div>" +
      ((q.garment || q.quantity || q.sizes || q.colours)
        ? '<div class="row-meta">' + esc([
            q.garment, q.quantity ? "Qty " + q.quantity : "",
            q.sizes ? "Sizes " + q.sizes : "",
            q.colours ? "Colours " + q.colours : ""]
            .filter(Boolean).join(" - ")) + "</div>" : "") +
      (q.notes ? '<div class="row-meta">' + esc(q.notes) + "</div>" : "") +
      '</div><div class="row-actions">' +
      '<select data-quote-status="' + esc(q.id) + '" aria-label="Quote status" style="width:auto;margin-top:0">' +
      ["new", "read", "replied", "closed"].map(function (s) {
        return '<option value="' + s + '"' + (q.status === s ? " selected" : "") + ">" + s + "</option>";
      }).join("") + "</select>" +
      '<button type="button" class="icon-btn danger" data-quote-delete="' + esc(q.id) +
      '" aria-label="Delete quote">&#10005;</button></div></div>';
  }).join("") + "</div>";
};
BINDERS.quotes = function () {
  $$("[data-quote-status]").forEach(function (sel) {
    sel.onchange = function () {
      var q = DATA.quotes.filter(function (x) {
        return x.id === sel.getAttribute("data-quote-status");
      })[0];
      q.status = sel.value;
      persist("Quote status", (q.name || q.id) + " -> " + sel.value);
      toast("Quote marked " + sel.value + ".");
      render("quotes");
    };
  });
  $$("[data-quote-delete]").forEach(function (b) {
    b.onclick = function () {
      confirmDialog("Delete this quote request?", "This cannot be undone.", "Delete")
        .then(function (yes) {
          if (!yes) return;
          var qid = b.getAttribute("data-quote-delete");
          DATA.quotes = DATA.quotes.filter(function (x) {
            return x.id !== qid;
          });
          purgeSubmission("quotes", qid);
          apiDeleteItem("quotes", qid);
          persist("Deleted quote request", "");
          toast("Quote deleted.");
          render("quotes");
        });
    };
  });
};
RENDERERS.newsletter = function () {
  var html = pageHead("Newsletter Subscribers",
    "Emails collected by the Home newsletter form.",
    '<button type="button" class="btn btn-dark" data-export-csv>Export CSV</button>');
  if (!DATA.newsletterSubscribers.length) {
    return html + '<div class="empty"><strong>No subscribers yet</strong>' +
      "Subscribers will appear here when the newsletter form is connected.</div>";
  }
  return html + '<div class="row-list">' + DATA.newsletterSubscribers.map(function (n) {
    return '<div class="row-card"><div class="row-main">' +
      '<div class="row-title">' + esc(n.email) + "</div>" +
      '<div class="row-meta">' + esc(fmtDate(n.createdAt)) + "</div></div>" +
      '<div class="row-actions"><button type="button" class="icon-btn danger" ' +
      'data-sub-delete="' + esc(n.id || n.email) + '" aria-label="Delete subscriber">&#10005;</button></div></div>';
  }).join("") + "</div>";
};
BINDERS.newsletter = function () {
  $("[data-export-csv]").onclick = function () {
    var csv = "email,subscribed_at\n" + DATA.newsletterSubscribers.map(function (n) {
      return '"' + String(n.email).replace(/"/g, '""') + '","' + (n.createdAt || "") + '"';
    }).join("\n");
    downloadFile("newsletter-subscribers.csv", csv, "text/csv");
    toast("CSV exported.");
  };
  $$("[data-sub-delete]").forEach(function (b) {
    b.onclick = function () {
      var key = b.getAttribute("data-sub-delete");
      confirmDialog("Remove this subscriber?", "This cannot be undone.", "Remove")
        .then(function (yes) {
          if (!yes) return;
          var gone = DATA.newsletterSubscribers.filter(function (n) {
            return (n.id || n.email) === key;
          })[0];
          DATA.newsletterSubscribers = DATA.newsletterSubscribers.filter(function (n) {
            return (n.id || n.email) !== key;
          });
          purgeSubmission("newsletter", key);
          if (gone && gone.email) purgeSubmission("newsletter", gone.email);
          apiDeleteItem("newsletterSubscribers", gone && gone.id);
          persist("Removed subscriber", key);
          toast("Subscriber removed.");
          render("newsletter");
        });
    };
  });
};
function downloadFile(name, content, type) {
  var blob = new Blob([content], { type: type || "application/json" });
  var a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 400);
}

/* ---------- media library ---------- */
var mediaView = { q: "", shown: 60 };
RENDERERS.media = function () {
  var items = DATA.media.filter(function (m) {
    return !mediaView.q ||
      (m.name + " " + m.path).toLowerCase().indexOf(mediaView.q) !== -1;
  });
  var html = pageHead("Media Library",
    DATA.media.length + " images. Uploads in preview mode live in this browser (IndexedDB, max 1.5 MB each); production uploads go to the server.",
    '<span class="btn btn-primary file-btn">Upload Image' +
    '<input type="file" accept="image/*" multiple data-media-upload></span>');
  html += '<div class="toolbar"><div class="grow">' +
    '<input type="search" id="mediaSearch" placeholder="Search media by name or path" value="' +
    esc(mediaView.q) + '"></div></div>';
  if (!items.length) {
    return html + '<div class="empty"><strong>No media matches</strong>Upload an image or try another search.</div>';
  }
  html += '<div class="media-grid">' + items.slice(0, mediaView.shown).map(function (m) {
    return '<div class="media-card"><img src="' + esc(resolveImg(m.path)) +
      '" alt="' + esc(m.alt || "") + '" loading="lazy">' +
      '<p class="m-name">' + esc(m.name) + '</p><p class="m-path">' + esc(m.path) + "</p>" +
      '<div class="row-actions">' +
      '<button type="button" class="btn btn-ghost btn-sm" data-media-copy="' + esc(m.path) + '">Copy Path</button>' +
      '<button type="button" class="icon-btn danger" data-media-delete="' + esc(m.id) +
      '" aria-label="Delete media">&#10005;</button></div></div>';
  }).join("") + "</div>";
  html += '<p class="more-row">Showing ' + Math.min(mediaView.shown, items.length) +
    " of " + items.length +
    (items.length > mediaView.shown
      ? ' <button type="button" class="btn btn-dark" data-media-more>Show More</button>' : "") +
    "</p>";
  return html;
};
BINDERS.media = function () {
  var search = $("#mediaSearch");
  search.addEventListener("input", function () {
    mediaView.q = search.value.toLowerCase();
    mediaView.shown = 60;
    var pos = search.selectionStart;
    render("media");
    var again = $("#mediaSearch");
    again.focus();
    try { again.setSelectionRange(pos, pos); } catch (e) {}
  });
  $("[data-media-upload]").addEventListener("change", function (e) {
    var files = Array.prototype.slice.call(e.target.files);
    files.reduce(function (chain, file) {
      return chain.then(function () { return uploadImage(file); });
    }, Promise.resolve()).then(function () {
      toast(files.length + " image(s) uploaded.");
      render("media");
    }).catch(function (err) { toast(err.message, true); });
  });
  $$("[data-media-copy]").forEach(function (b) {
    b.onclick = function () {
      var path = b.getAttribute("data-media-copy");
      if (navigator.clipboard) navigator.clipboard.writeText(path);
      toast("Path copied: " + path);
    };
  });
  $$("[data-media-delete]").forEach(function (b) {
    b.onclick = function () {
      var m = DATA.media.filter(function (x) {
        return x.id === b.getAttribute("data-media-delete");
      })[0];
      confirmDialog("Delete this media item?",
        '"' + m.name + '" will be removed from the library. Pages already using it will lose the image.',
        "Delete").then(function (yes) {
        if (!yes) return;
        DATA.media = DATA.media.filter(function (x) { return x.id !== m.id; });
        if (m.path.indexOf("idb:") === 0) idbDelete(m.path.slice(4));
        persist("Deleted media", m.name);
        toast("Media deleted.");
        render("media");
      });
    };
  });
  var more = $("[data-media-more]");
  if (more) more.onclick = function () { mediaView.shown += 60; render("media"); };
};

/* ---------- pages ---------- */
RENDERERS.pages = function () {
  var p = DATA.pages;
  function card(title, inner) {
    return '<form class="card" data-page-form><h2>' + esc(title) + "</h2>" + inner +
      '<button type="submit" class="btn btn-primary">Save ' + esc(title) + "</button></form>";
  }
  function text(label, name, value) {
    return "<label>" + esc(label) + '<input type="text" name="' + name +
      '" value="' + esc(value || "") + '"></label>';
  }
  function area(label, name, value) {
    return "<label>" + esc(label) + '<textarea name="' + name + '">' +
      esc(value || "") + "</textarea></label>";
  }
  var stepsText = (p.ordering.steps || []).map(function (s) {
    return s.number + " | " + s.title + " | " + s.text;
  }).join("\n");
  var sizeText = (p.sizeGuide.rows || []).map(function (r) {
    return r.join(" | ");
  }).join("\n");
  return pageHead("Pages", "Text for the About, Ordering, Size Guide, Contact and index pages, plus the footer.") +
    card("About Page",
      text("Heading", "about_heading", p.about.heading) +
      area("Body (blank line between paragraphs)", "about_body", p.about.body) +
      text("Image Path", "about_image", p.about.image) +
      text("Button Label", "about_ctaLabel", p.about.ctaLabel) +
      text("Button Link", "about_ctaHref", p.about.ctaHref)) +
    card("Ordering Page",
      text("Heading", "ordering_heading", p.ordering.heading) +
      text("Intro", "ordering_intro", p.ordering.intro) +
      area("Steps (one per line: number | title | text)", "ordering_steps", stepsText)) +
    card("Size Guide Page",
      text("Heading", "sizeGuide_heading", p.sizeGuide.heading) +
      text("Note", "sizeGuide_note", p.sizeGuide.note) +
      area("Rows (one per line: size | chest | waist)", "sizeGuide_rows", sizeText)) +
    card("Contact Page",
      text("Heading", "contact_heading", p.contact.heading) +
      area("Body", "contact_body", p.contact.body)) +
    card("Index Pages",
      text("Sports Heading", "sports_heading", p.sports.heading) +
      area("Sports Intro", "sports_intro", p.sports.intro) +
      text("Catalogue Heading", "catalogue_heading", p.catalogue.heading) +
      text("Catalogue Intro", "catalogue_intro", p.catalogue.intro) +
      area("Catalogue Note", "catalogue_note", p.catalogue.note) +
      text("Collections Heading", "collections_heading", p.collections.heading) +
      area("Collections Intro", "collections_intro", p.collections.intro) +
      text("Uniforms Heading", "uniforms_heading", p.uniforms.heading) +
      area("Uniforms Intro", "uniforms_intro", p.uniforms.intro)) +
    card("Footer",
      area("About Text", "footer_aboutText", p.footer.aboutText) +
      area("Contact Text", "footer_contactText", p.footer.contactText) +
      area("Samples Line", "footer_samplesLine", p.footer.samplesLine) +
      text("Credit Text", "footer_creditText", p.footer.creditText) +
      text("Credit Link", "footer_creditHref", p.footer.creditHref));
};
BINDERS.pages = function () {
  $$("[data-page-form]").forEach(function (form) {
    form.onsubmit = function (e) {
      e.preventDefault();
      var f = form.elements;
      function set(page, key, name) {
        if (f[name]) DATA.pages[page][key] = f[name].value.trim();
      }
      ["heading", "body", "image", "ctaLabel", "ctaHref"].forEach(function (k) {
        set("about", k, "about_" + k);
      });
      set("ordering", "heading", "ordering_heading");
      set("ordering", "intro", "ordering_intro");
      if (f.ordering_steps) {
        DATA.pages.ordering.steps = f.ordering_steps.value.split("\n")
          .filter(Boolean).map(function (line) {
            var parts = line.split("|").map(function (s) { return s.trim(); });
            return { number: parts[0] || "", title: parts[1] || "", text: parts[2] || "" };
          });
      }
      set("sizeGuide", "heading", "sizeGuide_heading");
      set("sizeGuide", "note", "sizeGuide_note");
      if (f.sizeGuide_rows) {
        DATA.pages.sizeGuide.rows = f.sizeGuide_rows.value.split("\n")
          .filter(Boolean).map(function (line) {
            return line.split("|").map(function (s) { return s.trim(); });
          });
      }
      set("contact", "heading", "contact_heading");
      set("contact", "body", "contact_body");
      ["sports", "catalogue", "collections", "uniforms"].forEach(function (page) {
        ["heading", "intro", "note"].forEach(function (k) {
          set(page, k, page + "_" + k);
        });
      });
      ["aboutText", "contactText", "samplesLine", "creditText", "creditHref"]
        .forEach(function (k) { set("footer", k, "footer_" + k); });
      persist("Edited Pages", "");
      toast("Page content saved.");
    };
  });
};

/* ---------- settings ---------- */
RENDERERS.settings = function () {
  var s = DATA.settings;
  function text(label, name, value, hint) {
    return "<label>" + esc(label) +
      (hint ? '<span class="hint">' + esc(hint) + "</span>" : "") +
      '<input type="text" name="' + name + '" value="' + esc(value || "") + '"></label>';
  }
  return pageHead("Settings", "Store identity, contact details, announcement bar, SEO and price display.") +
    '<form class="card" id="settingsForm"><h2>Store Identity</h2><div class="form-grid">' +
    text("Brand Name", "brandName", s.brandName) +
    text("Tagline", "tagline", s.tagline) +
    text("Logo Path", "logo", s.logo) +
    text("White Logo Path (footer)", "logoWhite", s.logoWhite) +
    "</div></form>" +
    '<form class="card" id="contactForm"><h2>Contact + Socials</h2><div class="form-grid">' +
    text("WhatsApp Number", "whatsappDisplay",
      s.whatsappDisplay || s.whatsappNumber,
      "Shown on the store, with country code, e.g. +1 (406) 743-8678. " +
      "The wa.me link is built from this number automatically.") +
    text("Email", "email", s.email, "Leave empty until the client confirms an email.") +
    text("Facebook URL", "facebook", s.socials.facebook) +
    text("Instagram URL", "instagram", s.socials.instagram) +
    text("TikTok URL", "tiktok", s.socials.tiktok) +
    text("YouTube URL", "youtube", s.socials.youtube) +
    "</div></form>" +
    '<form class="card" id="announceForm"><h2>Announcement Bar</h2>' +
    '<label class="check-row"><input type="checkbox" name="enabled"' +
    (s.announcement.enabled ? " checked" : "") + "> Show announcement bar</label>" +
    '<div class="form-grid">' +
    text("Text", "text", s.announcement.text) +
    text("Subtext", "subtext", s.announcement.subtext) +
    text("Link", "link", s.announcement.link) +
    "</div></form>" +
    '<form class="card" id="seoForm"><h2>SEO + Prices</h2>' +
    text("SEO Title", "seoTitle", s.seo.title) +
    "<label>SEO Description<textarea name=\"seoDescription\">" +
    esc(s.seo.description) + "</textarea></label>" +
    '<label class="check-row"><input type="checkbox" name="priceDisplay"' +
    (s.priceDisplay ? " checked" : "") +
    "> Show prices on the store (clean cards when off)</label>" +
    '<div class="form-grid">' +
    text("Currency", "currency", s.currency) +
    text("Price Note (when prices are hidden)", "priceNote", s.priceNote) +
    "</div></form>" +
    '<button type="button" class="btn btn-primary" id="saveSettings">Save All Settings</button>';
};
BINDERS.settings = function () {
  $("#saveSettings").onclick = function () {
    var s = DATA.settings;
    /* WhatsApp is ONE field (v25): the display number drives the
       wa.me digits, so a one-field edit always takes effect. An
       empty or invalid number (under 7 or over 15 digits) stops the
       save with a clear message and changes nothing, so the store
       never ends up with a broken wa.me link. */
    var waInput = $("#contactForm").elements.whatsappDisplay;
    var waDisplay = waInput.value.trim();
    var waDigits = waDisplay.replace(/\D/g, "");
    if (waDigits.length < 7 || waDigits.length > 15) {
      toast("WhatsApp number needs 7 to 15 digits including the " +
        "country code, e.g. +1 (406) 743-8678. Nothing was saved.", true);
      waInput.focus();
      return;
    }
    var a = $("#settingsForm").elements;
    s.brandName = a.brandName.value.trim();
    s.tagline = a.tagline.value.trim();
    s.logo = a.logo.value.trim();
    s.logoWhite = a.logoWhite.value.trim();
    var c = $("#contactForm").elements;
    s.whatsappDisplay = waDisplay;
    s.whatsappNumber = waDigits;
    s.whatsappLink = "https://wa.me/" + waDigits;
    s.email = c.email.value.trim();
    ["facebook", "instagram", "tiktok", "youtube"].forEach(function (k) {
      s.socials[k] = c[k].value.trim();
    });
    var n = $("#announceForm").elements;
    s.announcement = {
      enabled: n.enabled.checked, text: n.text.value.trim(),
      subtext: n.subtext.value.trim(), link: n.link.value.trim()
    };
    var seo = $("#seoForm").elements;
    s.seo = { title: seo.seoTitle.value.trim(), description: seo.seoDescription.value.trim() };
    s.priceDisplay = seo.priceDisplay.checked;
    s.currency = seo.currency.value.trim() || "USD";
    s.priceNote = seo.priceNote.value.trim();
    persist("Edited Settings", "priceDisplay=" + s.priceDisplay);
    toast("Settings saved.");
    render("settings");
  };
};

/* ---------- users + password ---------- */
RENDERERS.users = function () {
  var html = pageHead("Users", "Admin accounts. Passwords are stored hashed, never in plain text.",
    '<button type="button" class="btn btn-primary" data-add-user>+ Add User</button>');
  html += '<div class="row-list">' + DATA.users.map(function (u) {
    return '<div class="row-card"><span class="row-thumb text">' +
      esc((u.username || "?").charAt(0).toUpperCase()) + "</span>" +
      '<div class="row-main"><div class="row-title">' + esc(u.displayName || u.username) +
      '<span class="pill blue">' + esc(u.role) + "</span>" +
      (u.active === false ? '<span class="pill off">Inactive</span>' : "") +
      (u.mustChangePassword ? '<span class="pill sample">Must change password</span>' : "") +
      '</div><div class="row-meta">Username: ' + esc(u.username) + "</div></div>" +
      '<div class="row-actions">' +
      '<button type="button" class="btn btn-ghost btn-sm" data-reset-pw="' + esc(u.id) + '">Reset Password</button>' +
      (u.username !== SESSION.username
        ? '<button type="button" class="btn btn-ghost btn-sm" data-toggle-user="' + esc(u.id) + '">' +
          (u.active === false ? "Activate" : "Deactivate") + "</button>" +
          '<button type="button" class="icon-btn danger" data-delete-user="' + esc(u.id) +
          '" aria-label="Delete user">&#10005;</button>'
        : "") +
      "</div></div>";
  }).join("") + "</div>";
  html += '<form class="card" id="changePwForm" style="margin-top:22px">' +
    "<h2>Change My Password</h2>" +
    "<label>Current Password<input type=\"password\" name=\"current\" autocomplete=\"current-password\" required></label>" +
    "<label>New Password<span class=\"hint\">At least 10 characters.</span>" +
    "<input type=\"password\" name=\"next\" autocomplete=\"new-password\" required></label>" +
    "<label>Repeat New Password<input type=\"password\" name=\"repeat\" autocomplete=\"new-password\" required></label>" +
    '<button type="submit" class="btn btn-dark">Change Password</button></form>';
  return html;
};
function setUserPassword(user, password) {
  if (CFG.mode === "api") {
    return apiFetch("users/password", {
      method: "POST",
      body: { userId: user.id, password: password }
    }).then(function () {
      user.mustChangePassword = user.username !== SESSION.username;
    });
  }
  user.passwordSalt = newSalt();
  user.passwordHash = passwordHash(user.passwordSalt, password);
  user.mustChangePassword = user.username !== SESSION.username;
  return Promise.resolve();
}
BINDERS.users = function () {
  $("[data-add-user]").onclick = function () {
    var root = $("#modalRoot");
    root.innerHTML =
      '<div class="modal-scrim"><form class="modal" id="userForm"><h2>Add User</h2>' +
      '<p class="modal-sub">The new user must change this password on first production login.</p>' +
      "<label>Username<input type=\"text\" name=\"username\" required></label>" +
      "<label>Display Name<input type=\"text\" name=\"displayName\"></label>" +
      "<label>Role<select name=\"role\"><option value=\"admin\">admin</option>" +
      "<option value=\"editor\">editor</option></select></label>" +
      "<label>Temporary Password<input type=\"password\" name=\"password\" required></label>" +
      '<div class="modal-actions"><button type="button" class="btn btn-ghost" data-cancel>Cancel</button>' +
      '<button type="submit" class="btn btn-primary">Add User</button></div></form></div>';
    $("[data-cancel]", root).onclick = function () { root.innerHTML = ""; };
    $("#userForm").onsubmit = function (e) {
      e.preventDefault();
      var f = e.target.elements;
      var username = f.username.value.trim();
      if (DATA.users.some(function (u) { return u.username === username; })) {
        toast("That username already exists.", true);
        return;
      }
      if (f.password.value.length < 10) {
        toast("Password must be at least 10 characters.", true);
        return;
      }
      var user = {
        id: uid("user"), username: username,
        displayName: f.displayName.value.trim() || username,
        role: f.role.value, active: true, mustChangePassword: true,
        passwordSalt: "", passwordHash: ""
      };
      var create = CFG.mode === "api"
        ? apiFetch("users", { method: "POST", body: {
            username: username, displayName: user.displayName,
            role: user.role, password: f.password.value
          } }).then(function (res) { user.id = res.user.id; })
        : setUserPassword(user, f.password.value);
      create.then(function () {
        user.mustChangePassword = true;
        DATA.users.push(user);
        persist("Added user", username);
        root.innerHTML = "";
        toast("User added.");
        render("users");
      }).catch(function (err) { toast(err.message, true); });
    };
  };
  $$("[data-reset-pw]").forEach(function (b) {
    b.onclick = function () {
      var user = DATA.users.filter(function (u) {
        return u.id === b.getAttribute("data-reset-pw");
      })[0];
      var root = $("#modalRoot");
      root.innerHTML =
        '<div class="modal-scrim"><form class="modal" id="resetForm"><h2>Reset Password</h2>' +
        '<p class="modal-sub">Set a temporary password for ' + esc(user.username) +
        ". They must change it on next production login.</p>" +
        "<label>Temporary Password<input type=\"password\" name=\"password\" required></label>" +
        '<div class="modal-actions"><button type="button" class="btn btn-ghost" data-cancel>Cancel</button>' +
        '<button type="submit" class="btn btn-primary">Reset Password</button></div></form></div>';
      $("[data-cancel]", root).onclick = function () { root.innerHTML = ""; };
      $("#resetForm").onsubmit = function (e) {
        e.preventDefault();
        var pw = e.target.elements.password.value;
        if (pw.length < 10) { toast("Password must be at least 10 characters.", true); return; }
        setUserPassword(user, pw).then(function () {
          user.mustChangePassword = true;
          persist("Reset password", user.username);
          root.innerHTML = "";
          toast("Password reset for " + user.username + ".");
          render("users");
        }).catch(function (err) { toast(err.message, true); });
      };
    };
  });
  $$("[data-toggle-user]").forEach(function (b) {
    b.onclick = function () {
      var user = DATA.users.filter(function (u) {
        return u.id === b.getAttribute("data-toggle-user");
      })[0];
      user.active = user.active === false ? true : false;
      persist(user.active ? "Activated user" : "Deactivated user", user.username);
      toast("User " + (user.active ? "activated" : "deactivated") + ".");
      render("users");
    };
  });
  $$("[data-delete-user]").forEach(function (b) {
    b.onclick = function () {
      var user = DATA.users.filter(function (u) {
        return u.id === b.getAttribute("data-delete-user");
      })[0];
      var admins = DATA.users.filter(function (u) {
        return u.role === "admin" && u.active !== false;
      });
      if (user.role === "admin" && admins.length <= 1) {
        toast("You cannot delete the last active admin.", true);
        return;
      }
      confirmDialog("Delete this user?",
        '"' + user.username + '" will lose admin access. This cannot be undone.', "Delete")
        .then(function (yes) {
          if (!yes) return;
          DATA.users = DATA.users.filter(function (u) { return u.id !== user.id; });
          persist("Deleted user", user.username);
          toast("User deleted.");
          render("users");
        });
    };
  });
  $("#changePwForm").onsubmit = function (e) {
    e.preventDefault();
    var f = e.target.elements;
    var me = currentUser();
    if (f.next.value.length < 10) { toast("New password must be at least 10 characters.", true); return; }
    if (f.next.value !== f.repeat.value) { toast("New passwords do not match.", true); return; }
    var verify;
    if (CFG.mode === "api") {
      verify = apiFetch("users/change-password", {
        method: "POST",
        body: { currentPassword: f.current.value, newPassword: f.next.value }
      });
    } else {
      verify = passwordHash(me.passwordSalt || "", f.current.value) === me.passwordHash
        ? setUserPassword(me, f.next.value)
        : Promise.reject(new Error("Current password is wrong."));
    }
    verify.then(function () {
      me.mustChangePassword = false;
      persist("Changed own password", me.username);
      toast("Password changed.");
      render("users");
    }).catch(function (err) { toast(err.message, true); });
  };
};
function renderForcePasswordChange() {
  CURRENT = "users";
  buildNav();
  $("#main").innerHTML = '<div class="view">' +
    pageHead("Change Your Password",
      "This account still uses its temporary password. Set a new password to continue.") +
    '<form class="card" id="forcePwForm">' +
    "<label>Temporary Password<input type=\"password\" name=\"current\" autocomplete=\"current-password\" required></label>" +
    "<label>New Password<span class=\"hint\">At least 10 characters.</span>" +
    "<input type=\"password\" name=\"next\" autocomplete=\"new-password\" required></label>" +
    "<label>Repeat New Password<input type=\"password\" name=\"repeat\" autocomplete=\"new-password\" required></label>" +
    '<button type="submit" class="btn btn-primary">Set New Password</button></form></div>';
  $("#forcePwForm").onsubmit = function (e) {
    e.preventDefault();
    var f = e.target.elements;
    if (f.next.value.length < 10) { toast("New password must be at least 10 characters.", true); return; }
    if (f.next.value !== f.repeat.value) { toast("New passwords do not match.", true); return; }
    apiFetch("users/change-password", {
      method: "POST",
      body: { currentPassword: f.current.value, newPassword: f.next.value }
    }).then(function () {
      SESSION.mustChangePassword = false;
      var me = currentUser();
      if (me) me.mustChangePassword = false;
      toast("Password changed. Welcome in.");
      if (DATA) {
        persist("Changed temporary password", SESSION.username);
        render("dashboard");
        return null;
      }
      /* First login: the document was blocked until now. Load it,
         then show the dashboard. */
      return apiFetch("admin-store").then(function (r) {
        DATA = r.document;
        var me2 = currentUser();
        if (me2) me2.mustChangePassword = false;
        persist("Changed temporary password", SESSION.username);
        buildNav();
        render("dashboard");
      });
    }).catch(function (err) { toast(err.message, true); });
  };
}

/* ---------- backup ---------- */
RENDERERS.backup = function () {
  return pageHead("Backup",
    "Export the full store document as JSON, import a previous export, or reset preview data back to the seed.") +
    '<div class="card"><h2>Export</h2>' +
    "<p>Full backup includes content, settings, quotes, subscribers and user password hashes. Keep the file private.</p>" +
    '<div class="quick-row">' +
    '<button type="button" class="btn btn-primary" data-export-full>Export Full Backup JSON</button>' +
    '<button type="button" class="btn btn-ghost" data-export-public>Export Storefront Document</button>' +
    "</div></div>" +
    '<div class="card"><h2>Import</h2>' +
    "<p>Importing replaces the current store document. Export a backup first if you are not sure.</p>" +
    '<span class="btn btn-dark file-btn">Import Backup JSON' +
    '<input type="file" accept="application/json,.json" data-import></span></div>' +
    (CFG.mode === "preview"
      ? '<div class="card"><h2>Reset Preview</h2>' +
        "<p>Clears this browser's preview edits and reloads the seed data. Uploaded preview images are removed from the library list.</p>" +
        '<button type="button" class="btn btn-danger" data-reset-seed>Reset To Seed</button></div>'
      : "");
};
BINDERS.backup = function () {
  $("[data-export-full]").onclick = function () {
    downloadFile("sport-uniforms-360-backup.json",
      JSON.stringify(DATA, null, 1), "application/json");
    persist("Exported backup", "");
    toast("Backup exported.");
  };
  $("[data-export-public]").onclick = function () {
    downloadFile("sport-uniforms-360-storefront.json",
      JSON.stringify(publicDocument(), null, 1), "application/json");
    toast("Storefront document exported.");
  };
  $("[data-import]").addEventListener("change", function (e) {
    var file = e.target.files[0];
    if (!file) return;
    file.text().then(function (text) {
      var doc = JSON.parse(text);
      var required = ["settings", "products", "categories", "heroSlides", "homeSections"];
      var missing = required.filter(function (k) { return !doc[k]; });
      if (missing.length) {
        throw new Error("That file is missing: " + missing.join(", "));
      }
      return confirmDialog("Import this backup?",
        "The current store document will be replaced by the file contents.", "Import")
        .then(function (yes) {
          if (!yes) return;
          if (!doc.users || !doc.users.length) doc.users = DATA.users;
          doc.quotes = doc.quotes || [];
          doc.newsletterSubscribers = doc.newsletterSubscribers || [];
          doc.activityLog = doc.activityLog || [];
          DATA = doc;
          persist("Imported backup", file.name);
          toast("Backup imported.");
          render("dashboard");
        });
    }).catch(function (err) { toast("Import failed: " + err.message, true); });
  });
  var reset = $("[data-reset-seed]");
  if (reset) reset.onclick = function () {
    confirmDialog("Reset preview to seed?",
      "All preview edits in this browser will be cleared.", "Reset")
      .then(function (yes) {
        if (!yes) return;
        try {
          localStorage.removeItem(LS_DATA);
          localStorage.removeItem(LS_OVERRIDE);
          localStorage.removeItem(LS_SUBMISSIONS);
        } catch (e) {}
        DATA = null;
        loadPreviewData().then(function () {
          /* Seeding persists an override; drop it so the storefront
             falls back to the clean static seed pages. */
          try { localStorage.removeItem(LS_OVERRIDE); } catch (e) {}
          toast("Preview reset to seed.");
          render("dashboard");
        }).catch(function (err) { toast(err.message, true); });
      });
  };
};

/* ---------- init ---------- */
function init() {
  $("#burgerBtn").onclick = function () {
    var open = $("#sidebar").classList.toggle("open");
    $("#scrim").hidden = !open;
    $("#burgerBtn").setAttribute("aria-expanded", open ? "true" : "false");
  };
  $("#scrim").onclick = closeSidebar;
  $("#logoutBtn").onclick = doLogout;
  $("#loginForm").onsubmit = function (e) {
    e.preventDefault();
    var f = e.target.elements;
    var err = $("#loginError");
    err.hidden = true;
    if (!f.username.value.trim() || !f.password.value) {
      err.textContent = "Enter your username and password.";
      err.hidden = false;
      (f.username.value.trim() ? f.password : f.username).focus();
      return;
    }
    $("#loginBtn").disabled = true;
    doLogin(f.username.value.trim(), f.password.value).then(function () {
      $("#loginBtn").disabled = false;
      logActivity("Logged in", CFG.mode + " mode");
      persist();
      showApp();
      if (!SESSION.mustChangePassword) {
        toast("Welcome, " + SESSION.username + ".");
      }
    }).catch(function (ex) {
      $("#loginBtn").disabled = false;
      err.textContent = ex.message;
      err.hidden = false;
    });
  };
  idbLoadAll().then(function () {
    if (CFG.mode === "api") {
      var hint = false;
      try { hint = localStorage.getItem("su360.api.session") === "1"; } catch (e) {}
      if (!hint) { showLogin(); return; }
      /* Try to restore an existing server session. */
      apiFetch("me").then(function (res) {
        SESSION = { username: res.user.username, role: res.user.role,
          csrf: res.csrf, mustChangePassword: !!res.user.mustChangePassword };
        if (SESSION.mustChangePassword) { DATA = null; showApp(); return null; }
        return apiFetch("admin-store").then(function (r) {
          DATA = r.document;
          showApp();
        });
      }).catch(function () { showLogin(); });
      return;
    }
    try {
      var saved = sessionStorage.getItem(SS_SESSION);
      if (saved) SESSION = JSON.parse(saved);
    } catch (e) {}
    if (SESSION) {
      loadPreviewData().then(function () {
        if (currentUser()) { mergeSubmissions(); showApp(); }
        else { SESSION = null; showLogin(); }
      }).catch(function () { showLogin("Could not load seed data. Serve this folder over http(s), not file://."); });
    } else {
      showLogin();
    }
  });
}
document.addEventListener("DOMContentLoaded", init);
})();
