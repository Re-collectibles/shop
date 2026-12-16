/* =============================================
   RE-COLLECTIBLES BOOKSHOP — script.js
   ============================================= */

let allData = [];
let PHOTOS = {};
fetch("data/photos.json").then(r => r.ok ? r.json() : {}).then(j => { PHOTOS = j || {}; }).catch(() => {});
function photoFor(item){ return PHOTOS[item.product_id_for_member] || PHOTOS[item.sku] || null; }
function coverImg(item){ const ph = photoFor(item); if(!ph || !ph.cover) return ""; return `<img class="shop-cover" src="${ph.cover}" alt="Cover" loading="lazy" style="width:100%;border-radius:6px;margin-bottom:8px;">`; }
/* Card thumbnails (Dec 2026): 400px versions via wsrv.nl so cards load fast and use little data on mobile and desktop. Opened items still show the full-size photo. If the thumbnail service ever fails, the image falls back to the original full-size URL. To go back, use coverImg() on the cards again. */
function thumbUrl(url){ if(!url) return url; const m = url.match(/storage\.googleapis\.com\/prod-photo-store-bucket\/(\d+)/); if(!m) return url; return "https://wsrv.nl/?url=ssl:storage.googleapis.com/prod-photo-store-bucket/" + m[1] + "&w=400&q=80&output=jpg"; }
function coverThumbImg(item){ const ph = photoFor(item); if(!ph || !ph.cover) return ""; const t = thumbUrl(ph.cover); return `<img class="shop-cover" src="${t}" data-full="${ph.cover}" alt="Cover" loading="lazy" onerror="this.onerror=null;this.src=this.dataset.full;" style="width:100%;border-radius:6px;margin-bottom:8px;">`; }

/* ---- Browse by subject (Dec 2026) ----
   A subject matches a book in two ways. Title or subtitle: ANY of its words
   appears at the start of a word (same matching as search), so "painting"
   also matches "Paintings" in a title. Description: only the subject's
   bodyWords count, and only as whole words (a trailing s/es allowed), so
   "artist" matches "artists" but not "artistic", and "gold" matches "gold"
   but not "golden". This is the drill-down fix of 16 Dec 2026: nearly every
   listing description contains a contents list ("the churches", "the
   school", "gold mining", "illustrated with paintings"), so a single
   passing mention in the description used to flood every subject with
   local histories that are not about it — Goldfields of Otago sat in Art &
   Photography only because its description lists "early paintings" among
   its illustrations, and Colac Bay sat in Church & School only because its
   contents list mentions the public school. Words that are passing mentions
   in nearly every description (paintings, photography, town names) only
   count in the title, so a book has to be ABOUT the subject to list under
   it. A region's town names only count in the title too — in a description
   they are usually a cemetery or contents list — while the region name
   itself still counts in the description. Macrons are ignored, so "maori"
   also matches "Māori". Picking a subject lists its books highest-price
   first instead of the usual random order, with books that have the subject
   in the title or subtitle leading, and books that only mention it in the
   description after them. Search still works on top of a picked subject.
   "exclude" phrases veto a subject outright (a title saying "Hamilton Jet"
   is the jet boat, not the city of Hamilton). */
