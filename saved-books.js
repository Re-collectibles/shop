/*
======================================================
  RE-COLLECTIBLES BOOKSHOP — saved-books.js
  Saved-books page: lists the books the visitor saved
  (localStorage, keyed by product ID) with a way to
  remove each one. Reads the same catalogue + photos
  as the main shop page.
====================================================== */
let PHOTOS = {};
const photosReady = fetch("data/photos.json").then(r => r.ok ? r.json() : {}).then(j => { PHOTOS = j || {}; }).catch(() => {});
/* Reserved books (Dec 2026): data/reserved.json lists books held for a
   buyer for 1 week after their enquiry email. Each entry is
   { "pr": "PR...", "reserved": "YYYY-MM-DD", "until": "YYYY-MM-DD" }.
   The badge shows while today is on or before `until`, so a hold
   releases itself. No buyer names are stored here or shown on the site. */
let RESERVED = {};
const reservedReady = fetch("data/reserved.json").then(r => r.ok ? r.json() : {}).then(j => { RESERVED = normaliseReserved(j); }).catch(() => {});
function normaliseReserved(j) {
  const out = {};
  const list = (j && Array.isArray(j.reserved)) ? j.reserved : [];
  list.forEach((e) => {
    if (e && e.pr && e.reserved && e.until) out[String(e.pr).trim()] = { reserved: String(e.reserved).trim(), until: String(e.until).trim() };
  });
  return out;
}
function reservedDates(item) {
  const id = favouriteId(item);
  const entry = (id && RESERVED[id]) || null;
  if (!entry) return null;
  const t = new Date();
  const today = t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0") + "-" + String(t.getDate()).padStart(2, "0");
  return today <= entry.until ? entry : null;
}
function formatShortDate(iso) {
  const parts = String(iso).split("-");
  if (parts.length !== 3) return iso;
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const m = parseInt(parts[1], 10);
  return parseInt(parts[2], 10) + " " + (months[m - 1] || "");
}
function reservedBadge(item) {
  const entry = reservedDates(item);
  if (!entry) return "";
  return `<div class="reserved-badge">Reserved on ${escapeHtml(formatShortDate(entry.reserved))}, until ${escapeHtml(formatShortDate(entry.until))}</div>`;
}
function photoFor(item){ return PHOTOS[item.product_id_for_member] || PHOTOS[item.sku] || null; }
function thumbUrl(url){ if(!url) return url; const m = url.match(/storage\.googleapis\.com\/prod-photo-store-bucket\/(\d+)/); if(!m) return url; return "https://wsrv.nl/?url=ssl:storage.googleapis.com/prod-photo-store-bucket/" + m[1] + "&w=400&q=80&output=jpg"; }
function coverImg(item){ const ph = photoFor(item); if(!ph || !ph.cover) return ""; const t = thumbUrl(ph.cover); return `<img class="shop-cover" src="${t}" data-full="${ph.cover}" alt="${escapeHtml(item.title)} cover" onerror="this.onerror=null;this.src=this.dataset.full;">`; }

function coverFullImg(item){ const ph = photoFor(item); if(!ph || !ph.cover) return ""; return `<img class="shop-cover" src="${ph.cover}" alt="${escapeHtml(item.title)} cover" loading="lazy">`; }
function contentsImg(item){ const ph = photoFor(item); if(!ph || !ph.contents) return ""; return `<img class="shop-contents" src="${ph.contents}" alt="Contents page" loading="lazy" style="width:100%;border-radius:6px;">`; }
/* Extra photos (Dec 2026): the `extra` URLs from photos.json, shown after
   the contents page on an opened book, same size cap as the contents. */
function extraImgs(item){ const ph = photoFor(item); if(!ph || !Array.isArray(ph.extra) || !ph.extra.length) return ""; return ph.extra.filter(Boolean).map((u) => `<img class="shop-extra" src="${escapeHtml(u)}" alt="Extra photo" loading="lazy" style="width:100%;border-radius:6px;">`).join(""); }
function photoCount(item){ const ph = photoFor(item); if(!ph) return 0; let n = 0; if(ph.cover) n++; if(ph.contents) n++; if(Array.isArray(ph.extra)) n += ph.extra.filter(Boolean).length; return n; }
function expandedPhotosHtml(item){
  const n = photoCount(item);
  const hint = n >= 1 ? `<div class="photo-enlarge-hint">Tap a photo to see it bigger</div>` : "";
  const contents = contentsImg(item);
  /* No empty wrapper when there is no contents photo: an empty
     .expanded-contents div would take a grid cell and push the last
     photo onto a second row (seen on PR1730109157, Dec 2026). */
  const contentsBlock = contents ? `<div class="expanded-contents">${contents}</div>` : "";
  return `<div class="expanded-photos photos-${Math.min(Math.max(n, 1), 5)}">${coverFullImg(item)}${contentsBlock}${extraImgs(item)}</div>${hint}`;
}
/* ---- Click to enlarge a photo (Dec 2026) ----
   Tapping any photo on an opened book shows it bigger in an overlay.
   Click the overlay, the X, or press Escape to close. */
