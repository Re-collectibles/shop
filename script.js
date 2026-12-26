/* =============================================
   RE-COLLECTIBLES BOOKSHOP — script.js
   ============================================= */

let allData = [];
let PHOTOS = {};
/* The catalogue re-render lives inside the Papa.parse callback below, so
   it is not in scope at the top level — this holds it so the
   changed-books toggle (a top-level function) can re-render the
   catalogue after filtering it. */
let applyCatalogueViewFn = null;
/* Changed-books view flag — top level on purpose: the banner button,
   the edit-list button and setPreviewMode (all top level) read and
   write it, and the catalogue filter inside the callback reads it too.
   It must NOT live inside the callback, or those top-level reads throw. */
let showChangedOnly = false;
/* Reserved-books view flag — public, like the changed-books view but
   for everyone: shows only the books currently held (today <= until). */
let showReservedOnly = false;
fetch("data/photos.json").then(r => r.ok ? r.json() : {}).then(j => { PHOTOS = j || {}; }).catch(() => {});
/* Reserved books (Dec 2026): data/reserved.json lists books held for a
   buyer for 1 week after their enquiry email. Each entry is
   { "pr": "PR...", "reserved": "YYYY-MM-DD", "until": "YYYY-MM-DD" }.
   The badge shows while today is on or before `until`, so a hold
   releases itself. No buyer names are stored here or shown on the site. */
let RESERVED = {};
const reservedReady = fetch("data/reserved.json").then(r => r.ok ? r.json() : {}).then(j => { RESERVED = normaliseReserved(j); }).catch(() => {});
/* If the catalogue already rendered before this tiny file arrived,
   re-render so reserved badges show without a reload. */
reservedReady.then(() => {
  if (allData.length) {
    renderFeatured();
    if (applyCatalogueViewFn) applyCatalogueViewFn();
  }
  updateReservedBtn();
});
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
/* photos.json entries carry cover + contents, and may also carry an
   `extra` array (extra photos to show beyond cover and contents, in
   display order). An extra photo is added by Muse on demand: Malcolm
   says which photo to add for a book (he has it open in My Products),
   Muse reads that book's My Products page and appends that photo's URL
   to the book's `extra` array. Books without an `extra` array behave
   exactly as before. The shop never invents a photo URL and cannot read
   My Products itself. */
