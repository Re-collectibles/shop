/* =============================================
   RE-COLLECTIBLES BOOKSHOP — script.js
   ============================================= */

let allData = [];
let PHOTOS = {};
fetch("data/photos.json").then(r => r.ok ? r.json() : {}).then(j => { PHOTOS = j || {}; }).catch(() => {});
function photoFor(item){ return PHOTOS[item.product_id_for_member] || PHOTOS[item.sku] || null; }
function coverImg(item){ const ph = photoFor(item); if(!ph || !ph.cover) return ""; return `<img class="shop-cover" src="${ph.cover}" alt="Cover" loading="lazy" style="width:100%;border-radius:6px;margin-bottom:8px;">`; }
function contentsImg(item){ const ph = photoFor(item); if(!ph || !ph.contents) return ""; return `<h3>Contents page</h3><img class="shop-contents" src="${ph.contents}" alt="Contents page" loading="lazy" style="width:100%;border-radius:6px;">`; }
/* Cap photo sizes on wide (desktop) screens; phones keep full-width photos */
(function(){
  const st = document.createElement("style");
  st.textContent = "@media (min-width:700px){ img.shop-cover{max-width:380px;display:block;margin:0 auto 8px;} img.shop-contents{max-width:400px;display:block;margin:0 auto;} }";
  document.head.appendChild(st);
})();
let top300 = [];
let featured = [];
let expandedItems = [];
let catalogueObserver = null;
let catalogueRenderToken = 0;
let rotationInterval = null;