const SUBJECTS = [
  { group: "Islands" },
  { id: "north-island", label: "North Island", words: ["northland","whangarei","bay of islands","kerikeri","kaikohe","kaitaia","russell","hokianga","cape reinga","auckland","waikato","hamilton","cambridge","te awamutu","matamata","huntly","morrinsville","raglan","coromandel","thames","whitianga","whangamata","bay of plenty","tauranga","rotorua","whakatane","opotiki","taupo","turangi","king country","te kuiti","taumarunui","taranaki","new plymouth","hawera","stratford","eltham","inglewood","waitara","whanganui","wanganui","manawatu","palmerston north","feilding","levin","foxton","dannevirke","taihape","hawke","napier","hastings","wairoa","waipukurau","havelock north","wairarapa","masterton","carterton","greytown","featherston","martinborough","wellington","porirua","hutt","kapiti","paraparumu","otaki","gisborne"], bodyWords: ["north island","northland","auckland","waikato","coromandel","bay of plenty","taupo","king country","taranaki","whanganui","wanganui","manawatu","hawke","wairarapa","wellington"], exclude: ["virgil","kingston flyer","giffords of oamaru","central otago history in bite sized chunks"] },
  { id: "south-island", label: "South Island", words: ["nelson","motueka","takaka","tasman","marlborough","blenheim","picton","kaikoura","canterbury","christchurch","timaru","ashburton","rangiora","akaroa","west coast","greymouth","westport","hokitika","reefton","otago","dunedin","queenstown","wanaka","alexandra","cromwell","oamaru","balclutha","southland","invercargill","gore","te anau","fiordland","milford","molesworth","queensland harry","dwindle river"], bodyWords: ["south island","nelson","marlborough","canterbury","otago","southland"], exclude: ["printed christchurch","tasman relations"] },
  { group: "North Island regions" },
  { id: "northland", label: "Northland", words: ["northland","whangarei","bay of islands","kerikeri","kaikohe","kaitaia","russell","hokianga","cape reinga","kaipara"], bodyWords: ["northland"], exclude: ["virgil","glengaray"] },
  { id: "auckland", label: "Auckland", words: ["auckland","mount eden"], bodyWords: [] },
  { id: "waikato", label: "Waikato", words: ["waikato","hamilton","cambridge","te awamutu","matamata","huntly","morrinsville","raglan"], bodyWords: ["waikato"], exclude: ["hamilton jet","lewis hamilton"] },
  { id: "coromandel", label: "Coromandel", words: ["coromandel","thames","whitianga","whangamata"], bodyWords: ["coromandel"], excludeBody: ["coromandel press"], exclude: ["kingston flyer"] },
  { id: "bay-of-plenty", label: "Bay of Plenty", words: ["bay of plenty","tauranga","rotorua","whakatane","opotiki","te puke","tarawera"], bodyWords: ["bay of plenty"] },
  { id: "taupo", label: "Taupo", words: ["taupo","turangi"], bodyWords: ["taupo"] },
  { id: "king-country", label: "King Country", words: ["king country","te kuiti","taumarunui"], bodyWords: ["king country"] },
  { id: "taranaki", label: "Taranaki", words: ["taranaki","new plymouth","hawera","stratford","eltham","inglewood","waitara","nukumaru"], bodyWords: ["taranaki"] },
  { id: "whanganui", label: "Whanganui", words: ["whanganui","wanganui"], bodyWords: ["whanganui","wanganui"], excludeBody: ["whanganui-a-hei"] },
  { id: "manawatu", label: "Manawatu", words: ["manawatu","palmerston north","feilding","levin","foxton","dannevirke","taihape","rangitikei","ngaio station","tiraumea","colyton","mangatainoka","makuri","aokautere","waiouru"], bodyWords: ["manawatu"], exclude: ["two years interlude"] },
  { id: "hawkes-bay", label: "Hawke's Bay", words: ["hawke","napier","hastings","wairoa","waipukurau","havelock north"], bodyWords: ["hawke"], exclude: ["te wairoa"] },
  { id: "wairarapa", label: "Wairarapa", words: ["wairarapa","masterton","carterton","greytown","featherston","martinborough"], bodyWords: ["wairarapa"] },
  { id: "wellington", label: "Wellington", words: ["wellington","porirua","hutt","kapiti","paraparumu","otaki"], bodyWords: [] },
  { group: "South Island regions" },
  { id: "nelson", label: "Nelson", words: ["nelson","motueka","takaka","tasman","golden bay","moutere"], bodyWords: ["nelson"], exclude: ["tasman relations","glens of tekoa"], excludeBody: ["max nelson"] },
  { id: "marlborough", label: "Marlborough", words: ["marlborough","blenheim","picton","kaikoura","molesworth"], bodyWords: ["marlborough"] },
  { id: "canterbury", label: "Canterbury", words: ["canterbury","christchurch","timaru","ashburton","rangiora","akaroa","molesworth","mackenzie","malvern","algidus","lilybank","queensland harry"], bodyWords: ["canterbury","tekapo"], exclude: ["printed christchurch","tools of flyfishing","rev john mason","jamestown abandoned township","different worlds","history of the public works department"] },
  { id: "west-coast", label: "West Coast", words: ["west coast","greymouth","westport","hokitika","reefton","arawhata"], bodyWords: [] },
  { id: "otago", label: "Otago", words: ["otago","dunedin","queenstown","wanaka","alexandra","cromwell","oamaru","balclutha","clutha","wakatipu","chaslands","dwindle river"], bodyWords: ["otago","kurow"] },
  { id: "southland", label: "Southland", words: ["southland","invercargill","gore","te anau","fiordland","milford"], bodyWords: ["southland"] },
  { group: "Topics" },
  { id: "maori", label: "Māori", words: ["maori","iwi","hapu","waka","marae","waitangi","treaty","tangata whenua","kaumatua","haka","hongi","moko"], bodyWords: ["maori","iwi","hapu","waka","marae","waitangi","treaty","tangata whenua","kaumatua","haka","hongi","moko"], exclude: ["waitangi station","wakatipu"], excludeBody: ["maori cemetery"] },
  { id: "war", label: "War and Military", words: ["war","wartime","ww1","ww2","world war","gallipoli","anzac","military","soldier","battle","army","navy","air force","rnzaf","trench","veteran","somme","passchendaele","el alamein","vietnam","korea","regiment","battalion","spitfire","raf","rsa","expeditionary","commando","d-day","infantry","wwi"], bodyWords: ["anzac","gallipoli","somme","passchendaele","el alamein","rnzaf","regiment","battalion","ww1","ww2","world war","veteran","trench","military","soldier","combat"], exclude: ["car supplement","endless quest","shadowhunters","baldurs gate","westpac","pioneers of otara"] },
  { id: "maritime", label: "Maritime & Ships", words: ["ship","shipping","maritime","boat","yacht","ferry","harbour","sail","seafarer","naval","wreck","steamer","vessel","marine","whaling","whaler"], bodyWords: ["maritime","boat","boats","yacht","yachts","yachting","ferry","ferries","harbour","harbours","sail","sailing","sailed","sails","seafarer","seafarers","naval","wreck","wrecks","wrecked","steamboat"], exclude: ["paparoa matakohe","albertland","great northern wairoa","pioneers of otara","old thorndon","sixty six short chapters"] },
  { id: "railways", label: "Railways & Trams", words: ["railway","rail","trains","locomotive","tram","farewell to steam"], bodyWords: ["railway","railways","rail","rails","trains","locomotive","locomotives","tram","trams"], exclude: ["road train","training days","tramping","discover fiordland"] },
  { id: "road-transport", label: "Road & Transport", words: ["transport","road","coach","truck","motor"], bodyWords: ["transport","road","roads","coach","coaches","truck","trucks","motor","motors"], excludeBody: ["whitemans road","motor vessel"], exclude: ["paparoa matakohe","albertland","great northern wairoa"] },
  { id: "aviation", label: "Aviation", words: ["aviation","aircraft","pilot","aeroplane","airplane","flying"], bodyWords: ["aviation","aircraft","pilot","pilots","aeroplane","aeroplanes","airplane","airplanes"], exclude: ["wizarding world","flying books","flying fox","flying saucers"], excludeBody: ["khaki angels"] },
  { id: "hunting-fishing", label: "Hunting & Fishing", words: ["hunt","fish","trout","deer","duckshoot","angling","angler","gun dog","stags","trapping","opossum"], bodyWords: ["hunt","hunting","hunter","hunters","fish","fishing","fisherman","fishermen","trout","deer","duckshoot","angling","angler","anglers"], exclude: ["words on wings","james hunt","endangered species","pioneers of otara"] },
  { id: "family", label: "Family & Genealogy", words: ["family","genealog","ancestor","descendant"], bodyWords: ["genealogy","genealogical","ancestor","ancestors","descendant","descendants"] },
  { id: "church-school", label: "Church & School", words: ["church","school","education","college","parish","st john","st paul","st mark","st mary","st peter","st andrew","st luke","st matthew","st joseph","st patrick","st george","st james","st thomas","st anne","st cuthbert","st hilda","st bede","all saints","sisters"], bodyWords: [], exclude: ["ian church"] },
  { id: "gold-mining", label: "Gold & Mining", words: ["gold","mining","miner","goldfield"], bodyWords: ["mining","miner","miners","goldfield","goldfields"], exclude: ["golden jubilee","golden anniversary","golden age","golden haze","golden years","golden shears","golden arches","little golden book","a golden bay life","bnz in golden bay","golden bay walks","goldston","blue and gold","vintage gold","real gold","no bugles no drums","challenging brass","lawson","pioneers of otara"] },
  { id: "natural-history", label: "Natural History", words: ["bird","plant","flora","fauna","geology","butterfl","moths","flower","insect","shell"], bodyWords: ["bird","birds","birding","plant","plants","flora","fauna","geology","butterfly","butterflies","moth","moths","flower","flowers","insect","insects","shell","shells"], exclude: ["ulster plantation","shell oil","butterfly house"] },
  { id: "art-photo", label: "Art & Photography", words: ["artist","painting","photography","artwork","sculpture","sculptor","photographer"], bodyWords: ["artist","artists","sculpture","sculptures"] },
  { id: "biography", label: "Biography & Memoir", words: ["biograph","memoir","memories","autobiograph"], bodyWords: ["biography","biographies","biographical","memoir","memoirs","autobiography","autobiographies"] },
  { id: "sport", label: "Sport", words: ["rugby","cricket","sport","racing","horse","football"], bodyWords: ["rugby","cricket","sport","sports","racing","football"], exclude: ["chronicles of narnia","historic transport","kaiwaka history","tales of the mails","judge brown","pack horse to jet","bob simmonds","pioneers of otara"] },
  { id: "farming", label: "Farming & Country", words: ["farm","station","rural","sheep","cattle","wool","bob simmonds","ormond poverty bay","shepherd's dogs","shepherd's companion","smallfarming","dairy factories","agricultural history","agricultural society","landcorp","dogs and stock","glengaray"], bodyWords: [], exclude: ["stationary office","police station","mcmurdo station","mission station","whaling station","quarantine station","rural road transport","manawatu railway","australian station","power station","wellington regional rail","norfolk pioneer whalers","police history","waiaua","my life on rees","lilybank","algidus","simons hill","mesopotamia","station life in new zealand","muzzle","tutira","glenaray","glenmore","history of molesworth station","molesworth stories","remembered trails","tussock jumper","waitangi station","station years","early stations of hawkes bay miriam macgregor","historic sheep stations","history of sheep stations north","queensland harry","early south canterbury runs","ngaio station","high peak station","glens of tekoa","rangitikei turakina valley","maxwell & nukumaru","st faiths","strachan family tree","wanaka story","observations of a rural nurse","okoia district","ararimu centennial","apiti district","early new zealand trademarks","petone first 100 years","kaiwaka history","lunesdale","bush carpenters","rural glenfield","rural parish","appletree farm","vintage machinery magazine","kaukatea school"] },
];
function normSubjectText(s){ return (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[.']/g, ""); }
/* Subject panel layout: right-hand column on wide screens, dropdown above the books on phones. */
(function(){
  const st = document.createElement("style");
  st.textContent = ".catalogue-wrap{display:flex;gap:24px;align-items:flex-start;}.catalogue-wrap #product-list{flex:1 1 auto;min-width:0;}.subject-panel{flex:0 0 240px;width:240px;background:#fffdf7;border:1px solid #e3d9c2;border-radius:8px;padding:14px 16px;position:sticky;top:16px;}.subject-panel h3{margin:0 0 4px;font-size:17px;}.subject-panel .subject-toggle{display:none;}.subject-group{font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#8a7a5a;margin:14px 0 4px;}.subject-btn{display:flex;justify-content:space-between;gap:8px;width:100%;text-align:left;background:none;border:none;border-bottom:1px solid #f0e8d5;padding:7px 2px;cursor:pointer;font-size:15px;color:var(--ink,#1a1208);}.subject-btn:hover{color:#a33;}.subject-btn[aria-pressed=\"true\"]{font-weight:700;border-left:3px solid #b5892e;padding-left:8px;}.subject-count{color:#8a7a5a;font-size:13px;white-space:nowrap;}@media (max-width:900px){.catalogue-wrap{flex-direction:column;}.catalogue-wrap #product-list{width:100%;}.subject-panel{width:100%;flex:none;position:static;order:-1;padding:10px 14px;}.subject-panel .subject-toggle{display:block;width:100%;text-align:left;background:none;border:none;font-size:16px;font-weight:700;cursor:pointer;padding:4px 0;color:var(--ink,#1a1208);}.subject-panel .subject-list{display:none;}.subject-panel.subject-open .subject-list{display:block;}}";
  document.head.appendChild(st);
})();
function contentsImg(item){ const ph = photoFor(item); if(!ph || !ph.contents) return ""; return `<img class="shop-contents" src="${ph.contents}" alt="Contents page" loading="lazy" style="width:100%;border-radius:6px;">`; }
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

      // ?unsave=PR1,PR2 — remove listed items from favourites (used to
      // clear fixed books out of Saved books after Malcolm's check list
      // is shortened; the parameter is then removed from the URL).
      try {
        const unsaveParam = new URLSearchParams(location.search).get("unsave");
        if (unsaveParam) {
          const remove = new Set(unsaveParam.split(",").map((s) => s.trim()).filter(Boolean));
          const favs = loadFavourites().filter((id) => !remove.has(id));
          saveFavourites(favs); updateSavedCount(); refreshAllFavUI();
          history.replaceState(null, "", location.pathname + location.hash);
        }
      } catch (e) {}

      // ?save=PR1,PR2 — add listed catalogue items to favourites (used to
      // load Malcolm's check list into Saved books; only IDs in the
      // catalogue are added, and the parameter is then removed from the URL).
      try {
        const saveParam = new URLSearchParams(location.search).get("save");
        if (saveParam) {
          const valid = new Set(allData.map((item) => favouriteId(item)));
          const favs = loadFavourites();
          let changed = false;
          saveParam.split(",").map((s) => s.trim()).filter(Boolean).forEach((id) => {
            if (valid.has(id) && favs.indexOf(id) === -1) { favs.push(id); changed = true; }
          });
          if (changed) { saveFavourites(favs); updateSavedCount(); refreshAllFavUI(); }
          history.replaceState(null, "", location.pathname + location.hash);
        }
      } catch (e) {}

      setTimeout(buildSubjectPanel, 0);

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

  // Catalogue view: search words and/or the picked subject, combined.
  // Subject only: highest price first, a stable order instead of the random mix.
  function applyCatalogueView() {
    const query = searchInput.value.trim().toLowerCase();
    updateFeaturedSearching();
    let list = allData;
    if (activeSubject) list = list.filter(item => subjectMatches(item, activeSubject));
    if (!query) {
      searchTracker?.cancel();
      if (!activeSubject) {
        renderAllProducts(orderCatalogue(list));
        updateSearchCount(list.length, false);
      } else {
        // Subject picked: books with the subject in the title or subtitle
        // lead, then books that only mention it in the description — each
        // tier highest-price first, so a passing mention never outranks a
        // book that is actually about the subject.
        const byPrice = arr => [...arr].sort((a, b) => (b.start_price || 0) - (a.start_price || 0));
        const titleTier = list.filter(item => subjectTitleMatches(item, activeSubject));
        const bodyTier = list.filter(item => !subjectTitleMatches(item, activeSubject));
        renderAllProducts([...byPrice(titleTier), ...byPrice(bodyTier)]);
        updateSearchCount(list.length, true, activeSubject.label, '"' + activeSubject.label + '"');
      }
      return;
    }
    const words = query.split(/\s+/).filter(Boolean);
    const filtered = list.filter(item => searchMatches(item, words));
    const orderedFiltered = orderCatalogue(filtered).map(item => ({ item, rank: searchRank(item, words) })).sort((a, b) => a.rank - b.rank).map(entry => entry.item);
    renderAllProducts(orderedFiltered);
    updateSearchCount(filtered.length, true, query, activeSubject ? '"' + query + '" in ' + activeSubject.label : "");
    searchTracker?.schedule(query, filtered.length);
  }
  function runSearch() { applyCatalogueView(); }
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
        applyCatalogueView();
        searchInput.focus();
      });

  /* ---- Browse by subject: right-hand list on desktop, dropdown on phones ---- */
  // Whole-word test for descriptions: the word must end at a word boundary,
  // allowing only a trailing plural "s" or "es" — so "artist" matches
  // "artists" but not "artistic", and "gold" matches "gold" but not "golden".
  function wholeWordIn(text, word) {
    let from = 0;
    for (;;) {
      const at = text.indexOf(word, from);
      if (at < 0) return false;
      const beforeOk = at === 0 || !/[a-z0-9_]/.test(text[at - 1]);
      let end = at + word.length;
      if (text[end] === "s") end += 1;
      else if (text[end] === "e" && text[end + 1] === "s") end += 2;
      const afterOk = end >= text.length || !/[a-z0-9_]/.test(text[end]);
      if (beforeOk && afterOk) return true;
      from = at + 1;
    }
  }
  let activeSubject = null;
  function subjectMatches(item, subject) {
    // Category equals subject matter: a book belongs in a subject only if
    // the book is ABOUT that subject. A word in the title or description is
    // not enough on its own — training is not trains, a person's name is not
    // a place, a publisher's address is not the subject, and a golden
    // jubilee is not gold.
    const title = normSubjectText((item.title || "") + " " + (item.subtitle || ""));
    const body = normSubjectText(item.body || "");
    const opening = body.slice(0, 200);
    // Exclude phrases veto the subject outright (a title saying "Hamilton
    // Jet" is the jet boat, not the city of Hamilton). They are checked
    // against the title and against the opening of the description, where
    // the book's real title usually sits — so "Ian Church" the author
    // vetoes Church & School even when he is only named in the opening.
    if (subject.exclude && subject.exclude.some(x => title.indexOf(normSubjectText(x)) >= 0 || opening.indexOf(normSubjectText(x)) >= 0)) return false;
    // excludeBody phrases are checked against the whole listing (title and
    // description) — for a phrase that only ever appears in the description,
    // e.g. "max nelson" is a person in the Molesworth book, not the city.
    if (subject.excludeBody && subject.excludeBody.some(x => (title + " " + body).indexOf(normSubjectText(x)) >= 0)) return false;
    // Title or subtitle: any word at the start of a word (same as search).
    if (subject.words.some(w => wordStartsIn(title, normSubjectText(w)))) return true;
    // Description: only the subject's bodyWords, as whole words. A subject
    // with bodyWords [] (Church & School) matches on the title only — its
    // words turn up in the contents list of nearly every local history.
    const bodyWords = subject.bodyWords !== undefined ? subject.bodyWords : subject.words;
    // Opening of the description (first 200 characters): the book's real
    // title usually sits here, so it is tested like a title — but with
    // whole-word matching only, so "Churchill" cannot match "church", and
    // title-only subjects (bodyWords []) skip it, because their openings
    // are full of publisher addresses.
    if (bodyWords.length > 0 && subject.words.some(w => wholeWordIn(opening, normSubjectText(w)))) return true;
    return bodyWords.some(w => wholeWordIn(body, normSubjectText(w)));
  }
  // Same test, but title and subtitle only — used to rank a subject's books
  // so the books actually about the subject lead the list. The opening of
  // the description counts as title text too (the book's real title usually
  // sits there), with the same whole-word guard and title-only skip as in
  // subjectMatches.
  function subjectTitleMatches(item, subject) {
    const text = normSubjectText((item.title || "") + " " + (item.subtitle || ""));
    if (subject.words.some(w => wordStartsIn(text, normSubjectText(w)))) return true;
    const bodyWords = subject.bodyWords !== undefined ? subject.bodyWords : subject.words;
    if (bodyWords.length === 0) return false;
    const opening = normSubjectText(item.body || "").slice(0, 200);
    return subject.words.some(w => wholeWordIn(opening, normSubjectText(w)));
  }
  function buildSubjectPanel() {
    const list = document.getElementById("product-list");
    if (!list || document.getElementById("subject-panel")) return;
    const wrap = document.createElement("div");
    wrap.className = "catalogue-wrap";
    list.parentNode.insertBefore(wrap, list);
    wrap.appendChild(list);
    const panel = document.createElement("aside");
    panel.className = "subject-panel";
    panel.id = "subject-panel";
    panel.innerHTML = `<h3>Browse by subject</h3><button type="button" class="subject-toggle" aria-expanded="false">Browse by subject &#9662;</button><div class="subject-list"></div>`;
    wrap.appendChild(panel);
    const listEl = panel.querySelector(".subject-list");
    const toggle = panel.querySelector(".subject-toggle");
    toggle.addEventListener("click", () => {
      const open = panel.classList.toggle("subject-open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
    const buttons = [];
    function addBtn(id, label, subject) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "subject-btn";
      b.dataset.subjectId = id;
      b.setAttribute("aria-pressed", id === "" ? "true" : "false");
      b.innerHTML = `<span>${escapeHtml(label)}</span><span class="subject-count"></span>`;
      b.addEventListener("click", () => {
        activeSubject = subject;
        buttons.forEach(x => x.setAttribute("aria-pressed", x === b ? "true" : "false"));
        panel.classList.remove("subject-open");
        toggle.setAttribute("aria-expanded", "false");
        applyCatalogueView();
        document.querySelector(".catalogue-section").scrollIntoView({ behavior: "smooth" });
      });
      listEl.appendChild(b);
      buttons.push(b);
      return b;
    }
    addBtn("", "All books", null);
    SUBJECTS.forEach(entry => {
      if (entry.group) {
        const g = document.createElement("div");
        g.className = "subject-group";
        g.textContent = entry.group;
        listEl.appendChild(g);
        return;
      }
      addBtn(entry.id, entry.label, entry);
    });
    // Fill in the counts after the first paint so the page still opens fast.
    setTimeout(() => {
      buttons.forEach(b => {
        const id = b.dataset.subjectId;
        const subject = id === "" ? null : SUBJECTS.find(s => s.id === id);
        const n = subject ? allData.filter(item => subjectMatches(item, subject)).length : allData.length;
        b.querySelector(".subject-count").textContent = `(${n.toLocaleString()})`;
      });
    }, 0);
  }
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
function updateSearchCount(count, isFiltered, query = "", label = "") {
  const el = document.getElementById("search-count");
  if (!el) return;
  if (!isFiltered) {
    el.textContent = "";
    return;
  }
  const what = label || `"${query}"`;
  if (count === 0) {
    el.textContent = `No results for ${what}`;
  } else {
    el.textContent = `${count.toLocaleString()} result${count !== 1 ? "s" : ""} for ${what}`;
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
    ${coverThumbImg(item)}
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
      <div class="price panel-price">${price}</div>
      <div class="expanded-photos">${coverImg(item)}<div class="expanded-contents">${contentsImg(item)}</div></div>
      <p>${escapeHtml(body)}</p>
      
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
        ${coverThumbImg(p)}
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
          <div class="price panel-price">${price}</div>
          <div class="expanded-photos">${coverImg(p)}<div class="expanded-contents">${contentsImg(p)}</div></div>
          <p>${escapeHtml(body)}</p>
          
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