function photoFor(item){ const ph = PHOTOS[item.product_id_for_member] || PHOTOS[item.sku] || null; if (!ph) return null; const entry = previewEntryFor(item); if (!entry) return ph; if (entry.cover !== undefined) return { cover: entry.cover || null, contents: entry.contents !== undefined ? entry.contents : ph.contents, extra: Array.isArray(entry.extra) ? entry.extra : (ph.extra || []) }; if (entry.swapPhotos && ph.cover && ph.contents) return { cover: ph.contents, contents: ph.cover, extra: ph.extra || [] }; return ph; }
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
  { id: "north-island", label: "North Island", words: ["northland","whangarei","bay of islands","kerikeri","kaikohe","kaitaia","russell","hokianga","cape reinga","auckland","waikato","hamilton","cambridge","te awamutu","matamata","huntly","morrinsville","raglan","coromandel","thames","whitianga","whangamata","bay of plenty","tauranga","rotorua","whakatane","opotiki","taupo","turangi","king country","te kuiti","taumarunui","taranaki","new plymouth","hawera","stratford","eltham","inglewood","waitara","whanganui","wanganui","manawatu","palmerston north","feilding","levin","foxton","dannevirke","taihape","hawke","napier","hastings","wairoa","waipukurau","havelock north","wairarapa","masterton","carterton","greytown","featherston","martinborough","wellington","porirua","hutt","kapiti","paraparumu","otaki","gisborne"], bodyWords: ["north island","northland","auckland","waikato","coromandel","bay of plenty","taupo","king country","taranaki","whanganui","wanganui","manawatu","hawke","wairarapa","wellington"], exclude: ["virgil","kingston flyer","giffords of oamaru","central otago history in bite sized chunks"] },
  { id: "south-island", label: "South Island", words: ["nelson","motueka","takaka","tasman","marlborough","blenheim","picton","kaikoura","canterbury","christchurch","timaru","ashburton","rangiora","akaroa","west coast","greymouth","westport","hokitika","reefton","otago","dunedin","queenstown","wanaka","alexandra","cromwell","oamaru","balclutha","southland","invercargill","gore","te anau","fiordland","milford","molesworth","queensland harry","dwindle river"], bodyWords: ["south island","nelson","marlborough","canterbury","otago","southland"], exclude: ["printed christchurch","tasman relations"] },
  { group: "North Island regions" },
  { id: "northland", label: "Northland", words: ["northland","whangarei","bay of islands","kerikeri","kaikohe","kaitaia","russell","hokianga","cape reinga","kaipara","kaippara","kauri country","mangonui","dargaville"], bodyWords: ["northland"], exclude: ["virgil","glengaray"] },
  { id: "auckland", label: "Auckland", words: ["auckland","mount eden","papatoetoe","manukau district","awhitu","onehunga","hauraki gulf"], bodyWords: [] },
  { id: "waikato", label: "Waikato", words: ["waikato","hamilton","cambridge","te awamutu","matamata","huntly","morrinsville","raglan"], bodyWords: ["waikato"], exclude: ["hamilton jet","lewis hamilton"] },
  { id: "coromandel", label: "Coromandel", words: ["coromandel","thames","whitianga","whangamata"], bodyWords: ["coromandel"], excludeBody: ["coromandel press"], exclude: ["kingston flyer"] },
  { id: "bay-of-plenty", label: "Bay of Plenty", words: ["bay of plenty","tauranga","rotorua","whakatane","opotiki","te puke","tarawera"], bodyWords: ["bay of plenty"] },
  { id: "taupo", label: "Taupo", words: ["taupo","turangi"], bodyWords: ["taupo"] },
  { id: "king-country", label: "King Country", words: ["king country","te kuiti","taumarunui"], bodyWords: ["king country"] },
  { id: "taranaki", label: "Taranaki", words: ["taranaki","new plymouth","hawera","stratford","eltham","inglewood","waitara","nukumaru"], bodyWords: ["taranaki"] },
  { id: "whanganui", label: "Whanganui", words: ["whanganui","wanganui","nukumaru"], bodyWords: ["whanganui","wanganui"], excludeBody: ["whanganui-a-hei"] },
  { id: "manawatu", label: "Manawatu", words: ["manawatu","palmerston north","feilding","levin","foxton","dannevirke","taihape","rangitikei","ngaio station","tiraumea","colyton","mangatainoka","makuri","aokautere","waiouru","waikanae","pahiatua","tararua"], bodyWords: ["manawatu"], exclude: ["two years interlude","the stratford inheritance","dart valley"] },
  { id: "hawkes-bay", label: "Hawke's Bay", words: ["hawke","napier","hastings","wairoa","waipukurau","havelock north"], bodyWords: ["hawke"], exclude: ["te wairoa"] },
  { id: "wairarapa", label: "Wairarapa", words: ["wairarapa","masterton","carterton","greytown","featherston","martinborough"], bodyWords: ["wairarapa"] },
  { id: "wellington", label: "Wellington", words: ["wellington","porirua","hutt","kapiti","paraparumu","otaki","tawa"], bodyWords: [], exclude: ["tawawera"] },
  { group: "South Island regions" },
  { id: "nelson", label: "Nelson", words: ["nelson","motueka","takaka","tasman","golden bay","moutere","wakapuaka"], bodyWords: ["nelson"], exclude: ["tasman relations","glens of tekoa"], excludeBody: ["max nelson"] },
  { id: "marlborough", label: "Marlborough", words: ["marlborough","blenheim","picton","kaikoura","molesworth","queen charlotte","french pass"], bodyWords: ["marlborough"], exclude: ["early watercolours"] },
  { id: "canterbury", label: "Canterbury", words: ["canterbury","christchurch","timaru","ashburton","rangiora","akaroa","molesworth","mackenzie","malvern","algidus","lilybank","queensland harry","mount cook"], bodyWords: ["canterbury","tekapo"], exclude: ["printed christchurch","tools of flyfishing","rev john mason","jamestown abandoned township","different worlds","history of the public works department"] },
  { id: "west-coast", label: "West Coast", words: ["west coast","greymouth","westport","hokitika","reefton","arawhata","haast","marsden shantytown"], bodyWords: [], exclude: ["travels of hochstetter and haast"] },
  { id: "otago", label: "Otago", words: ["otago","dunedin","queenstown","wanaka","alexandra","cromwell","oamaru","balclutha","clutha","wakatipu","chaslands","dwindle river","st clair","catlins"], bodyWords: ["otago","kurow"] },
  { id: "southland", label: "Southland", words: ["southland","invercargill","gore","te anau","fiordland","milford","catlins"], bodyWords: ["southland"] },
  { group: "Topics" },
  { id: "fiction-childrens", label: "Fiction & Children's", words: ["novel","comic","poem","poetry","children","childrens","nursery","blyton","golden book","bedtime","winnie","peter pan"], bodyWords: ["fiction","fantasy"], exclude: ["poetry in motion","crippled children","baird family","family & community life","silhouettes of the past","boards, blades and barebellies","correspondence school","life of james k baxter","faces in the firelight","arawata bill","war letter writing","whanganui river annual","whare korero"], excludeBody: ["non-fiction","gift of the sea","tomfoolery and fantasy","reads like fiction","fact from fiction","realistic new zealand fiction","style of fiction"] },
  { id: "maori", label: "Māori", words: ["maori","iwi","hapu","waka","marae","waitangi","treaty","tangata whenua","kaumatua","haka","hongi","moko"], bodyWords: ["maori","iwi","hapu","waka","marae","waitangi","treaty","tangata whenua","kaumatua","haka","hongi","moko"], exclude: ["waitangi station","wakatipu","150 years of net","200 years of early","a corner of catlins","a history + maori","a history and development","a history of gardening","a history of henderson","a history of putaruru","a history of tauranga","a history of womens","a history the haast","a journey through new","a journey through otago","a lamp shines in","a medical history of early","a most noble anchorage","a record of settlement","a short history of the nelson","a visitors guide to","adventurous times in old","aorangi the story of","as for the godwits","awhitu peninsula heads harbour","banks peninsula akaroa lyttelton","banks peninsula maori european","between two mountains a","biographies - women of","black boots and buttonhooks","breakwater against the tide","british regiments in napier","brunswick school centennial commemorative","bygone days and ways","captain cook in new","captain hannibal marks 1819-1879","centennial history of tauranga","christ church kororareka a","chronological account of the volcanic","clifton a centennial history","colac bay local history","curtain raiser to a","dargaville district history early","delving deeper half a","destiny well sown biography","difference inclusion and exclusion","discover fiordland illustrated guide","dunedin coastal history our","early auckland city and","early bay of plenty","early days in the","early east coast waiaua","early european and maori contact pahi reigon - kaippara harbour family","early european and maori contact pahi reigon - kaippara harbour salt","early exploration of new","early fiordland by john","early foveaux strait regional","early life in new","early new zealand history 1830s","early new zealand military","early nursing new zealand","ellesmere county history selwyn","explore south island history","family of forest and","fiordland by jack mcclenaghan","footprints too further glimpses","from tauranga to the","from the beginning chronicles","frontier town a history","gisborne east coast history","glamour ships of the","gold in a tin dish history","guthrie smith of tutira","hakoro ki te iwi","hawera district 1882 -","hawkes bay early settlement","henderson heart of the","hey boy! - jane","historic hokianga jean irvine","historic northland by a","historic trails of the","historical record of ruakaka","historical record vol 14 no 1","historical record vol 20","history and geography of","history in a graveyard","history legends of the","history of hastings city","history of hawera and","history of kiwis in","history of stratford and whangamomana","history of the martinborough","hunting adventures new zealand","inside new zealand craft","john boultbee sealing fiordland","john hobbs 1800 1883","john logan campbell 2","journey in the northern","karamea the first hundred","kariaotahi taurangaruru pukeoware glenbrook","kerikeri mission station st","kimble bent malcontent graphic","lady travellers - the","lakes district of wanganui a","lakes district wanganui kaitoke","landings novel set around","life in the bay","lives of pioneering women","local history patea borough","manawatu river gorge maori","marlborough sounds reserves handbook","marlborough sounds scenic historic","matthews of kaitaia the","memories of tirau a","methodist beginnings in the","methodist women of aotearoa","minerals and gems of","molesworth stories from largest","moonshine country the story","moroa to alfredton history","mount edens first hundred","mount tarawera 1886 eruption","mungo parks trunk a","n z endangered species","new zealand chatham islands","new zealand legacy including","new zealand lighthouse keeper","new zealand native medicinal","new zealand nurses tell","new zealands maritime history","nine new zealanders -","north island women of","northland regional magazine issue","old manukau district historical","old masterton in colour","one flag one queen","otago regional pioneer homesteads","otago whaling settlement history","otaki historical journal vol 23","our first hundred years","our st clair a residents history 128 pages many photos signed","our village our story","oxford the first hundred","pacific war odyssey from","pahiatua st brigids parish","parkes family centenary compilation","passenger lists to nelson","petone a history lower","pilgrimage aotearoa your guide","pioneer family early settlement","pirinoa people and pasture","pompallier the house and","port in the north a","port nicholson wellington history","postcards from the 20th","presbyterians in aotearoa 1840","quail island canterbury quarantine","queen charlotte sound the","raglan county hills and","real gold treasures of","richard davis life and","rooster mcgurk unsung colonial","secrets worth sharing private","seeker of souls and","seven lives on salt river kaipara","some historical records of","south otago history balclutha","springtime in taranaki 1913","st john the baptist waitara","stewart island rakiura tracks","stories of the life","story of new zealand’s french pass and d’urville island -","story of new zealand’s french pass and d’urville island book","takapau the sovereign years","tales and traditions of","tall spars steamers &","tararua history of a","taumarunui king country ongarue","tawa enterprise and endeavour","te awamutu historical society","te mata-au a te","te wiremu henry williams","teenagers the rise of","thames and the coromandel","the amuri a county","the awatere a district","the bay of islands northland","the butler house mangonui","the celebration history of","the centennial history of picton","the cruise of the ruamano","the first 100 years of court","the first hundred years","the four corners of","the high alps of","the history of hawkes","the history of old","the history of otago","the illustrated history of new","the legacy of turi:","the long white cloud","the misty isle history","the north northland history","the omamari story post","the onehunga heritage revised","the piraki log diary","the road to war","the stories of new","the story of napier","the story of rural","the story of te","the story of the church of england in the diocese of nelson 1858","the stratford inheritance a","the wesleyan missionaries to","to fight for the","township of rawene hokianga","travels of hochstetter and","true story of the breaker","tutira a history -","valley of little towns","volume 12 # 2","waikanae nz hardcover signed","waikanae past and present a history","waikanae past and present a local","waikato history our home","waimamaku a very special","wairoa county council the","wanganui historical record mag","westland goldfields diary william","westlands golden century 1860","whanganui historical record journal vol 18","whanganui historical record journal vol 19","whanganui historical society journal vol 13","whanganui river annual 2011","whanganui river annual 2013","whanganui river stories by","whangarei heads 125 years","whataupoko and its people","whats in a name","where it all began the","wild fare for wilderness","william and sophia rayner","wonders of new zealand","working in the bush"], excludeBody: ["maori cemetery"] },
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
  st.textContent = ".featured-top{display:block;}.featured-top .featured-main{width:100%;min-width:0;}.subject-panel{background:var(--cream,#f8f3e8);color:var(--ink,#1a1208);padding:8px 40px 10px;}.subject-panel h3{display:inline;font-size:15px;margin:0 14px 0 0;color:var(--ink,#1a1208);}.subject-panel .subject-toggle{display:none;}.subject-panel .subject-list{display:inline;}.subject-group{display:inline;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#8a6d1f;margin:0 6px 0 14px;}.subject-btn{display:inline-flex;align-items:center;gap:5px;background:#fff;border:1px solid rgba(26,18,8,.28);border-radius:999px;padding:3px 10px;margin:2px 3px;cursor:pointer;font-size:13.5px;color:var(--ink,#1a1208);white-space:nowrap;}@media (hover:hover){.subject-btn:hover{background:rgba(181,137,46,.14);color:var(--ink,#1a1208);}}.subject-btn[aria-pressed=\"true\"]{font-weight:700;background:#b5892e;border-color:#b5892e;color:#1a1208;}.subject-count{color:#8a6d1f;font-size:12px;white-space:nowrap;}.subject-btn[aria-pressed=\"true\"] .subject-count{color:#1a1208;}@media (max-width:900px){.subject-panel{padding:10px 14px;background:#9fc3d6;border:1px solid var(--gold,#b5892e);border-radius:10px;margin:8px 14px 10px;}.subject-panel h3{display:none;}.subject-panel .subject-toggle{display:block;width:100%;text-align:left;background:none;border:none;font-size:16px;font-weight:700;cursor:pointer;padding:4px 0;margin-top:8px;color:var(--ink,#1a1208);}.subject-panel .subject-list{display:block;margin-top:8px;}.subject-panel .subject-list .subject-btn,.subject-panel .subject-list .subject-group{display:none;}.subject-panel .subject-list .subject-btn[data-subject-id=\"north-island\"],.subject-panel .subject-list .subject-btn[data-subject-id=\"south-island\"],.subject-panel .subject-list .subject-btn[data-subject-id=\"northland\"],.subject-panel .subject-list .subject-btn[data-subject-id=\"auckland\"],.subject-panel .subject-list .subject-btn[data-subject-id=\"waikato\"],.subject-panel .subject-list .subject-btn[data-subject-id=\"coromandel\"],.subject-panel .subject-list .subject-btn[data-subject-id=\"bay-of-plenty\"],.subject-panel .subject-list .subject-btn[data-subject-id=\"maori\"],.subject-panel .subject-list .subject-btn[data-subject-id=\"war\"],.subject-panel .subject-list .subject-btn[data-subject-id=\"gold-mining\"]{display:inline-flex;}.subject-panel.subject-open{background:#9fc3d6;}.subject-panel.subject-open .subject-list .subject-btn{display:inline-flex;}.subject-panel.subject-open .subject-list .subject-btn[data-subject-id=\"\"]{display:none;}.subject-panel.subject-open .subject-group{display:block;margin:10px 0 2px;}.subject-panel .subject-toggle .toggle-less{display:none;}.subject-panel.subject-open .subject-toggle .toggle-more{display:none;}.subject-panel.subject-open .subject-toggle .toggle-less{display:inline;}}";
  document.head.appendChild(st);
})();
function contentsImg(item){ const ph = photoFor(item); if(!ph || !ph.contents) return ""; return `<img class="shop-contents" src="${ph.contents}" alt="Contents page" loading="lazy" style="width:100%;border-radius:6px;">`; }
/* Extra photos (Dec 2026): the `extra` URLs from photos.json, shown after
   the contents page on an opened book, same size cap as the contents. */