/* ---- Utilities ---- */
function shuffleArray(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/* Catalogue order: random, but books under $15 go last (still searchable, just not leading the page),
   so visitors aren't met with the cheapest stock first — and the dearest books don't dominate either. */
function orderCatalogue(list) {
  const hi = list.filter(item => (item.start_price || 0) >= 15);
  const lo = list.filter(item => (item.start_price || 0) < 15);
  return [...shuffleArray(hi), ...shuffleArray(lo)];
}

function truncateText(text, length = 220) {
  if (!text) return "";
  return text.length > length ? text.slice(0, length) + "…" : text;
}

function formatPrice(num) {
  if (num === null || num === undefined || isNaN(num)) return "N/A";
  return `$${Number(num).toFixed(2)}`;
}

function toUniqueId(item) {
  return (item && (item.id || item.listing_id || (item.title || '') + '||' + (item.start_price || ''))) || JSON.stringify(item);
}

function escapeHtml(str) {
  if (str === undefined || str === null) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/* ---- Total stock ---- */
function computeAndShowTotalStock(dataArray) {
  let total = 0;
  dataArray.forEach(item => {
    const n = parseFloat(item.stock_amount);
    if (!isNaN(n)) total += n;
  });
  total = Math.round(total);
  const el = document.getElementById("total-stock");
  if (el) el.textContent = `${total.toLocaleString()} items in catalogue`;
}

/* ---- Load catalogue via meta JSON ---- */
fetch("data/catalogue_meta.json")
  .then(r => {
    if (!r.ok) throw new Error("catalogue_meta.json not found");
    return r.json();
  })
  .then(meta => {
    const csvPath = "data/" + meta.latest_csv;
    loadCatalogue(csvPath);
  })
  .catch(() => {
    // catalogue_meta.json missing — show a clear error
    const container = document.getElementById("product-list");
    if (container) container.innerHTML = `<p class="no-results">Catalogue unavailable — catalogue_meta.json not found. Make sure generate_new_listings.py has been run at least once.</p>`;
    const el = document.getElementById("total-stock");
    if (el) el.textContent = "Catalogue unavailable";
  });

/* ---- Load CSV ---- */
function loadCatalogue(csvPath) {
  Papa.parse(csvPath, {
    download: true,
    header: true,
    complete: function(results) {
      allData = results.data.filter(item => item.title || item.body || item.start_price || item.stock_amount);

      allData.forEach(item => {
        if (item.start_price) {
          item.start_price = parseFloat(item.start_price.toString().replace(/[^0-9.]/g, "")) || 0;
        } else {
          item.start_price = 0;
        }
        if (item.stock_amount !== undefined && item.stock_amount !== null) {
          const s = parseFloat(String(item.stock_amount).replace(/[^0-9.-]/g, ""));
          if (!isNaN(s)) item.stock_amount = Math.round(s);
        }
      });

      computeAndShowTotalStock(allData);
      updateSearchCount(allData.length, false);

      top300 = [...allData].sort((a, b) => b.start_price - a.start_price).slice(0, 300);
      featured = pickRandomUniqueFrom(top300, 5);

      renderFeatured();

      const orderedAllDisplay = orderCatalogue(allData);
      renderAllProducts(orderedAllDisplay);

      rotationInterval = setInterval(() => {
        featured = pickRandomUniqueFrom(top300, 5);
        renderFeatured(true);
      }, 30000);

      const searchInput = document.getElementById("search");
const featuredSection = document.querySelector(".featured-section");
function updateFeaturedSearching() {
  if (featuredSection) {
    featuredSection.classList.toggle("searching", searchInput.value.trim().length > 0);
  }
}
      const searchTracker = window.ShopAnalytics?.createSearchTracker("full_catalogue");
      let searchDebounceTimer = null;
  // Search relevance: a query word matches at the start of a word, so
  // "war" matches "war", "wars" and "wartime" but not "forward" or
  // "Edward". Every query word must match somewhere in the item.
  function wordStartsIn(text, word) {
    let from = 0;
    for (;;) {
      const at = text.indexOf(word, from);
      if (at < 0) return false;
      if (at === 0 || !/[a-z0-9_]/.test(text[at - 1])) return true;
      from = at + 1;
    }
  }
  // Rank a hit: title matches first, then subtitle (author/subject),
  // then description. The match test itself covers all three fields.
  function searchRank(item, words) {
    const title = (item.title || "").toLowerCase();
    const subtitle = (item.subtitle || "").toLowerCase();
    const body = (item.body || "").toLowerCase();
    if (words.every(word => wordStartsIn(title, word))) return 0;
    if (words.every(word => wordStartsIn(subtitle, word))) return 1;
    return 2;
  }
  function searchMatches(item, words) {
    const title = (item.title || "").toLowerCase();
    const subtitle = (item.subtitle || "").toLowerCase();
    
    return words.every(word => wordStartsIn(title, word) || wordStartsIn(subtitle, word) || wordStartsIn((item.body || "").toLowerCase(), word));
  }

  function runSearch() {
        const query = searchInput.value.trim().toLowerCase();
  updateFeaturedSearching();
        if (!query) {
          searchTracker?.cancel();
          const orderedAllDisplay = orderCatalogue(allData);
          renderAllProducts(orderedAllDisplay);
          updateSearchCount(allData.length, false);
          return;
        }
        const words = query.split(/\s+/).filter(Boolean);
              const filtered = allData.filter(item => {
          return searchMatches(item, words);
        });
        const orderedFiltered = orderCatalogue(filtered).map(item => ({ item, rank: searchRank(item, words) })).sort((a, b) => a.rank - b.rank).map(entry => entry.item);
        renderAllProducts(orderedFiltered);
        updateSearchCount(filtered.length, true, query);
        searchTracker?.schedule(query, filtered.length);
}
searchInput.addEventListener("input", () => {
  clearTimeout(searchDebounceTimer);
  searchDebounceTimer = setTimeout(runSearch, 300);
      });

      searchInput.addEventListener("keydown", e => {
        if (e.key === "Enter" && !e.isComposing) searchTracker?.flush();
      });

      document.getElementById("clear-search").addEventListener("click", () => {
        searchTracker?.cancel();
        clearTimeout(searchDebounceTimer);
  searchInput.value = "";
  updateFeaturedSearching();
        const orderedAllDisplay = orderCatalogue(allData);
        renderAllProducts(orderedAllDisplay);
        updateSearchCount(allData.length, false);
        searchInput.focus();
      });
    },
    error: function() {
      const container = document.getElementById("product-list");
      if (container) container.innerHTML = `<p class="no-results">Could not load catalogue. Please check your data file path.</p>`;
      const el = document.getElementById("total-stock");
      if (el) el.textContent = "Catalogue unavailable";
    }
  });
}

/* ---- Search count helper ---- */
function updateSearchCount(count, isFiltered, query = "") {
  const el = document.getElementById("search-count");
  if (!el) return;
  if (!isFiltered) {
    el.textContent = "";
    return;
  }
  if (count === 0) {
    el.textContent = `No results found for "${query}"`;
  } else {
    el.textContent = `${count.toLocaleString()} result${count !== 1 ? "s" : ""} for "${query}"`;
  }
}

/* ---- Helpers ---- */
function pickRandomUniqueFrom(sourceArr, n) {
  const copy = shuffleArray(sourceArr);
  return copy.slice(0, Math.min(n, copy.length));
}

function renderFeatured(animate = false) {
  const featuredContainer = document.getElementById("featured-list");
  if (animate) {
    featuredContainer.classList.add("fade-out");
    setTimeout(() => {
      featuredContainer.classList.remove("fade-out");
      featuredContainer.innerHTML = "";
      featured.forEach((item, idx) => {
        featuredContainer.appendChild(createFeaturedCard(item, idx));
      });
    }, 700);
    return;
  }
  featuredContainer.innerHTML = "";
  featured.forEach((item, idx) => {
    featuredContainer.appendChild(createFeaturedCard(item, idx));
  });
}

function createFeaturedCard(item, index) {
  const div = document.createElement("div");
  div.className = "product";
  div.dataset.featuredIndex = index;
  div.style.animationDelay = `${index * 60}ms`;

  const title = item.title || "Untitled";
  const truncated = truncateText(item.body || "", 220);

  div.innerHTML = `
    <h2>${escapeHtml(title)}</h2>
    ${coverImg(item)}
    <div class="truncated">${escapeHtml(truncated)}</div>
    <div class="show-more" role="button" tabindex="0">Read more</div>
    <div class="price">${formatPrice(item.start_price)}</div>
  `;

  attachCardFavButton(div, item);
  const showMore = div.querySelector(".show-more");
  showMore.addEventListener("click", (e) => {
    e.stopPropagation();
    appendExpandedItem(item);
  });
  showMore.addEventListener("keydown", (e) => {
    if ((e.key === "Enter" || e.key === " ") && !e.target.closest(".fav-btn")) {
      e.preventDefault();
      e.stopPropagation();
      appendExpandedItem(item);
    }
  });

  // Tap anywhere on the card to open the item
  div.style.cursor = "pointer";
  div.setAttribute("role", "button");
  div.setAttribute("tabindex", "0");
  div.addEventListener("click", () => appendExpandedItem(item));
  div.addEventListener("keydown", (e) => {
    if ((e.key === "Enter" || e.key === " ") && !e.target.closest(".fav-btn")) {
      e.preventDefault();
      appendExpandedItem(item);
    }
  });

  return div;
}

function appendExpandedItem(item) {
  const id = toUniqueId(item);
  if (expandedItems.some(x => toUniqueId(x) === id)) {
    const existingEl = document.querySelector(`#expanded-list .expanded-card[data-id="${encodeURIComponent(id)}"]`);
    if (existingEl) existingEl.scrollIntoView({ behavior: "smooth", block: "center" });
    return;
  }
  expandedItems.push(item);
  renderExpandedList();
}

function renderExpandedList() {
  const container = document.getElementById("expanded-list");
  container.innerHTML = "";

  expandedItems.forEach(item => {
    const id = toUniqueId(item);
    const div = document.createElement("div");
    div.className = "product featured-expanded expanded-card";
    div.dataset.id = encodeURIComponent(id);

    const title = item.title || "Untitled";
    const body = item.body || "No description available.";
    const price = formatPrice(item.start_price);

    let stock = "N/A";
    if (item.stock_amount !== undefined && item.stock_amount !== null) {
      const stockNum = parseFloat(item.stock_amount);
      if (!isNaN(stockNum)) stock = Math.round(stockNum).toString();
    }

    div.innerHTML = `
      <h2>${escapeHtml(title)}</h2>
      <div class="expanded-photos">${coverImg(item)}<div class="expanded-contents">${contentsImg(item)}</div></div>
      <p>${escapeHtml(body)}</p>
      
      <div class="price">${price}</div>
      <div class="stock-right">Stock: ${escapeHtml(stock)}</div>
      <button class="close-btn close-btn-bottom" style="display:block;width:100%;padding:14px;font-size:18px;margin-top:16px;">✕ Close</button>
    `;

    attachPanelFavButton(div, item);
      container.appendChild(div);

    div.querySelectorAll('.close-btn').forEach(btn => btn.addEventListener('click', () => {
      expandedItems = expandedItems.filter(x => toUniqueId(x) !== id);
      renderExpandedList();
    }));
  });

  const last = container.lastElementChild;
  if (last) last.scrollIntoView({ behavior: "smooth", block: "center" });
}

function renderAllProducts(products) {
  const container = document.getElementById("product-list");
  container.innerHTML = "";

  if (!products || products.length === 0) {
    container.innerHTML = `<p class="no-results">No items found. Try a different search term.</p>`;
    return;
  }

  const CHUNK = 100;
  let offset = 0;

  // Only the first 100 cards go on the page; more load as you scroll (or tap Show more),
  // so the page opens fast instead of building all 2,600+ cards and photos at once.
  if (catalogueObserver) { catalogueObserver.disconnect(); catalogueObserver = null; }
  const myToken = ++catalogueRenderToken;
  const sentinel = document.createElement("div");
  sentinel.className = "catalogue-more-sentinel";
  const moreBtn = document.createElement("button");
  moreBtn.className = "catalogue-more-btn";
  moreBtn.style.cssText = "display:block;width:100%;padding:14px;font-size:18px;margin:16px 0;";
  moreBtn.addEventListener("click", () => renderChunk());

  function updateMore() {
    const remaining = products.length - offset;
    if (remaining <= 0) {
      sentinel.remove();
      moreBtn.remove();
      if (catalogueObserver) { catalogueObserver.disconnect(); catalogueObserver = null; }
      return;
    }
    moreBtn.textContent = `Show more (${remaining.toLocaleString()} more)`;
    container.appendChild(sentinel);
    container.appendChild(moreBtn);
  }

  function renderChunk() {
    if (myToken !== catalogueRenderToken) return;
    const slice = products.slice(offset, offset + CHUNK);
    sentinel.remove();
    moreBtn.remove();
    slice.forEach(p => {
      const div = document.createElement("div");
      div.className = "product";

      const title = p.title || "Untitled";
      const body = p.body || "";
      const price = formatPrice(p.start_price);

      let stock = "N/A";
      if (p.stock_amount !== undefined && p.stock_amount !== null) {
        const stockNum = parseFloat(p.stock_amount);
        if (!isNaN(stockNum)) stock = Math.round(stockNum).toString();
      }

      div.innerHTML = `
        <h2>${escapeHtml(title)}</h2>
        ${coverImg(p)}
        <div class="truncated">${escapeHtml(truncateText(body, 220))}</div>
        <div class="show-more" role="button" tabindex="0">Read more</div>
        <div class="price">${price}</div>
        <div class="stock-right">Stock: ${escapeHtml(stock)}</div>
      `;

      attachCardFavButton(div, p);
       const togglePanel = () => {
        const existingPanel = div.nextElementSibling;
        if (existingPanel && existingPanel.classList.contains('catalogue-expanded-panel')) {
          existingPanel.remove();
          return;
        }

        document.querySelectorAll('.catalogue-expanded-panel').forEach(el => el.remove());

        const panel = document.createElement('div');
        panel.className = 'catalogue-expanded-panel';
        panel.innerHTML = `
          <h2>${escapeHtml(title)}</h2>
          <div class="expanded-photos">${coverImg(p)}<div class="expanded-contents">${contentsImg(p)}</div></div>
          <p>${escapeHtml(body)}</p>
          
          <div class="price">${price}</div>
          <div class="stock-right">Stock: ${escapeHtml(stock)}</div>
          <button class="close-btn close-btn-bottom" style="display:block;width:100%;padding:14px;font-size:18px;margin-top:16px;">✕ Close</button>
        `;

        attachPanelFavButton(panel, p);
        panel.querySelectorAll('.close-btn').forEach(btn => btn.addEventListener('click', () => panel.remove()));
        div.after(panel);
        panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      };

      div.querySelector('.show-more').addEventListener('click', togglePanel);

      // Tap anywhere on the card to open the item
      div.style.cursor = "pointer";
      div.setAttribute("role", "button");
      div.setAttribute("tabindex", "0");
      div.addEventListener("click", (e) => {
        if (e.target.closest(".show-more") || e.target.closest(".fav-btn")) return; // already handled above
        togglePanel();
      });
      div.addEventListener("keydown", (e) => {
        if ((e.key === "Enter" || e.key === " ") && !e.target.closest(".fav-btn")) {
          e.preventDefault();
          togglePanel();
        }
      });

      container.appendChild(div);
    });

    offset += CHUNK;
    updateMore();
  }

  renderChunk();
  catalogueObserver = new IntersectionObserver((entries) => {
    if (entries.some(e => e.isIntersecting)) renderChunk();
  }, { rootMargin: "800px" });
  catalogueObserver.observe(sentinel);
}

// Back to top
const backToTopBtn = document.getElementById("back-to-top");
const toggleBackToTop = () => backToTopBtn.classList.toggle("visible", window.scrollY > 600);

window.addEventListener("scroll", toggleBackToTop, { passive: true });
toggleBackToTop();
backToTopBtn.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));