let lightboxEl = null;
function openLightbox(url){
  if (!url) return;
  closeLightbox();
  lightboxEl = document.createElement("div");
  lightboxEl.className = "photo-lightbox";
  lightboxEl.innerHTML = `<img src="${escapeHtml(url)}" alt="Enlarged photo"><button type="button" class="photo-lightbox-close" aria-label="Close">✕</button>`;
  lightboxEl.addEventListener("click", (e) => { if (e.target === lightboxEl || e.target.classList.contains("photo-lightbox-close")) closeLightbox(); });
  document.body.appendChild(lightboxEl);
}
function closeLightbox(){
  if (lightboxEl) { lightboxEl.remove(); lightboxEl = null; }
}
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeLightbox(); });
document.addEventListener("click", (e) => {
  const img = e.target && e.target.closest ? e.target.closest(".expanded-photos img") : null;
  if (img && img.src) openLightbox(img.dataset.full || img.src);
});
function stockText(item){ if (item.stock_amount === undefined || item.stock_amount === null) return "N/A"; const n = parseFloat(item.stock_amount); return isNaN(n) ? "N/A" : String(Math.round(n)); }

function escapeHtml(str) {
  if (str === undefined || str === null) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatPrice(num) {
  if (num === null || num === undefined || isNaN(num)) return "N/A";
  return `$${Number(num).toFixed(2)}`;
}

/* Discount code (Dec 2026): the same THANKS10 code as the main shop page.
   The code is entered on the main shop page; it is kept in localStorage,
   so this page picks it up too and shows discounted prices here and in
   the enquiry email. */
const DISCOUNT_CODE = "THANKS10";
const DISCOUNT_RATE = 0.10;
const DISCOUNT_KEY = "re-collectibles-discount";
/* The THANKS10 Christmas discount runs for three weeks from 18 Dec 2026
   and stops working after 8 Jan 2027 — same expiry as the main shop page. */
const DISCOUNT_EXPIRES = "2027-01-08";
function isDiscountExpired() {
  const t = new Date();
  const today = t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0") + "-" + String(t.getDate()).padStart(2, "0");
  return today > DISCOUNT_EXPIRES;
}
function discountedPrice(num) {
  const n = Number(num);
  if (!isFinite(n) || n <= 0) return null;
  return Math.round(n * (1 - DISCOUNT_RATE) * 100) / 100;
}
function isDiscountActive() {
  if (isDiscountExpired()) return false;
  try { return localStorage.getItem(DISCOUNT_KEY) === "1"; } catch (e) { return false; }
}
/* Price HTML: full price plus a discounted price (struck-through original
   + discounted price in green + "Discounted" tag). CSS shows one or the
   other depending on body.discount-on. */
function priceHtml(item) {
  const full = Number(item.start_price) || 0;
  const fullStr = formatPrice(full);
  const disc = discountedPrice(full);
  if (disc === null) return fullStr;
  return `<span class="price-full">${fullStr}</span><span class="price-disc"><s>${fullStr}</s> ${formatPrice(disc)} <em>Discounted</em></span>`;
}

/* ---- Favourites (same key as the main shop page) ---- */
const FAVOURITES_KEY = "re-collectibles-favourites";
function favouriteId(item) {
  return String((item && (item.product_id_for_member || item.sku)) || "").trim();
}
function loadFavourites() {
  try {
    const raw = localStorage.getItem(FAVOURITES_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === "string" && id) : [];
  } catch (e) {
    return [];
  }
}
function saveFavourites(ids) {
  try { localStorage.setItem(FAVOURITES_KEY, JSON.stringify(ids)); } catch (e) {}
}

/* ---- Render the saved books ---- */
function renderSaved(allData) {
  /* Show discounted prices here too when the code was entered on the
     main shop page (the discount lives in localStorage, shared across
     pages on this site). */
  document.body.classList.toggle("discount-on", isDiscountActive());
  const list = document.getElementById("product-list");
  const emptyMsg = document.getElementById("saved-empty");
  const countPage = document.getElementById("saved-count-page");
  const countNav = document.getElementById("saved-count");
  const saved = loadFavourites();
  const byId = new Map();
  allData.forEach((item) => {
    const id = favouriteId(item);
    if (id && !byId.has(id)) byId.set(id, item);
  });
  const items = saved.map((id) => byId.get(id)).filter(Boolean);
  if (countPage) countPage.textContent = items.length;
  if (countNav) countNav.textContent = items.length;
    const totalStock = document.getElementById("total-stock");
    if (totalStock) totalStock.textContent = items.length + " saved books";
  if (emptyMsg) emptyMsg.hidden = items.length !== 0;
  if (!list) return;
  list.innerHTML = items.map((item) => {
    const id = favouriteId(item);
    return `<div class="product"><h2>${escapeHtml(item.title)}</h2>${reservedBadge(item)}${coverImg(item)}<div class="price">${priceHtml(item)}</div><button class="remove-btn" type="button" data-remove-id="${escapeHtml(id)}">&times; Remove from saved books</button></div>`;
  }).join("");
  list.querySelectorAll(".remove-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.getAttribute("data-remove-id");
      saveFavourites(loadFavourites().filter((savedId) => savedId !== id));
      renderSaved(allData);
    });
  });

  // Open a saved book: tap a row to expand it (cover + contents +
  // description), just like opening a book in the main catalogue.
  list.querySelectorAll(".product").forEach((card) => {
    card.style.cursor = "pointer";
    card.setAttribute("role", "button");
    card.setAttribute("tabindex", "0");
    const togglePanel = () => {
      const existing = card.nextElementSibling;
      if (existing && existing.classList.contains("catalogue-expanded-panel")) {
        existing.remove();
        return;
      }
      document.querySelectorAll(".catalogue-expanded-panel").forEach((el) => el.remove());
      const id = card.querySelector(".remove-btn").getAttribute("data-remove-id");
      const item = items.find((it) => favouriteId(it) === id);
      if (!item) return;
      const panel = document.createElement("div");
      panel.className = "catalogue-expanded-panel";
      panel.innerHTML = `
        <h2>${escapeHtml(item.title)}</h2>
        <div class="price panel-price">${priceHtml(item)}</div>
        ${expandedPhotosHtml(item)}
        <p>${escapeHtml(item.body || "No description available.")}</p>
        <div class="stock-right">Stock: ${escapeHtml(stockText(item))}</div>
        <button class="close-btn close-btn-bottom" style="display:block;width:100%;padding:14px;font-size:18px;margin-top:16px;">\u2715 Close</button>
      `;
      panel.querySelectorAll(".close-btn").forEach((btn) => btn.addEventListener("click", () => panel.remove()));
      card.after(panel);
      panel.scrollIntoView({ behavior: "smooth", block: "nearest" });
    };
    card.addEventListener("click", (e) => {
      if (e.target.closest(".remove-btn")) return;
      togglePanel();
    });
    card.addEventListener("keydown", (e) => {
      if ((e.key === "Enter" || e.key === " ") && !e.target.closest(".remove-btn")) {
        e.preventDefault();
        togglePanel();
      }
    });
  });

  // Email enquiry button - opens an email listing every saved book, so the
  // visitor can ask about postage or pickup for the lot in one message.
  let enquiry = document.getElementById("enquiry-btn");
  if (!enquiry) {
    enquiry = document.createElement("a");
    enquiry.id = "enquiry-btn";
    enquiry.className = "enquiry-btn";
    enquiry.textContent = "Email enquiry about these books";
    list.before(enquiry);
    // Hold note under the button: once the email is sent, the books are
    // held for 1 week.
    const holdNote = document.createElement("p");
    holdNote.id = "enquiry-hold-note";
    holdNote.className = "enquiry-hold-note";
    holdNote.textContent = "Once your email is sent, these books are held for you for 1 week.";
    enquiry.after(holdNote);
  }
  const holdNote = document.getElementById("enquiry-hold-note");
  if (items.length === 0) {
    enquiry.style.display = "none";
    if (holdNote) holdNote.style.display = "none";
  } else {
    enquiry.style.display = "";
    if (holdNote) holdNote.style.display = "";
    const buildHref = (shown, extra) => {
      const lines = shown.map((item) => {
        const disc = isDiscountActive() ? discountedPrice(item.start_price) : null;
        const price = disc !== null ? formatPrice(disc) + " (discounted with code THANKS10, was " + formatPrice(item.start_price) + ")" : formatPrice(item.start_price);
        return "- " + (item.title || "Untitled") + " - " + price + " (" + favouriteId(item) + ")";
      });
      if (extra) lines.push(extra);
      if (isDiscountActive()) lines.push("- 10% discount applied with code THANKS10");
      const body = "Kia ora,\r\n\r\nI'm interested in the following books I saved on your website:\r\n\r\n" + lines.join("\r\n") + "\r\n\r\nCould you please let me know the postage cost for these books, or whether pickup from Whanganui is possible?\r\n\r\nThank you,\r\nName: ";
      return "mailto:malcparknz@gmail.com?subject=" + encodeURIComponent("Enquiry about saved books - postage / pickup") + "&body=" + encodeURIComponent(body);
    };
    // Mailto links get unreliable when very long, so trim the list to fit.
    let shown = items.slice();
    let href = buildHref(shown, null);
    while (shown.length > 1 && href.length > 7500) {
      shown = shown.slice(0, -1);
      href = buildHref(shown, "- ...and " + (items.length - shown.length) + " more saved books (see the Saved books page)");
    }
    enquiry.href = href;
  }
}


/* ---- Load the catalogue (same source as the main shop page) ---- */
fetch("data/catalogue_meta.json")
  .then((r) => r.json())
  .then((meta) => {
    Papa.parse("data/" + meta.latest_csv, {
      download: true,
      header: true,
      complete: (results) => { Promise.all([photosReady, reservedReady]).then(() => renderSaved(results.data || [])); }
    });
  })
  .catch(() => renderSaved([]));

// Back to top
const backToTopBtn = document.getElementById("back-to-top");
const toggleBackToTop = () => backToTopBtn.classList.toggle("visible", window.scrollY > 600);
window.addEventListener("scroll", toggleBackToTop, { passive: true });
toggleBackToTop();
backToTopBtn.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