function extraImgs(item){ const ph = photoFor(item); if(!ph || !Array.isArray(ph.extra) || !ph.extra.length) return ""; return ph.extra.filter(Boolean).map((u) => `<img class="shop-extra" src="${escapeHtml(u)}" alt="Extra photo" loading="lazy" style="width:100%;border-radius:6px;">`).join(""); }
function photoCount(item){ const ph = photoFor(item); if(!ph) return 0; let n = 0; if(ph.cover) n++; if(ph.contents) n++; if(Array.isArray(ph.extra)) n += ph.extra.filter(Boolean).length; return n; }
/* The photos block for an opened book: cover + contents + extras, plus a
   plain instruction to tap a photo to see it bigger. The `photos-N`
   class (N = how many photos, 5 = 5 or more) lets the layout share one
   fixed footprint: the more photos there are, the narrower each one is,
   instead of the area stacking ever taller. */
function expandedPhotosHtml(item){
  const n = photoCount(item);
  const hint = n >= 1 ? `<div class="photo-enlarge-hint">Tap a photo to see it bigger</div>` : "";
  const contents = contentsImg(item);
  /* No empty wrapper when there is no contents photo: an empty
     .expanded-contents div would take a grid cell and push the last
     photo onto a second row (seen on PR1730109157, Dec 2026). */
  const contentsBlock = contents ? `<div class="expanded-contents">${contents}</div>` : "";
  return `<div class="expanded-photos photos-${Math.min(Math.max(n, 1), 5)}">${coverImg(item)}${contentsBlock}${extraImgs(item)}</div>${hint}`;
}
/* ---- Click to enlarge a photo (Dec 2026) ----
   Tapping any photo on an opened book shows it bigger in an overlay.
   Click the overlay, the X, or press Escape to close. The overlay is a
   separate element on the body, so it never touches the Save/Close
   buttons or the edit form. */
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

/* Display body (Dec 2026): collapse blank lines so a description reads as
   tight consecutive lines instead of widely spaced facts. Only used when
   rendering the description for display; the stored body (edit form and
   subject matching) is untouched. */
function displayBody(body) {
  return (body || "").replace(/\r\n/g, "\n").replace(/\n[ \t]*\n+/g, "\n").trim();
}

function formatPrice(num) {
  if (num === null || num === undefined || isNaN(num)) return "N/A";
  return `$${Number(num).toFixed(2)}`;
}

/* Discount code (Dec 2026): buyers type THANKS10 in the header code box
   and every price on the shop shows 10% off in that browser. The discount
   is a display price only — the sale itself is still by email enquiry, so
   Malcolm honours the discounted price when he replies. The code is
   case-insensitive; entering it again turns the discount off. */
