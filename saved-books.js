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
/* No-contents badge (Dec 2026): saved books only. Marks a saved book
   with no contents photo in photos.json, so Malcolm can spot which of
   his saved books need their contents page checked. A missing photos
   entry counts the same as no contents photo. */
function noContentsBadge(item) {
  const ph = photoFor(item);
  if (ph && ph.contents) return "";
  return `<div class="no-contents-badge">No contents page</div>`;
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

/* ---- Shop owner editing on Saved Books (Dec 2026) ----
   Mirrors the owner editing in script.js — same localStorage keys, same
   edit queue, same edit form — so an edit made here lands in the same
   list Malcolm copies from the main shop page. Keep in step with
   script.js when the edit form changes.
   The code box and edit-list link live on the main shop page only:
   owner mode is turned on there, and this page reads the same flag
   (localStorage is shared across pages on this site). The "Shop owner"
   footer link that used to toggle it with no code was removed 25 Dec 2026. The "See changed books" view also stays on the main shop page:
   this page has no catalogue to filter, so the queue panel here has no
   changed-books button — its Test button still turns test mode on, and
   saved rows then show the edited titles and prices. */
const OWNER_KEY = "re-collectibles-owner";
const EDIT_QUEUE_KEY = "re-collectibles-edit-queue";
const PREVIEW_KEY = "re-collectibles-edit-preview";
const CHANGED_KEY = "re-collectibles-changed-only";
const MY_PRODUCTS_URL = "https://sell.trademe.co.nz/re-collectibles/Product/List/TradeMe";
let showChangedOnly = false;
function isOwnerMode() {
  try { return localStorage.getItem(OWNER_KEY) === "1"; } catch (e) { return false; }
}
function setOwnerMode(on) {
  try {
    if (on) localStorage.setItem(OWNER_KEY, "1");
    else localStorage.removeItem(OWNER_KEY);
  } catch (e) {}
  updateOwnerUI();
}
function loadEditQueue() {
  try {
    const raw = localStorage.getItem(EDIT_QUEUE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) { return []; }
}
function saveEditQueue(q) {
  try { localStorage.setItem(EDIT_QUEUE_KEY, JSON.stringify(q)); } catch (e) {}
  updateEditQueueCount();
}
function updateEditQueueCount() {
  const el = document.getElementById("edit-queue-count");
  if (el) el.textContent = String(loadEditQueue().length);
}
function isChangedOnly() {
  try { return localStorage.getItem(CHANGED_KEY) === "1"; } catch (e) { return false; }
}
function setChangedOnly(on) {
  try {
    if (on) localStorage.setItem(CHANGED_KEY, "1");
    else localStorage.removeItem(CHANGED_KEY);
  } catch (e) {}
  showChangedOnly = !!on;
  const featList = document.getElementById("featured-list");
  if (featList) featList.style.display = on ? "none" : "";
  const featHead = document.querySelector(".featured-section > .section-header");
  if (featHead) featHead.style.display = on ? "none" : "";
  const searchWrap = document.querySelector(".search-wrapper");
  if (searchWrap) searchWrap.style.display = on ? "none" : "";
  const changedBtn = document.getElementById("preview-changed-btn");
  if (changedBtn) changedBtn.textContent = on ? "Back to full catalogue" : "See changed books";
  if (typeof applyCatalogueViewFn === "function") applyCatalogueViewFn();
  else if (typeof applyCatalogueView === "function") applyCatalogueView();
  if (on) window.scrollTo({ top: 0, behavior: "smooth" });
}
function isPreviewMode() {
  try { return localStorage.getItem(PREVIEW_KEY) === "1"; } catch (e) { return false; }
}
function previewEntryFor(item) {
  if (!isPreviewMode() || !item) return null;
  const pr = favouriteId(item);
  if (!pr) return null;
  return loadEditQueue().find((e) => e.pr === pr) || null;
}
/* The copy of a book as it would look with its queued edit applied.
   Returns the item unchanged when there is no edit for it. */
function displayItem(item) {
  const entry = previewEntryFor(item);
  if (!entry) return item;
  return Object.assign({}, item, { title: entry.title, start_price: entry.price, body: entry.body });
}
/* Class for a price element: adds price-edited when this book has a queued
   edit that changes its price, so a changed price shows in a different
   colour while testing (and only then). */
function priceClassFor(item, base) {
  const entry = previewEntryFor(item);
  if (entry && Number(entry.price) !== Number(entry.oldPrice)) return base + " price-edited";
  return base;
}
function setPreviewMode(on) {
  try {
    if (on) localStorage.setItem(PREVIEW_KEY, "1");
    else localStorage.removeItem(PREVIEW_KEY);
  } catch (e) {}
  if (!on) {
    try { localStorage.removeItem(CHANGED_KEY); } catch (e) {}
    showChangedOnly = false;
    const featList = document.getElementById("featured-list");
    if (featList) featList.style.display = "";
    const featHead = document.querySelector(".featured-section > .section-header");
    if (featHead) featHead.style.display = "";
    const searchWrap = document.querySelector(".search-wrapper");
    if (searchWrap) searchWrap.style.display = "";
    const changedBtn = document.getElementById("preview-changed-btn");
    if (changedBtn) changedBtn.textContent = "See changed books";
  }
  updateOwnerUI();
  try { if (window.location && window.location.reload) window.location.reload(); } catch (e) {}
}
function normBody(s) {
  return String(s || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
}
function saveEditProposal(item, fields) {
  const pr = favouriteId(item);
  if (!pr) return { ok: false, error: "Could not tell which book this is." };
  const title = String(fields.title || "").trim();
  if (!title) return { ok: false, error: "The title cannot be empty." };
  if (title.length > 200) return { ok: false, error: "The title is too long (200 characters max)." };
  const price = parseFloat(String(fields.price || "").trim());
  if (!isFinite(price) || price <= 0 || price > 100000) return { ok: false, error: "Enter a price above $0 (numbers only, e.g. 28.50)." };
  const body = normBody(fields.body);
  if (!body) return { ok: false, error: "The description cannot be empty." };
  const q = loadEditQueue();
  const existing = q.find((e) => e.pr === pr);
  /* Keep the original title/price/description from the first save, so
     re-editing a book while its test view is on (when the form is filled
     with the edited values) never loses what it started from. */
  const entry = {
    pr: pr,
    title: title,
    oldTitle: existing ? existing.oldTitle : (item.title || ""),
    price: Math.round(price * 100) / 100,
    oldPrice: existing ? existing.oldPrice : (Number(item.start_price) || 0),
    body: body,
    oldBody: existing ? existing.oldBody : normBody(item.body || ""),
    swapPhotos: !!fields.swapPhotos,
    pushToTradeMe: !!fields.pushToTradeMe,
    at: new Date().toISOString()
  };
  const rawPh = PHOTOS[pr] || PHOTOS[item.sku] || null;
  if (fields.cover !== undefined) {
    if (!fields.cover) return { ok: false, error: "Pick a cover photo." };
    const pickedExtra = (Array.isArray(fields.extra) ? fields.extra : []).filter((u) => u && u !== fields.cover && u !== fields.contents);
    entry.cover = fields.cover;
    entry.contents = fields.contents ? fields.contents : null;
    entry.extra = [...new Set(pickedExtra)];
    const hadPicker = existing && existing.cover !== undefined;
    entry.oldCover = hadPicker ? existing.oldCover : (rawPh ? (rawPh.cover || null) : null);
    entry.oldContents = hadPicker ? existing.oldContents : (rawPh ? (rawPh.contents || null) : null);
    entry.oldExtra = hadPicker ? existing.oldExtra : (rawPh && Array.isArray(rawPh.extra) ? rawPh.extra.slice() : []);
    entry.swapPhotos = false;
  } else if (existing && existing.cover !== undefined) {
    entry.cover = existing.cover;
    entry.contents = existing.contents;
    entry.extra = existing.extra;
    entry.oldCover = existing.oldCover;
    entry.oldContents = existing.oldContents;
    entry.oldExtra = existing.oldExtra;
  }
  const at = q.findIndex((e) => e.pr === pr);
  if (at === -1) q.push(entry);
  else q[at] = entry;
  saveEditQueue(q);
  return { ok: true, entry: entry };
}
function removeEditQueueEntry(pr) {
  saveEditQueue(loadEditQueue().filter((e) => e.pr !== pr));
}
/* Photo changes in one queued edit, as plain lines (only what actually
   changed). Used by the copied list and the list panel so Malcolm can
   see the photo picks before sending the list. */
function photoChangesText(e){
  const lines = [];
  if (e.swapPhotos) lines.push("Photos: swap cover and contents");
  if (e.cover !== undefined) {
    if (e.cover !== e.oldCover) lines.push("Photos: cover changed");
    if ((e.contents || null) !== (e.oldContents || null)) lines.push(e.contents ? "Photos: contents page changed" : "Photos: contents page removed");
    const oldExtra = Array.isArray(e.oldExtra) ? e.oldExtra : [];
    const newExtra = Array.isArray(e.extra) ? e.extra : [];
    if (JSON.stringify(newExtra) !== JSON.stringify(oldExtra)) {
      const added = newExtra.filter((u) => oldExtra.indexOf(u) === -1);
      const removed = oldExtra.filter((u) => newExtra.indexOf(u) === -1);
      if (added.length && !removed.length) lines.push("Photos: " + added.length + " extra photo" + (added.length === 1 ? "" : "s") + " added");
      else if (removed.length && !added.length) lines.push("Photos: " + removed.length + " extra photo" + (removed.length === 1 ? "" : "s") + " removed");
      else lines.push("Photos: extra photos changed (" + newExtra.length + " now)");
    }
  }
  return lines;
}
function editQueueText() {
  const q = loadEditQueue();
  if (!q.length) return "No shop edits queued.";
  return q.map((e) => {
    const lines = [e.pr + " — " + e.title];
    if (e.title !== e.oldTitle) lines.push("  Title: " + e.oldTitle + " → " + e.title);
    if (e.price !== e.oldPrice) lines.push("  Price: $" + Number(e.oldPrice).toFixed(2) + " → $" + Number(e.price).toFixed(2));
    if (e.body !== e.oldBody) lines.push("  Description: changed (new text below)");
    if (e.body !== e.oldBody) lines.push("  New description: " + e.body);
    photoChangesText(e).forEach((l) => lines.push("  " + l));
    lines.push("  Apply to My Products: " + (e.pushToTradeMe ? "yes — whole listing, including photos (Muse reorders/chooses the photos in My Products when applying this)" : "no"));
    return lines.join("\n");
  }).join("\n\n");
}
function copyText(t) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    return navigator.clipboard.writeText(t).catch(() => fallbackCopy(t));
  }
  fallbackCopy(t);
  return Promise.resolve();
}
function fallbackCopy(t) {
  try {
    const ta = document.createElement("textarea");
    ta.value = t;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
  } catch (e) {}
}
function openMyProducts(pr, statusEl) {
  copyText(pr || "");
  const url = MY_PRODUCTS_URL + "?search=" + encodeURIComponent(pr || "");
  const popupH = (typeof screen !== "undefined" && screen.availHeight) ? screen.availHeight : 950;
  window.open(url, "myproducts-" + (pr || "book"), "width=1400,height=" + popupH + ",resizable=yes,scrollbars=yes");
  if (!statusEl) return;
  statusEl.textContent = "";
  const msg = document.createElement("div");
  msg.textContent = "My Products opened in a popup — it shows the last page you had open. Paste the code " + (pr || "") + " into the My Products search box to find this book, then click its title to open the edit page.";
  statusEl.appendChild(msg);
  const row = document.createElement("div");
  row.className = "owner-pr-copyrow";
  const box = document.createElement("input");
  box.type = "text";
  box.readOnly = true;
  box.className = "owner-pr-copybox";
  box.value = pr || "";
  box.setAttribute("aria-label", "Product code to paste into the My Products search");
  box.addEventListener("click", () => box.select());
  row.appendChild(box);
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "owner-pr-copybtn";
  btn.textContent = "Copy";
  btn.addEventListener("click", () => {
    copyText(pr || "");
    btn.textContent = "Copied ✓";
    setTimeout(() => { btn.textContent = "Copy"; }, 1500);
  });
  row.appendChild(btn);
  statusEl.appendChild(row);
}
function attachOwnerEdit(panelEl, item) {
  if (!isOwnerMode()) return;
  const slot = panelEl.querySelector(".owner-edit-slot");
  if (!slot) return;
  const pr = favouriteId(item);
  const editBtn = document.createElement("button");
  editBtn.type = "button";
  editBtn.className = "owner-edit-btn";
  editBtn.textContent = "✏️ Edit this book";
  editBtn.addEventListener("click", () => showEditForm(slot, item, pr));
  slot.appendChild(editBtn);
  const mpBtn = document.createElement("button");
  mpBtn.type = "button";
  mpBtn.className = "owner-myproducts-btn";
  mpBtn.textContent = "Open in My Products ↗";
  mpBtn.addEventListener("click", () => openMyProducts(pr, slot.querySelector(".owner-hint")));
  slot.appendChild(mpBtn);
  const hint = document.createElement("div");
  hint.className = "owner-hint";
  hint.textContent = "Edits save to your edit list — they are not live until applied. Photos are uploaded and swapped in My Products.";
  slot.appendChild(hint);
}
/* Photos the picker can offer: only the ones the shop already knows for
   this book — its cover, its contents page, and any extras already in
   `extra` — in display order (cover, contents, then extras). */
function pickerCandidates(rawPh){
  if (!rawPh) return [];
  const out = [];
  [rawPh.cover, rawPh.contents].concat(Array.isArray(rawPh.extra) ? rawPh.extra : []).forEach((u) => {
    if (u && out.indexOf(u) === -1) out.push(u);
  });
  return out;
}
/* Display-order numbers on the picker photos: 1 is the cover, then the
   contents page (if any), then the extras in grid order. */
function updatePickerNumbers(slot){
  const rows = [...slot.querySelectorAll(".owner-picker-photo")];
  const coverEl = slot.querySelector('input[name="pick-cover"]:checked');
  const contentsEl = slot.querySelector('input[name="pick-contents"]:checked');
  const coverUrl = coverEl ? coverEl.value : null;
  const contentsUrl = (contentsEl && contentsEl.value) ? contentsEl.value : null;
  let n = contentsUrl ? 3 : 2;
  rows.forEach((row) => {
    const numEl = row.querySelector(".owner-picker-num");
    if (!numEl) return;
    const coverRadio = row.querySelector('input[name="pick-cover"]');
    const url = coverRadio ? coverRadio.value : null;
    const extraBox = row.querySelector(".pick-extra");
    let num = "";
    if (url && url === coverUrl) num = "1";
    else if (url && contentsUrl && url === contentsUrl) num = "2";
    else if (extraBox && extraBox.checked) { num = String(n); n++; }
    numEl.textContent = num;
    numEl.style.display = num ? "" : "none";
  });
}
function showEditForm(slot, item, pr) {
  const rawPh = PHOTOS[pr] || PHOTOS[item.sku] || null;
  const ph = photoFor(item);
  const canSwap = !!(ph && ph.cover && ph.contents);
  const candidates = pickerCandidates(rawPh);
  const hasPicker = !!(rawPh && Array.isArray(rawPh.extra) && rawPh.extra.length > 0);
  const curCover = ph ? ph.cover : null;
  const curContents = ph ? ph.contents : null;
  const curExtra = ph && Array.isArray(ph.extra) ? ph.extra : [];
  const pickerHtml = hasPicker ? `
    <div class="owner-photo-picker">
      <div class="owner-picker-title">Photos — pick the cover, the contents page, and any extras to show</div>
      <div class="owner-picker-arrange">Use ↑ ↓ on a photo to move it — the order here is the order the photos show on the book.</div>
      <div class="owner-picker-grid">
        ${candidates.map((u, i) => `
        <div class="owner-picker-photo">
          <div class="owner-picker-thumb">
            <img src="${escapeHtml(thumbUrl(u))}" data-full="${escapeHtml(u)}" alt="Photo ${i + 1}" loading="lazy" onerror="this.onerror=null;this.src=this.dataset.full;">
            <span class="owner-picker-num" aria-label="Display order"></span>
            <button type="button" class="owner-picker-remove" aria-label="Remove this photo from the shop listing">×</button>
          </div>
          <div class="owner-picker-pick">
            <label><input type="radio" name="pick-cover" value="${escapeHtml(u)}"${u === curCover ? " checked" : ""}> Cover</label>
            <label><input type="radio" name="pick-contents" value="${escapeHtml(u)}"${u === curContents ? " checked" : ""}> Contents</label>
            <label><input type="checkbox" class="pick-extra" value="${escapeHtml(u)}"${curExtra.indexOf(u) !== -1 ? " checked" : ""}> Extra</label>
          </div>
          <div class="owner-picker-order">
            <button type="button" class="owner-picker-up" aria-label="Move photo up">↑</button>
            <button type="button" class="owner-picker-down" aria-label="Move photo down">↓</button>
          </div>
        </div>`).join("")}
      </div>
      <label class="owner-picker-none"><input type="radio" name="pick-contents" value=""${!curContents ? " checked" : ""}> No contents page</label>
    </div>` : ``;
  slot.innerHTML = `
    <div class="owner-edit-form">
      <label>Title<input type="text" class="owner-field-title" value="${escapeHtml(item.title || "")}"></label>
      <label>Price ($) <input type="number" class="owner-field-price" min="0.01" step="0.01" value="${escapeHtml(Number(item.start_price || 0).toFixed(2))}"></label>
      <label>Description<textarea class="owner-field-body" rows="8">${escapeHtml(item.body || "")}</textarea></label>
      ${hasPicker ? pickerHtml : (canSwap ? `<label class="owner-check"><input type="checkbox" class="owner-field-swap"> Swap the two photos (contents page becomes the cover)</label>` : ``)}
      <label class="owner-check"><input type="checkbox" class="owner-field-push"> Apply this to My Products too</label>
      <div class="owner-push-note">Applies the whole edited listing back to My Products (title, price, description and photo choices) — only done when you ask.</div>
      <button type="button" class="owner-form-myproducts-btn">Open in My Products ↗</button>
      <div class="owner-form-myproducts-note"></div>
      <div class="owner-form-error" role="alert"></div>
      <button type="button" class="owner-save-btn">Save to my edit list</button>
      <button type="button" class="owner-cancel-btn">Cancel</button>
    </div>`;
  const errEl = slot.querySelector(".owner-form-error");
  slot.querySelector(".owner-cancel-btn").addEventListener("click", () => {
    slot.innerHTML = "";
    attachOwnerEdit(slot.closest(".product, .catalogue-expanded-panel, .expanded-card") || slot.parentElement, item);
  });
  slot.querySelector(".owner-form-myproducts-btn").addEventListener("click", () => {
    openMyProducts(pr, slot.querySelector(".owner-form-myproducts-note"));
  });
  slot.querySelectorAll(".owner-picker-up").forEach((btn) => btn.addEventListener("click", () => {
    const row = btn.closest(".owner-picker-photo");
    if (row && row.previousElementSibling) row.parentNode.insertBefore(row, row.previousElementSibling);
    updatePickerNumbers(slot);
  }));
  slot.querySelectorAll(".owner-picker-down").forEach((btn) => btn.addEventListener("click", () => {
    const row = btn.closest(".owner-picker-photo");
    if (row && row.nextElementSibling) row.parentNode.insertBefore(row.nextElementSibling, row);
    updatePickerNumbers(slot);
  }));
  slot.querySelectorAll(".owner-picker-remove").forEach((btn) => btn.addEventListener("click", () => {
    const row = btn.closest(".owner-picker-photo");
    if (!row) return;
    const rows = [...slot.querySelectorAll(".owner-picker-photo")];
    if (rows.length <= 1) return;
    const wasCover = !!row.querySelector('input[name="pick-cover"]:checked');
    const wasContents = !!row.querySelector('input[name="pick-contents"]:checked');
    const remaining = rows.filter((r) => r !== row);
    row.remove();
    if (wasCover && remaining.length) {
      const nextCoverRow = remaining.find((r) => !r.querySelector('input[name="pick-contents"]:checked')) || remaining[0];
      const nextCover = nextCoverRow.querySelector('input[name="pick-cover"]');
      if (nextCover) nextCover.checked = true;
    }
    if (wasContents) {
      const noneEl = slot.querySelector('input[name="pick-contents"][value=""]');
      if (noneEl) noneEl.checked = true;
    }
    updatePickerNumbers(slot);
  }));
  const pickerEl = slot.querySelector(".owner-photo-picker");
  if (pickerEl) pickerEl.addEventListener("change", () => updatePickerNumbers(slot));
  updatePickerNumbers(slot);
  slot.querySelector(".owner-save-btn").addEventListener("click", () => {
    const pickCoverEl = hasPicker ? slot.querySelector('input[name="pick-cover"]:checked') : null;
    const pickContentsEl = hasPicker ? slot.querySelector('input[name="pick-contents"]:checked') : null;
    const result = saveEditProposal(item, {
      title: slot.querySelector(".owner-field-title").value,
      price: slot.querySelector(".owner-field-price").value,
      body: slot.querySelector(".owner-field-body").value,
      swapPhotos: !hasPicker && canSwap && slot.querySelector(".owner-field-swap").checked,
      pushToTradeMe: slot.querySelector(".owner-field-push").checked,
      cover: hasPicker ? (pickCoverEl ? pickCoverEl.value : null) : undefined,
      contents: hasPicker ? (pickContentsEl ? pickContentsEl.value : null) : undefined,
      extra: hasPicker ? [...slot.querySelectorAll(".owner-picker-photo .pick-extra:checked")].map((el) => el.value) : undefined
    });
    if (!result.ok) {
      errEl.textContent = result.error;
      return;
    }
    slot.innerHTML = `
      <div class="owner-saved-note">Saved to your edit list — not live yet. It will be applied when you send the list to Muse.</div>
      <button type="button" class="owner-view-queue-btn">View my edit list</button>
      <button type="button" class="owner-copy-queue-btn">Copy list for Muse</button>`;
    slot.querySelector(".owner-view-queue-btn").addEventListener("click", openEditQueuePanel);
    slot.querySelector(".owner-copy-queue-btn").addEventListener("click", (e) => {
      copyText(editQueueText());
      e.target.textContent = "Copied — paste it into chat with Muse";
    });
  });
}
function closeEditQueuePanel() {
  const existing = document.getElementById("edit-queue-panel");
  if (existing) existing.remove();
}
function openEditQueuePanel() {
  closeEditQueuePanel();
  const q = loadEditQueue();
  const wrap = document.createElement("div");
  wrap.id = "edit-queue-panel";
  wrap.className = "edit-queue-panel";
  let html = `<h2>My edit list (${q.length})</h2>
    <p class="edit-queue-note">Saved in this browser only. Nothing here is live yet — copy the list and send it to Muse, and the shop is updated from it. Edits marked “Apply to My Products: yes” are applied back to My Products as a whole listing (title, price, description and photos) — only when you say so.</p>`;
  if (!q.length) {
    html += `<p>No edits queued yet. Enter the owner code in the code box at the top right, open a book and tap “Edit this book”.</p>`;
  }
  q.forEach((e) => {
    const changes = [];
    if (e.title !== e.oldTitle) changes.push("Title: “" + escapeHtml(e.oldTitle) + "” → “" + escapeHtml(e.title) + "”");
    if (e.price !== e.oldPrice) changes.push("Price: $" + Number(e.oldPrice).toFixed(2) + " → <span class=\"price-edited\">$" + Number(e.price).toFixed(2) + "</span>");
    if (e.body !== e.oldBody) changes.push("Description: changed");
    photoChangesText(e).forEach((l) => changes.push(l));
    changes.push("Apply to My Products: " + (e.pushToTradeMe ? "yes" : "no"));
    html += `<div class="edit-queue-item"><strong>${escapeHtml(e.pr)}</strong> — ${escapeHtml(e.title)}<br><span>${changes.join("<br>")}</span><br><button type="button" class="edit-queue-remove" data-pr="${escapeHtml(e.pr)}">Remove</button></div>`;
  });
  html += `<button type="button" class="owner-test-btn">${isPreviewMode() ? "Stop testing — back to the live shop" : "Test my edits on the shop"}</button>
    <button type="button" class="owner-copy-queue-btn">Copy list for Muse</button>
    <button type="button" class="edit-queue-clear">Clear list</button>
    <button type="button" class="edit-queue-close">Close</button>`;
  wrap.innerHTML = html;
  document.body.appendChild(wrap);
  wrap.querySelector(".owner-test-btn").addEventListener("click", (e) => {
    if (!loadEditQueue().length) {
      e.target.textContent = "Nothing to test yet — save an edit first";
      return;
    }
    closeEditQueuePanel();
    setPreviewMode(!isPreviewMode());
  });
  wrap.querySelectorAll(".edit-queue-remove").forEach((btn) => btn.addEventListener("click", () => {
    removeEditQueueEntry(btn.dataset.pr);
    openEditQueuePanel();
  }));
  wrap.querySelector(".owner-copy-queue-btn").addEventListener("click", (e) => {
    copyText(editQueueText());
    e.target.textContent = "Copied — paste it into chat with Muse";
  });
  wrap.querySelector(".edit-queue-clear").addEventListener("click", () => {
    saveEditQueue([]);
    if (isPreviewMode()) setPreviewMode(false);
    else openEditQueuePanel();
  });
  wrap.querySelector(".edit-queue-close").addEventListener("click", closeEditQueuePanel);
}
let ownerBannerEl = null;
let previewBannerEl = null;
function updateOwnerUI() {
  if (ownerBannerEl) ownerBannerEl.hidden = !isOwnerMode();
  if (previewBannerEl) previewBannerEl.hidden = !isPreviewMode();
  /* The "My edit list" footer link is an owner tool, so it only shows
     while owner mode is on — in normal mode a visitor sees no trace of it. */
  const editQueueLink = document.getElementById("edit-queue-link");
  if (editQueueLink && editQueueLink.parentElement) {
    editQueueLink.parentElement.hidden = !isOwnerMode();
  }
  const changedBtn = document.getElementById("preview-changed-btn");
  if (changedBtn && !showChangedOnly) {
    const n = loadEditQueue().length;
    changedBtn.textContent = n ? `See changed books (${n})` : "See changed books";
  }
  updateEditQueueCount();
}
/* Banners on this page: the saved page has no code box or footer owner
   link — owner mode is turned on in the main shop, and this page reads
   the same flag. These banners just show the state here, with Turn off
   and Stop testing. */
(function initSavedOwnerUI() {
  const header = document.querySelector(".top-header");
  if (header && header.after) {
    ownerBannerEl = document.createElement("div");
    ownerBannerEl.id = "owner-banner";
    ownerBannerEl.className = "owner-banner";
    ownerBannerEl.hidden = true;
    ownerBannerEl.innerHTML = `Owner mode is on — edits save to your edit list in this browser only, and nothing goes live until they are applied. Open a saved book to see the Edit button. <button type="button" id="owner-banner-off">Turn off</button>`;
    header.after(ownerBannerEl);
    const offBtn = ownerBannerEl.querySelector("#owner-banner-off");
    if (offBtn) offBtn.addEventListener("click", () => setOwnerMode(false));
  }
  if (header && header.after) {
    previewBannerEl = document.createElement("div");
    previewBannerEl.id = "preview-banner";
    previewBannerEl.className = "preview-banner";
    previewBannerEl.hidden = true;
    previewBannerEl.innerHTML = `Testing your edits — what you see is only on your screen, not live yet. <button type="button" id="preview-banner-off">Stop testing — back to the live shop</button>`;
    header.after(previewBannerEl);
    const stopBtn = previewBannerEl.querySelector("#preview-banner-off");
    if (stopBtn) stopBtn.addEventListener("click", () => setPreviewMode(false));
  }
  /* Footer link to the edit list, so the list opens without opening a
     book first (mirrors the main shop page). */
  const queueLink = document.getElementById("edit-queue-link");
  if (queueLink) queueLink.addEventListener("click", (e) => {
    e.preventDefault();
    openEditQueuePanel();
  });
  updateOwnerUI();
})();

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
  const items = saved.map((id) => byId.get(id)).filter(Boolean).map(displayItem);
  if (countPage) countPage.textContent = items.length;
  if (countNav) countNav.textContent = items.length;
    const totalStock = document.getElementById("total-stock");
    if (totalStock) totalStock.textContent = items.length + " saved books";
  if (emptyMsg) emptyMsg.hidden = items.length !== 0;
  if (!list) return;
  list.innerHTML = items.map((item) => {
    const id = favouriteId(item);
    return `<div class="product"><h2>${escapeHtml(item.title)}</h2>${reservedBadge(item)}${noContentsBadge(item)}${coverImg(item)}<div class="${priceClassFor(item, "price")}">${priceHtml(item)}</div><button class="remove-btn" type="button" data-remove-id="${escapeHtml(id)}">&times; Remove from saved books</button></div>`;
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
        <button class="close-btn close-btn-top" aria-label="Close">✕</button>
        <h2>${escapeHtml(item.title)}</h2>
        ${noContentsBadge(item)}
        <div class="${priceClassFor(item, "price panel-price")}">${priceHtml(item)}</div>
        ${expandedPhotosHtml(item)}
        <p>${escapeHtml(item.body || "No description available.")}</p>
        <div class="stock-right">Stock: ${escapeHtml(stockText(item))}</div>
        <div class="owner-edit-slot"></div>
        <button class="close-btn close-btn-bottom" style="display:block;width:100%;padding:14px;font-size:18px;margin-top:16px;">\u2715 Close</button>
      `;
      panel.querySelectorAll(".close-btn").forEach((btn) => btn.addEventListener("click", () => panel.remove()));
      attachOwnerEdit(panel, item);
      card.after(panel);
      panel.scrollIntoView({ behavior: "smooth", block: "start" });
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
    holdNote.textContent = "Once your email is sent, these books are held for you for 1 week, so no one else can buy them.";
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
      // No Trade Me P numbers in the email (27 Dec 2026, Malcolm): the
      // visitor just lists the books, with a combined total at the bottom.
      let total = 0;
      const lines = shown.map((item) => {
        const disc = isDiscountActive() ? discountedPrice(item.start_price) : null;
        total += (disc !== null ? disc : item.start_price) || 0;
        const price = disc !== null ? formatPrice(disc) + " (discounted with code THANKS10, was " + formatPrice(item.start_price) + ")" : formatPrice(item.start_price);
        return "- " + (item.title || "Untitled") + " - " + price;
      });
      if (extra) lines.push(extra);
      if (isDiscountActive()) lines.push("- 10% discount applied with code THANKS10");
      lines.push("");
      lines.push("Total: " + formatPrice(total));
      const body = "Kia ora,\r\n\r\nI'm interested in the following books I saved on your website:\r\n\r\n" + lines.join("\r\n") + "\r\n\r\nCould you please let me know the postage cost for these books? Pickup from Whanganui is also available.\r\n\r\nThank you,\r\nName: ";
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