// Favourites — saved in the visitor's own browser (localStorage), keyed by product ID.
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
  try {
    localStorage.setItem(FAVOURITES_KEY, JSON.stringify(ids));
  } catch (e) {}
}
function isFavourite(id) {
  return !!id && loadFavourites().indexOf(id) !== -1;
}
function toggleFavourite(id) {
  if (!id) return false;
  const favs = loadFavourites();
  const at = favs.indexOf(id);
  const saved = at === -1;
  if (saved) favs.push(id);
  else favs.splice(at, 1);
  saveFavourites(favs);
  updateSavedCount();
  refreshFavUI(id);
  return saved;
}
function updateSavedCount() {
  const countEl = document.getElementById("saved-count");
  if (countEl) countEl.textContent = String(loadFavourites().length);
}
function syncFavButton(btn, id) {
  const saved = isFavourite(id);
  btn.classList.toggle("favourited", saved);
  btn.setAttribute("aria-pressed", saved ? "true" : "false");
  if (btn.classList.contains("fav-btn-panel")) {
    btn.innerHTML = saved ? "&hearts; Saved to favourites" : "&#9825; Save to favourites";
  } else {
    btn.textContent = saved ? "\u2665" : "\u2661";
  }
}
function refreshFavUI(id) {
  if (!id) return;
  const saved = isFavourite(id);
  document.querySelectorAll('[data-fav-id="' + CSS.escape(id) + '"]').forEach((el) => {
    if (el.classList.contains("product") || el.classList.contains("catalogue-expanded-panel")) el.classList.toggle("favourited", saved);
    if (el.classList.contains("fav-btn") || el.classList.contains("fav-btn-panel")) syncFavButton(el, id);
  });
}
function refreshAllFavUI() {
  document.querySelectorAll(".fav-btn, .fav-btn-panel").forEach((btn) => syncFavButton(btn, btn.dataset.favId));
  document.querySelectorAll(".product[data-fav-id], .catalogue-expanded-panel[data-fav-id]").forEach((el) => el.classList.toggle("favourited", isFavourite(el.dataset.favId)));
}
function attachCardFavButton(cardEl, item) {
  const id = favouriteId(item);
  if (!id) return;
  cardEl.dataset.favId = id;
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "fav-btn";
  btn.dataset.favId = id;
  btn.setAttribute("aria-label", "Save to favourites");
  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    toggleFavourite(id);
  });
  syncFavButton(btn, id);
  cardEl.appendChild(btn);
  cardEl.classList.toggle("favourited", isFavourite(id));
}
function attachPanelFavButton(panelEl, item) {
  const id = favouriteId(item);
  if (!id) return;
  panelEl.dataset.favId = id;
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "fav-btn-panel";
  btn.dataset.favId = id;
  btn.addEventListener("click", () => toggleFavourite(id));
  syncFavButton(btn, id);
  const closeBtn = panelEl.querySelector(".close-btn");
  if (closeBtn) closeBtn.before(btn);
  else panelEl.appendChild(btn);
  panelEl.classList.toggle("favourited", isFavourite(id));
}
updateSavedCount();
window.addEventListener("storage", (e) => {
  if (e.key === FAVOURITES_KEY) {
    updateSavedCount();
    refreshAllFavUI();
  }
});