const DISCOUNT_CODE = "THANKS10";
const DISCOUNT_RATE = 0.10;
const DISCOUNT_KEY = "re-collectibles-discount";
/* The THANKS10 Christmas discount runs for three weeks from 18 Dec 2026
   and stops working after 8 Jan 2027 (Malcolm, 2026-12-18: "valid for the
   next three weeks"). After that date the code is refused and any browser
   that had it on goes back to full prices. */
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
function setDiscountActive(on) {
  try {
    if (on) localStorage.setItem(DISCOUNT_KEY, "1");
    else localStorage.removeItem(DISCOUNT_KEY);
  } catch (e) {}
  document.body.classList.toggle("discount-on", !!on);
  updateDiscountUI();
}
function updateDiscountUI() {
  const codeInput = document.getElementById("owner-code-input");
  if (codeInput && isDiscountActive()) codeInput.placeholder = "10% off applied";
}
/* Price HTML: the full price, plus a discounted price (struck-through
   original + discounted price in green + a "Discounted" tag). Both are
   rendered; CSS shows one or the other depending on body.discount-on, so
   entering the code flips every price on the page at once with no
   re-render — cards, opened books and featured alike. */
function priceHtml(item) {
  const full = Number(item.start_price) || 0;
  const fullStr = formatPrice(full);
  const disc = discountedPrice(full);
  if (disc === null) return fullStr;
  return `<span class="price-full">${fullStr}</span><span class="price-disc"><s>${fullStr}</s> ${formatPrice(disc)} <em>Discounted</em></span>`;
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

      /* Test mode (Dec 2026): when Malcolm is testing his queued edits,
         the catalogue itself is built from the edited copies, so a new
         title is searchable and the edited price sets the book's place
         in the price order — exactly as it will look once applied. The
         original rows are untouched: preview only ever replaces the
         in-memory copy used for this page load. */
      if (isPreviewMode()) allData = allData.map(displayItem);

      computeAndShowTotalStock(allData);
      updateSearchCount(allData.length, false);

      top300 = [...allData].sort((a, b) => b.start_price - a.start_price).slice(0, 300);
      featured = pickRandomUniqueFrom(top300, 6);

      renderFeatured();

      const orderedAllDisplay = orderCatalogue(allData);
      renderAllProducts(orderedAllDisplay);
      updateReservedBtn();

      /* Changed-books view survives a reload (it is kept in localStorage):
         if test mode is on and the flag is set, put the shop straight
         onto the changed books. */
      if (isPreviewMode() && isChangedOnly()) {
        showChangedOnly = true;
        const featList = document.getElementById("featured-list");
        if (featList) featList.style.display = "none";
        const featHead = document.getElementById("featured-header");
        if (featHead) featHead.style.display = "none";
        const searchWrap = document.querySelector(".search-wrapper");
        if (searchWrap) searchWrap.style.display = "none";
        const changedBtn = document.getElementById("preview-changed-btn");
        if (changedBtn) changedBtn.textContent = "Back to full catalogue";
        applyCatalogueView();
      }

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
        /* Don't regenerate the featured row while a featured book is open —
           re-rendering wipes the open panel and the book disappears. */
        if (document.querySelector(".featured-section .catalogue-expanded-panel")) return;
        featured = pickRandomUniqueFrom(top300, 6);
        renderFeatured(true);
      }, 30000);

      const searchInput = document.getElementById("search");
const featuredSection = document.querySelector(".featured-section");
function updateFeaturedSearching() {
  if (featuredSection) {
    featuredSection.classList.toggle("searching", searchInput.value.trim().length > 0);
  }
}

/* Hide the featured listings while the visitor is searching or browsing
   subjects (26 Dec 2026, Malcolm): as soon as someone searches or opens
   "Expand for more", the Featured Listings heading and row go away so the
   results sit at the top. Once a search has started they stay gone for
   the rest of the visit ("do not bring them back"); opening Expand or
   picking a subject hides them only while that lasts. */
let featuredHiddenBySearch = false;
/* "Full Catalogue" heading hides while the catalogue is filtered
   (26 Dec 2026, Malcolm): once someone searches or picks a subject,
   the list is no longer the full catalogue, so the heading goes away
   and the results count under the search box labels the list instead.
   It comes back when the search is cleared and no subject is picked. */
