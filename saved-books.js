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
function photoFor(item){ return PHOTOS[item.product_id_for_member] || PHOTOS[item.sku] || null; }
function thumbUrl(url){ if(!url) return url; const m = url.match(/storage\.googleapis\.com\/prod-photo-store-bucket\/(\d+)/); if(!m) return url; return "https://wsrv.nl/?url=ssl:storage.googleapis.com/prod-photo-store-bucket/" + m[1] + "&w=400&q=80&output=jpg"; }
function coverImg(item){ const ph = photoFor(item); if(!ph || !ph.cover) return ""; const t = thumbUrl(ph.cover); return `<img class="shop-cover" src="${t}" data-full="${ph.cover}" alt="${escapeHtml(item.title)} cover" onerror="this.onerror=null;this.src=this.dataset.full;">`; }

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
    return `<div class="product"><h2>${escapeHtml(item.title)}</h2>${coverImg(item)}<div class="price">${formatPrice(item.start_price)}</div><button class="remove-btn" type="button" data-remove-id="${escapeHtml(id)}">&times; Remove from saved books</button></div>`;
  }).join("");
  list.querySelectorAll(".remove-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.getAttribute("data-remove-id");
      saveFavourites(loadFavourites().filter((savedId) => savedId !== id));
      renderSaved(allData);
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
    list.after(enquiry);
  }
  if (items.length === 0) {
    enquiry.style.display = "none";
  } else {
    enquiry.style.display = "";
    const buildHref = (shown, extra) => {
      const lines = shown.map((item) => "- " + (item.title || "Untitled") + " - " + formatPrice(item.start_price) + " (" + favouriteId(item) + ")");
      if (extra) lines.push(extra);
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
      complete: (results) => { photosReady.then(() => renderSaved(results.data || [])); }
    });
  })
  .catch(() => renderSaved([]));

// Back to top
const backToTopBtn = document.getElementById("back-to-top");
const toggleBackToTop = () => backToTopBtn.classList.toggle("visible", window.scrollY > 600);
window.addEventListener("scroll", toggleBackToTop, { passive: true });
toggleBackToTop();
backToTopBtn.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