function syncCatalogueHeading() {
  const block = document.getElementById("catalogue-block");
  if (!block) return;
  const searching = searchInput.value.trim().length > 0;
  const subjectPicked = !!document.querySelector('.subject-btn[aria-pressed="true"]:not([data-subject-id=""])');
  block.classList.toggle("hide-catalogue-heading", searching || subjectPicked);
}
function syncFeaturedVisibility() {
  const section = document.querySelector(".featured-section");
  if (!section) return;
  const searching = searchInput.value.trim().length > 0;
  if (searching) featuredHiddenBySearch = true;
  const subjectPicked = !!document.querySelector('.subject-btn[aria-pressed="true"]:not([data-subject-id=""])');
  const panelOpen = !!document.querySelector(".subject-panel.subject-open");
  section.classList.toggle("hide-featured", featuredHiddenBySearch || subjectPicked || panelOpen);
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
    syncFeaturedVisibility();
    syncCatalogueHeading();
    let list = allData;
    /* Changed-books view: only the books with a queued edit. */
    if (showChangedOnly) {
      const prs = changedPrs();
      list = list.filter((item) => prs.has(favouriteId(item)));
    }
    /* Reserved-books view: only the books currently held for a buyer. */
    if (showReservedOnly) {
      list = list.filter((item) => reservedDates(item));
    }
    if (activeSubject) list = list.filter(item => subjectMatches(item, activeSubject));
    if (!query) {
      searchTracker?.cancel();
      if (!activeSubject) {
        renderAllProducts(orderCatalogue(list));
        if (showReservedOnly) updateSearchCount(list.length, true, "", "reserved books");
        else updateSearchCount(list.length, false);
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
    // No results inside a picked subject: offer to search the full catalogue.
    if (filtered.length === 0 && activeSubject) {
      const el = document.getElementById("search-count");
      if (el) {
        const link = document.createElement("button");
        link.type = "button";
        link.textContent = "Search full catalogue instead";
        link.style.cssText = "background:none;border:none;padding:0;margin:0;cursor:pointer;color:#a33;text-decoration:underline;font:inherit;";
        link.addEventListener("click", () => {
          activeSubject = null;
          document.querySelectorAll(".subject-btn").forEach(b => {
            b.setAttribute("aria-pressed", b.dataset.subjectId === "" ? "true" : "false");
          });
          const subjectPanel = document.getElementById("subject-panel");
          if (subjectPanel) subjectPanel.classList.remove("subject-open");
          const subjectToggle = document.querySelector(".subject-toggle");
          if (subjectToggle) subjectToggle.setAttribute("aria-expanded", "false");
          applyCatalogueView();
        });
        el.appendChild(document.createTextNode(" — "));
        el.appendChild(link);
      }
    }
    searchTracker?.schedule(query, filtered.length);
  }
  /* Expose the re-render so the top-level changed-books toggle can call
     it (it is not in scope up there). */
  applyCatalogueViewFn = applyCatalogueView;
  function runSearch() { applyCatalogueView(); }
searchInput.addEventListener("input", () => {
  // Typing a search resets to the full catalogue: drop any picked subject
  // so the search covers every book, not just that subject.
  if (searchInput.value.trim().length > 0 && activeSubject) {
    activeSubject = null;
    document.querySelectorAll(".subject-btn").forEach(b => {
      b.setAttribute("aria-pressed", b.dataset.subjectId === "" ? "true" : "false");
    });
    const subjectPanel = document.getElementById("subject-panel");
    if (subjectPanel) subjectPanel.classList.remove("subject-open");
    const subjectToggle = document.querySelector(".subject-toggle");
    if (subjectToggle) subjectToggle.setAttribute("aria-expanded", "false");
  }
  syncFeaturedVisibility();
  syncCatalogueHeading();
  clearTimeout(searchDebounceTimer);
  searchDebounceTimer = setTimeout(runSearch, 300);
      });

      searchInput.addEventListener("keydown", e => {
        if (e.key === "Enter" && !e.isComposing) {
          searchTracker?.flush();
          // Finished typing: drop focus so the phone keyboard goes away
          // and the books show (26 Dec 2026).
          searchInput.blur();
        }
      });
      /* Phones (27 Dec 2026, Malcolm): typing hides the results behind
         the keyboard. Lift the box to the top of the visible area on
         focus, so the count and first books sit above the keyboard. */
      searchInput.addEventListener("focus", () => {
        if (!window.matchMedia("(pointer: coarse)").matches) return;
        setTimeout(() => {
          const vv = window.visualViewport;
          const visibleTop = vv ? vv.offsetTop : 0;
          const topInView = searchInput.getBoundingClientRect().top - visibleTop;
          if (topInView > 40) {
            window.scrollTo({ top: window.scrollY + topInView - 8, behavior: "smooth" });
          }
        }, 350);
      });
      // Tapping the results bubble does the same — it sits right under
      // the search box, so it is the obvious "done" target.
      document.getElementById("search-count")?.addEventListener("click", () => searchInput.blur());

      document.getElementById("clear-search").addEventListener("click", () => {
        searchTracker?.cancel();
        clearTimeout(searchDebounceTimer);
  searchInput.value = "";
        // Clearing the search also clears a picked subject (26 Dec 2026):
        // with "All books" hidden in the expanded panel, this is the
        // way back to the full catalogue on phones.
        if (activeSubject) {
          activeSubject = null;
          document.querySelectorAll(".subject-btn").forEach(b => {
            b.setAttribute("aria-pressed", b.dataset.subjectId === "" ? "true" : "false");
          });
        }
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
  /* Changed-books view (Dec 2026): while testing edits, show only the
     books that have a queued edit, as a separate page — so Malcolm can
     review all his changes in one place instead of hunting through the
     full catalogue. The flag itself lives at the top of the file. */
  function changedPrs() {
    return new Set(loadEditQueue().map((e) => e.pr));
  }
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
    // Browse by subject lives up in the black header area, as a full-width
    // strip directly under the header, so the featured row below can run
    // 6 books wide at the same size (Dec 2026). It used to sit in a right
    // column beside the featured books, which left room for only 5.
    const slot = document.getElementById("subject-panel-slot");
    if (!slot || document.getElementById("subject-panel")) return;
    const panel = document.createElement("aside");
    panel.className = "subject-panel";
    panel.id = "subject-panel";
    panel.innerHTML = `<h3>Browse by subject</h3><div class="subject-list"></div><button type="button" class="subject-toggle" aria-expanded="false"><span class="toggle-more">Expand for more &#9662;</span><span class="toggle-less">Show less &#9652;</span></button>`;
    slot.appendChild(panel);
    const listEl = panel.querySelector(".subject-list");
    const toggle = panel.querySelector(".subject-toggle");
    toggle.addEventListener("click", () => {
      const open = panel.classList.toggle("subject-open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
      syncFeaturedVisibility();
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
        document.getElementById("catalogue-block").scrollIntoView({ behavior: "smooth" });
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
  const truncated = truncateText(displayBody(item.body || ""), 220);
  const body = item.body || "No description available.";
  const price = priceHtml(item);
  let stock = "N/A";
  if (item.stock_amount !== undefined && item.stock_amount !== null) {
    const stockNum = parseFloat(item.stock_amount);
    if (!isNaN(stockNum)) stock = Math.round(stockNum).toString();
  }

  div.innerHTML = `
    <h2>${escapeHtml(title)}</h2>
    ${reservedBadge(item)}
    ${coverThumbImg(item)}
    <div class="truncated">${escapeHtml(truncated)}</div>
    <div class="show-more" role="button" tabindex="0">Read more</div>
    <div class="${priceClassFor(item, "price")}">${price}</div>
  `;

  attachCardFavButton(div, item);
  /* Open the book right under its card, the same way a catalogue book
     opens — not in a list at the bottom of the page, which only looked
     like the page scrolling down. */
  const togglePanel = () => {
    const existingPanel = div.nextElementSibling;
    if (existingPanel && existingPanel.classList.contains("catalogue-expanded-panel")) {
      existingPanel.remove();
      return;
    }
    document.querySelectorAll(".catalogue-expanded-panel").forEach((el) => el.remove());
    const panel = document.createElement("div");
    panel.className = "catalogue-expanded-panel";
    panel.innerHTML = `
      <h2>${escapeHtml(title)}</h2>
      ${reservedBadge(item)}
      <div class="${priceClassFor(item, "price panel-price")}">${price}</div>
      ${expandedPhotosHtml(item)}
      <p>${escapeHtml(displayBody(body))}</p>
      <div class="stock-right">Stock: ${escapeHtml(stock)}</div>
      <div class="owner-edit-slot"></div>
    `;
    attachPanelButtons(panel, item);
    attachOwnerEdit(panel, item);
    div.after(panel);
    panel.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const showMore = div.querySelector(".show-more");
  showMore.addEventListener("click", (e) => {
    e.stopPropagation();
    togglePanel();
  });
  showMore.addEventListener("keydown", (e) => {
    if ((e.key === "Enter" || e.key === " ") && !e.target.closest(".fav-btn")) {
      e.preventDefault();
      e.stopPropagation();
      togglePanel();
    }
  });

  // Tap anywhere on the card to open the item
  div.style.cursor = "pointer";
  div.setAttribute("role", "button");
  div.setAttribute("tabindex", "0");
  div.addEventListener("click", (e) => {
    if (e.target.closest(".show-more") || e.target.closest(".fav-btn")) return;
    togglePanel();
  });
  div.addEventListener("keydown", (e) => {
    if ((e.key === "Enter" || e.key === " ") && !e.target.closest(".fav-btn")) {
      e.preventDefault();
      togglePanel();
    }
  });

  return div;
}

function appendExpandedItem(item) {
  const id = toUniqueId(item);
  if (expandedItems.some(x => toUniqueId(x) === id)) {
    const existingEl = document.querySelector(`#expanded-list .expanded-card[data-id="${encodeURIComponent(id)}"]`);
    if (existingEl) existingEl.scrollIntoView({ behavior: "smooth", block: "start" });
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
    const price = priceHtml(item);

    let stock = "N/A";
    if (item.stock_amount !== undefined && item.stock_amount !== null) {
      const stockNum = parseFloat(item.stock_amount);
      if (!isNaN(stockNum)) stock = Math.round(stockNum).toString();
    }

    div.innerHTML = `
      <h2>${escapeHtml(title)}</h2>
      ${reservedBadge(item)}
      <div class="${priceClassFor(item, "price panel-price")}">${price}</div>
      ${expandedPhotosHtml(item)}
      <p>${escapeHtml(displayBody(body))}</p>
      
      <div class="stock-right">Stock: ${escapeHtml(stock)}</div>
      <div class="owner-edit-slot"></div>
    `;

    attachPanelButtons(div, item);
    attachOwnerEdit(div, item);
      container.appendChild(div);
  });

  const last = container.lastElementChild;
  if (last) last.scrollIntoView({ behavior: "smooth", block: "start" });
}

function renderAllProducts(products) {
  const container = document.getElementById("product-list");
  container.innerHTML = "";

  if (!products || products.length === 0) {
    container.innerHTML = `<p class="no-results">No items found. Try a different search term.</p>`;
    return;
  }

  // Phones get 50 cards at a time, desktop 100.
  const CHUNK = window.matchMedia("(max-width: 600px)").matches ? 50 : 100;
  let offset = 0;

  // Only the first chunk of cards goes on the page; more load as you scroll (or tap Show more),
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
    // No "Show more" footer while searching (26 Dec 2026, Malcolm):
    // the results just keep loading as you scroll. The button returns
    // when the search is cleared and the full catalogue is back.
    // NOTE: read the box from the DOM here — searchInput is declared
    // inside the catalogue-load callback and does not exist in this
    // top-level function's scope (reading it threw and broke the page).
    const searching = (document.getElementById("search")?.value || "").trim().length > 0;
    if (!searching) container.appendChild(moreBtn);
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
      const price = priceHtml(p);

      let stock = "N/A";
      if (p.stock_amount !== undefined && p.stock_amount !== null) {
        const stockNum = parseFloat(p.stock_amount);
        if (!isNaN(stockNum)) stock = Math.round(stockNum).toString();
      }

      div.innerHTML = `
        <h2>${escapeHtml(title)}</h2>
        ${reservedBadge(p)}
        ${coverThumbImg(p)}
        <div class="truncated">${escapeHtml(truncateText(body, 220))}</div>
        <div class="show-more" role="button" tabindex="0">Read more</div>
        <div class="${priceClassFor(p, "price")}">${price}</div>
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
          ${reservedBadge(p)}
          <div class="${priceClassFor(p, "price panel-price")}">${price}</div>
          ${expandedPhotosHtml(p)}
          <p>${escapeHtml(displayBody(body))}</p>
          
          <div class="stock-right">Stock: ${escapeHtml(stock)}</div>
          <div class="owner-edit-slot"></div>
        `;

        attachPanelButtons(panel, p);
        attachOwnerEdit(panel, p);
        div.after(panel);
        panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
  if (btn.classList.contains("fav-btn-row")) {
    btn.innerHTML = saved ? "&hearts; Saved" : "&#9825; Save";
  } else if (btn.classList.contains("fav-btn-panel")) {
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
    if (el.classList.contains("fav-btn") || el.classList.contains("fav-btn-panel") || el.classList.contains("fav-btn-row")) syncFavButton(el, id);
  });
}
function refreshAllFavUI() {
  document.querySelectorAll(".fav-btn, .fav-btn-panel, .fav-btn-row").forEach((btn) => syncFavButton(btn, btn.dataset.favId));
  document.querySelectorAll(".product[data-fav-id], .catalogue-expanded-panel[data-fav-id]").forEach((el) => el.classList.toggle("favourited", isFavourite(el.dataset.favId)));
}
function attachCardFavButton(cardEl, item) {
  const id = favouriteId(item);
  if (!id) return;
  // No Save button on a reserved book (Malcolm 2026-12-24): a held book
  // can't be saved until the hold ends — paid and the book leaves the
  // shop, or not paid and the hold expires (reservedDates goes null).
  // The gold Reserved badge still shows. Books saved before the hold
  // stay on the visitor's own Saved page; this only stops new saves.
  if (reservedDates(item)) return;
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
/* Opened-book buttons (Dec 2026): a small bold Save and a small bold Close
   in a row at the TOP and at the FOOT of the listing, kept apart so a fat
   finger on mobile doesn't hit the wrong one. Replaces the old full-width
   Save button and the big full-width Close button. */
function attachPanelButtons(panelEl, item) {
  const id = favouriteId(item);
  // No Save button on a reserved book (Malcolm 2026-12-24): see
  // attachCardFavButton. The Close button stays.
  const reserved = !!id && !!reservedDates(item);
  if (id && !reserved) panelEl.dataset.favId = id;
  const makeRow = () => {
    const row = document.createElement("div");
    row.className = "panel-btn-row";
    if (id && !reserved) {
      const fav = document.createElement("button");
      fav.type = "button";
      fav.className = "fav-btn-row";
      fav.dataset.favId = id;
      fav.addEventListener("click", () => toggleFavourite(id));
      syncFavButton(fav, id);
      row.appendChild(fav);
    }
    const close = document.createElement("button");
    close.type = "button";
    close.className = "panel-close-btn";
    close.setAttribute("aria-label", "Close");
    close.textContent = "✕ Close";
    close.addEventListener("click", () => panelEl.remove());
    row.appendChild(close);
    return row;
  };
  panelEl.prepend(makeRow());
  panelEl.appendChild(makeRow());
  if (id && !reserved) panelEl.classList.toggle("favourited", isFavourite(id));
}
updateSavedCount();
window.addEventListener("storage", (e) => {
  if (e.key === FAVOURITES_KEY) {
    updateSavedCount();
    refreshAllFavUI();
  }
});

/* ---- Shop owner editing (Dec 2026) ----
   How it works, and its limits (Malcolm asked for this 17 Dec 2026):
   - Owner mode is switched on by typing the owner code in the header
     code box, for this browser only (localStorage, same as Saved books
     — phone and desktop keep separate lists). The "Shop owner" footer
     link that used to toggle it with no code was removed 25 Dec 2026,
     so a visitor can no longer switch it on from the page. There is no
     real password: a static GitHub Pages site has no server to check
     one against, and any check written into the page could be read by
     anyone. The safety is that an edit NEVER goes live by itself. The
     gold owner banner has a "Turn off" button to switch owner mode off.
   - With owner mode on, an opened book shows "Edit this book" (title,
     price, description) and "Open in My Products". Saving stores the edit
     in "My edit list" in this browser only. Nothing on the live shop
     changes until the list is sent to Muse (copy it from the list and
     paste it into chat) and applied via GitHub.
   - Photos can only be uploaded in My Products — the shop cannot upload
     a new photo and cannot read My Products itself. Adding a brand-new
     photo to a book is a Muse step: Malcolm opens the book in My Products
     (see below), says which photo to add, Muse reads that photo's URL
     from the My Products page and appends it to the book's `extra` array
     in photos.json, and the shop then shows it after the contents page.
     The edit form's photo picker only works with the photos the shop
     already knows for that book — its cover, its contents page, and any
     extras already in `extra`. It lets Malcolm pick which of those is
     the cover, which is the contents page, and which extras to show (and
     their order). A book with only cover + contents and no extras gets
     the old "Swap the two photos" tick box instead; picking cover /
     contents in the picker covers swapping. The My Products button opens
     the book's own My Products page in a popup, already filtered to just
     this book (?search=PR...). One click on the book's title in the popup
     opens its edit page. The button is also inside the edit form, so it
     can be opened without leaving edit mode — the popup is a new window
     and the form, with everything typed so far, is still there when he
     comes back to the shop tab. The direct edit page can't be linked straight
     from the shop — its address uses two long Trade Me numbers, not the
     PR code, and those numbers are not in the shop data. (The
     trademe.co.nz/a/my-products address is a dead end — past browser work
     found it returns "page not found" and reached My Products through
     sell.trademe.co.nz instead.)
   - Applying the whole listing back to My Products is a separate,
     per-edit choice: tick "Apply this to My Products too" on an edit and
     the whole edited listing (title, price, description and photo
     choices) is flagged to go back to My Products — reordering/choosing
     the photos there is a step Muse does in My Products when applying the
     list — but it is only done when Malcolm says so in chat. */
const OWNER_KEY = "re-collectibles-owner";
const EDIT_QUEUE_KEY = "re-collectibles-edit-queue";
/* Owner code (Dec 2026): typing this code in the header code box turns
   owner mode on. The same box also takes the THANKS10 discount code,
   which shows prices 10% off in that browser (see the discount helpers
   near formatPrice). */
const OWNER_CODE = "iolkm!!";
function checkOwnerCode(code) {
  if ((code || "").trim() === OWNER_CODE) { setOwnerMode(true); return true; }
  return false;
}
const MY_PRODUCTS_URL = "https://sell.trademe.co.nz/re-collectibles/Product/List/TradeMe";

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
/* ---- Test my edits on the shop (Dec 2026) ----
   Malcolm asked for a test button on his edit list so he can check the
   shop live before anything is applied. Turning test mode on shows the
   queued edits in the shop itself — new title, price and description on
   the cards, and the photos swapped where that was ticked — but only in
   this browser, and only until he stops testing. Nothing is uploaded and
   nothing changes for anyone else. Turning it off (or clearing the list)
   puts the shop back exactly as it was. */
const PREVIEW_KEY = "re-collectibles-edit-preview";
/* Changed-books view flag — kept in localStorage so it survives the
   reload that test mode does. */
const CHANGED_KEY = "re-collectibles-changed-only";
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
  const featHead = document.getElementById("featured-header");
  if (featHead) featHead.style.display = on ? "none" : "";
  const searchWrap = document.querySelector(".search-wrapper");
  if (searchWrap) searchWrap.style.display = on ? "none" : "";
  const changedBtn = document.getElementById("preview-changed-btn");
  if (changedBtn) changedBtn.textContent = on ? "Back to full catalogue" : "See changed books";
  if (typeof applyCatalogueViewFn === "function") applyCatalogueViewFn();
  else if (typeof applyCatalogueView === "function") applyCatalogueView();
  if (on) window.scrollTo({ top: 0, behavior: "smooth" });
}
/* Reserved-books view (Dec 2026): public — anyone can tap "Reserved
   books" in the nav and see just the held books, each with its gold
   badge saying until when. Mirrors the changed-books view: featured
   and search hide while it is on. The nav button itself hides when
   nothing is reserved. */
function reservedCount() {
  return allData.filter((item) => reservedDates(item)).length;
}
function updateReservedBtn() {
  const btn = document.getElementById("reserved-books-btn");
  if (!btn) return;
  const n = reservedCount();
  const countEl = document.getElementById("reserved-books-count");
  if (countEl) countEl.textContent = String(n);
  btn.hidden = n === 0;
  if (n === 0 && showReservedOnly) setReservedOnly(false);
}
function setReservedOnly(on) {
  showReservedOnly = !!on;
  const featList = document.getElementById("featured-list");
  if (featList) featList.style.display = on ? "none" : "";
  const featHead = document.getElementById("featured-header");
  if (featHead) featHead.style.display = on ? "none" : "";
  const searchWrap = document.querySelector(".search-wrapper");
  if (searchWrap) searchWrap.style.display = on ? "none" : "";
  const titleEl = document.getElementById("catalogue-title-text");
  if (titleEl) titleEl.textContent = on ? "Reserved books" : "Full Catalogue";
  const fullLink = document.querySelector('.site-nav a[href="index.html"]');
  const resBtn = document.getElementById("reserved-books-btn");
  if (fullLink) fullLink.classList.toggle("active", !on);
  if (resBtn) resBtn.classList.toggle("active", !!on);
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
   colour while testing (and only then — outside test mode the price is
   the live one, so there is nothing to mark). `base` is the normal class
   list, e.g. "price" or "price panel-price". */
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
  /* Leaving test mode also leaves the changed-books page, so the shop
     comes back whole. */
  if (!on) {
    try { localStorage.removeItem(CHANGED_KEY); } catch (e) {}
    showChangedOnly = false;
    const featList = document.getElementById("featured-list");
    if (featList) featList.style.display = "";
    const featHead = document.getElementById("featured-header");
    if (featHead) featHead.style.display = "";
    const searchWrap = document.querySelector(".search-wrapper");
    if (searchWrap) searchWrap.style.display = "";
    const changedBtn = document.getElementById("preview-changed-btn");
    if (changedBtn) changedBtn.textContent = "See changed books";
  }
  updateOwnerUI();
  /* Reload so the whole shop — catalogue, featured row, search — is
     rebuilt from the edited copies (or back from the originals). The
     flag lives in localStorage, so it survives the reload. */
  try { if (window.location && window.location.reload) window.location.reload(); } catch (e) {}
}
/* Validate and queue one edit. One entry per book — saving again for the
   same PR replaces the earlier edit. Returns { ok: true, entry } or
   { ok: false, error }. Kept separate from the form so it can be tested. */
function normBody(s) {
  /* The catalogue body comes from the CSV with \r\n line endings, but a
     textarea hands the text back with \n only — so compare the two on
     the same footing, or an untouched description would read as
     "changed". */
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
  /* Photo picker picks (only when the edit form showed the picker): the
     chosen cover / contents / extra photos. The "before" values come from
     the live photos.json entry, so re-editing in test view never loses
     what the shop actually shows now. The picker replaces the swap tick
     box, so a picker save clears swapPhotos. */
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
    /* Re-saved without the picker (no photos array this time): keep the
       earlier photo picks instead of silently dropping them. */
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
  /* Open the book's My Products list in a popup, and show the book's PR
     code in a copy block so it can be pasted into the My Products search
     box. Trade Me ignores the ?search=PR... part of the link, so the
     popup lands on whatever My Products last showed — it does NOT filter
     to this book, and the shop page cannot type into My Products (a
     different website). The shop already knows every shown book's PR code
     — it is in the shop data — so no map is needed for this. The PR ->
     edit-URL map (myproducts-edit-map.txt) is only needed for the day the
     button opens the book's own edit page directly, with no search. */
  copyText(pr || "");
  const url = MY_PRODUCTS_URL + "?search=" + encodeURIComponent(pr || "");
  /* Popup opens at the full available screen height so the Keyword search
     box is in view on load. 1400x950 was not enough on Malcolm's screen:
     his screenshot (2026-12-18 ~11:46 NZDT) shows the search box still
     below the fold — the blue Afterpay banner, which does not appear in
     the cloud browser's view of the page, pushes the Keyword box to
     ~945px down the page, while a 950-tall popup only shows ~885px of
     it. Opening at screen.availHeight gives the tallest popup the screen
     allows (the browser clamps anything taller), so this is the best any
     popup height can do; the popup stays resizable with scrollbars.
     Trade Me keeps the account's last search in the field (it is
     server-side, the same in every browser) — the shop cannot clear it;
     the page itself has a "Clear search" button beside the results
     count. */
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
/* Photos the picker can offer (Dec 2026): only the ones the shop already
   knows for this book — its cover, its contents page, and any extras
   already in `extra` — in display order (cover, contents, then extras).
   A brand-new photo is added by Muse, not by the picker. */
function pickerCandidates(rawPh){
  if (!rawPh) return [];
  const out = [];
  [rawPh.cover, rawPh.contents].concat(Array.isArray(rawPh.extra) ? rawPh.extra : []).forEach((u) => {
    if (u && out.indexOf(u) === -1) out.push(u);
  });
  return out;
}
/* Display-order numbers on the picker photos (Dec 2026): 1 is the cover,
   then the contents page (if any), then the extras in grid order. A photo
   that is not shown (not cover, contents or extra) gets no number. The
   badges live only in the edit-form picker, so they never appear on the
   normal opened-book view. Re-run after every pick, reorder or removal. */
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
  const ph = photoFor(item); // preview-aware: the photos as they show now
  const canSwap = !!(ph && ph.cover && ph.contents);
  const candidates = pickerCandidates(rawPh);
  /* The picker replaces the swap tick box once a book has extras — with
     more than two photos to choose among, picking cover/contents
     directly covers swapping. */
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
  /* My Products from inside the edit form: the popup opens in a new
     window, so the shop tab — and this form, with everything typed so
     far — is still here when he comes back. */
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
  /* Remove a photo from the shop listing (edit mode only): the row leaves
     the picker, so it is no longer cover, contents or extra and will not
     be shown. If it was the cover, the cover moves to the next photo;
     if it was the contents page, the listing has no contents page. At
     least one photo is always kept, so a book never loses its cover. */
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
      /* Move the cover to the next photo that is not the contents page,
         so one photo never ends up as both cover and contents. */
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
  /* Re-number whenever a pick changes (cover, contents or extra ticked).
     Wired on the picker itself (a child of the form), so it is discarded
     with the form and never accumulates across re-opens. */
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
    <button type="button" class="owner-changed-btn">See changed books</button>
    <button type="button" class="owner-copy-queue-btn">Copy list for Muse</button>
    <button type="button" class="edit-queue-clear">Clear list</button>
    <button type="button" class="edit-queue-close">Close</button>`;
  wrap.innerHTML = html;
  document.body.appendChild(wrap);
  wrap.querySelector(".owner-changed-btn").addEventListener("click", () => {
    if (!loadEditQueue().length) return;
    /* Jump to the changed-books page. If test mode is off, turn it on
       first — the page reloads, and the changed-only flag (kept in
       localStorage) puts the shop straight onto the changed books. */
    closeEditQueuePanel();
    setChangedOnly(true);
    if (!isPreviewMode()) setPreviewMode(true);
  });
  wrap.querySelector(".owner-test-btn").addEventListener("click", (e) => {
    if (!loadEditQueue().length) {
      e.target.textContent = "Nothing to test yet — save an edit first";
      return;
    }
    /* Close this panel first, then switch test mode — the page reloads
       either way, and a lingering panel made it look as if the tap had
       done nothing. */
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
    /* Nothing left to test, so test mode goes off too — otherwise the
       banner would claim edits are showing when the list is empty. */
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
  /* The changed-books button shows how many books have an edit, so
     Malcolm can see at a glance whether there is anything to review. */
  const changedBtn = document.getElementById("preview-changed-btn");
  if (changedBtn && !showChangedOnly) {
    const n = loadEditQueue().length;
    changedBtn.textContent = n ? `See changed books (${n})` : "See changed books";
  }
  updateEditQueueCount();
}
/* Owner-mode wiring — runs on the shop home page only; every lookup is
   guarded because this file is also loaded on pages without a footer. */
(function initOwnerEditing() {
  const header = document.querySelector(".top-header");
  if (header && header.after) {
    ownerBannerEl = document.createElement("div");
    ownerBannerEl.id = "owner-banner";
    ownerBannerEl.className = "owner-banner";
    ownerBannerEl.hidden = true;
    ownerBannerEl.innerHTML = `Owner mode is on — edits save to your edit list in this browser only, and nothing goes live until they are applied. Open a book to see the Edit button. <button type="button" id="owner-banner-off">Turn off</button>`;
    header.after(ownerBannerEl);
    const offBtn = ownerBannerEl.querySelector("#owner-banner-off");
    if (offBtn) offBtn.addEventListener("click", () => setOwnerMode(false));
  }
  if (header && header.after) {
    previewBannerEl = document.createElement("div");
    previewBannerEl.id = "preview-banner";
    previewBannerEl.className = "preview-banner";
    previewBannerEl.hidden = true;
    previewBannerEl.innerHTML = `Testing your edits — what you see is only on your screen, not live yet. <button type="button" id="preview-changed-btn">See changed books</button> <button type="button" id="preview-banner-off">Stop testing — back to the live shop</button>`;
    header.after(previewBannerEl);
    const stopBtn = previewBannerEl.querySelector("#preview-banner-off");
    if (stopBtn) stopBtn.addEventListener("click", () => setPreviewMode(false));
    const changedBtn = previewBannerEl.querySelector("#preview-changed-btn");
    if (changedBtn) changedBtn.addEventListener("click", () => {
      setChangedOnly(!showChangedOnly);
    });
  }
  /* Header code box: the owner's code turns owner mode on, and THANKS10
     turns the 10% discount on (typing it again turns it off). */
  const codeInput = document.getElementById("owner-code-input");
  const codeBtn = document.getElementById("owner-code-btn");
  if (codeInput && codeBtn) {
    const submitCode = () => {
      const code = (codeInput.value || "").trim();
      if (checkOwnerCode(code)) {
        codeInput.value = "";
        codeInput.placeholder = "Owner mode on";
      } else if (code.toUpperCase() === DISCOUNT_CODE) {
        if (isDiscountExpired()) {
          codeInput.value = "";
          codeInput.placeholder = "Code expired";
        } else {
          const turningOn = !isDiscountActive();
          setDiscountActive(turningOn);
          codeInput.value = "";
          codeInput.placeholder = turningOn ? "10% off applied" : "Discount removed";
        }
      } else {
        codeInput.value = "";
        codeInput.placeholder = "Code not recognised";
      }
    };
    codeBtn.addEventListener("click", submitCode);
    codeInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); submitCode(); }
    });
  }
  const queueLink = document.getElementById("edit-queue-link");
  if (queueLink) queueLink.addEventListener("click", (e) => {
    e.preventDefault();
    openEditQueuePanel();
  });
  const reservedBtn = document.getElementById("reserved-books-btn");
  if (reservedBtn) reservedBtn.addEventListener("click", (e) => {
    e.preventDefault();
    setReservedOnly(!showReservedOnly);
  });
  /* Restore a discount applied earlier in this browser, so the prices
     show discounted from the first paint. */
  if (isDiscountActive()) document.body.classList.add("discount-on");
  updateDiscountUI();
  updateOwnerUI();
})();