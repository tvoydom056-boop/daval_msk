(() => {
  "use strict";
  const entries = window.PAPER_CONCEPTS.filter(item => item.status === "generated");
  const $ = id => document.getElementById(id);
  const grid = $("grid");
  const viewer = $("viewer");
  let favorites = new Set();
  try { const saved = JSON.parse(localStorage.getItem("letopis-paper-50-favorites") || "[]"); favorites = new Set(Array.isArray(saved) ? saved.filter(number => entries.some(item => item.number === number)) : []); } catch {}
  let batch = "all";
  let favoritesOnly = false;
  let visible = [];
  let current = null;
  let opener = null;
  const reference = {number:0,title:"Исходный вариант 1. Тёплый отпечаток",description:"Кремовая бумага, синие чернила и фотография-марка. Референс для новой серии.",file:"reference/01-warm-blue.png"};
  const imagePath = item => item.number ? "originals/" + item.file : item.file;
  const pad = n => String(n).padStart(2,"0");
  function saveFavorites() {
    try { localStorage.setItem("letopis-paper-50-favorites", JSON.stringify([...favorites])); } catch {}
  }
  function favoriteText(number) { return favorites.has(number) ? "В избранном" : "В избранное"; }
  function toggleFavorite(number) {
    favorites.has(number) ? favorites.delete(number) : favorites.add(number);
    saveFavorites();
    render();
    if (current && current.number) {syncViewerFavorite(); $("previous").disabled = $("next").disabled = visible.length < 2;}
  }
  function syncViewerFavorite() {
    $("viewer-favorite").textContent = favoriteText(current.number);
    $("viewer-favorite").setAttribute("aria-pressed", String(favorites.has(current.number)));
  }
  function render() {
    const query = $("search").value.trim().toLocaleLowerCase("ru");
    const palette = $("palette").value;
    visible = entries.filter(item => (batch === "all" || String(item.batch) === batch)
      && (palette === "all" || item.family === palette)
      && (!favoritesOnly || favorites.has(item.number))
      && (!query || (pad(item.number) + " " + item.title + " " + item.description).toLocaleLowerCase("ru").includes(query)));
    grid.replaceChildren();
    visible.forEach(item => {
      const card = document.createElement("article"); card.className = "card"; card.dataset.number = item.number;
      const preview = document.createElement("button"); preview.type = "button"; preview.className = "card-preview"; preview.setAttribute("aria-label", "Увеличить " + pad(item.number) + ": " + item.title);
      const img = document.createElement("img"); img.src = imagePath(item); img.alt = "Концепция " + pad(item.number) + ". " + item.title + ". " + item.description; img.loading = "lazy"; img.decoding = "async"; img.width = item.width || 887; img.height = item.height || 1774; preview.append(img); preview.addEventListener("click", () => open(item,preview));
      const meta = document.createElement("div"); meta.className = "card-meta";
      const number = document.createElement("span"); number.className = "card-number"; number.textContent = pad(item.number) + " / Серия " + item.batch;
      const swatches = document.createElement("div"); swatches.className = "swatches"; swatches.setAttribute("aria-hidden","true");
      item.palette.forEach(color => {const swatch = document.createElement("span"); swatch.style.setProperty("--swatch",color); swatches.append(swatch);}); meta.append(number,swatches);
      const heading = document.createElement("h3"); heading.textContent = item.title;
      const description = document.createElement("p"); description.textContent = item.description;
      const actions = document.createElement("div"); actions.className = "card-actions";
      const openButton = document.createElement("button"); openButton.type = "button"; openButton.className = "open"; openButton.textContent = "Рассмотреть"; openButton.addEventListener("click",() => open(item,openButton));
      const favoriteButton = document.createElement("button"); favoriteButton.type = "button"; favoriteButton.textContent = favoriteText(item.number); favoriteButton.setAttribute("aria-pressed",String(favorites.has(item.number))); favoriteButton.setAttribute("aria-label",favoriteText(item.number) + ": " + item.title); favoriteButton.addEventListener("click",() => {toggleFavorite(item.number);const replacement=grid.querySelector('[data-number="'+item.number+'"] .card-actions button:last-child'); (replacement || $("favorites-filter")).focus({preventScroll:true});});
      actions.append(openButton,favoriteButton); card.append(preview,meta,heading,description,actions);grid.append(card);
    });
    $("result-count").textContent = visible.length + " из " + entries.length + " концепций";
    $("favorites-filter").textContent = "Избранное: " + favorites.size;
    $("favorites-filter").setAttribute("aria-pressed",String(favoritesOnly));
    $("empty").hidden = visible.length > 0;
  }
  function updateViewer(item) {
    current = item;
    $("viewer-counter").textContent = item.number ? "Концепция " + pad(item.number) + " / Серия " + item.batch : "Референс";
    $("viewer-title").textContent = item.title;
    $("viewer-description").textContent = item.description;
    const img = $("viewer-image"); img.src = imagePath(item); img.alt = item.title + ". " + item.description;
    $("original").href = imagePath(item); $("download").href = imagePath(item); $("download").download = item.number ? "letopis-" + pad(item.number) + ".png" : "letopis-reference.png";
    $("previous").hidden = $("next").hidden = $("viewer-favorite").hidden = !item.number;
    $("previous").disabled = $("next").disabled = visible.length < 2;
    if (item.number) syncViewerFavorite();
    viewer.scrollTop = 0;
  }
  function open(item,button) {opener=button;updateViewer(item);viewer.showModal();$("close-viewer").focus({preventScroll:true});}
  function move(delta) {if(!current || !current.number || visible.length < 2) return;const index=visible.findIndex(item=>item.number===current.number);updateViewer(visible[index < 0 ? (delta > 0 ? 0 : visible.length-1) : (index+delta+visible.length)%visible.length]);}
  document.querySelectorAll("[data-batch]").forEach(button => button.addEventListener("click", () => {
    batch=button.dataset.batch;document.querySelectorAll("[data-batch]").forEach(other => {other.classList.toggle("active",other===button);other.setAttribute("aria-pressed",String(other===button));});render();
  }));
  $("search").addEventListener("input",render);$("palette").addEventListener("change",render);
  $("favorites-filter").addEventListener("click",()=>{favoritesOnly=!favoritesOnly;render();});
  $("reset").addEventListener("click",()=>{batch="all";favoritesOnly=false;$("search").value="";$("palette").value="all";document.querySelectorAll("[data-batch]").forEach(button=>{const active=button.dataset.batch==="all";button.classList.toggle("active",active);button.setAttribute("aria-pressed",String(active));});render();});
  $("open-reference").addEventListener("click",()=>open(reference,$("open-reference")));
  $("close-viewer").addEventListener("click",()=>viewer.close());
  viewer.addEventListener("close",()=>{const number=current && current.number;const fallback=number?grid.querySelector('[data-number="'+number+'"] .card-preview'):$("open-reference");(opener && opener.isConnected ? opener : fallback || $("favorites-filter")).focus({preventScroll:true});current=null;});
  $("previous").addEventListener("click",()=>move(-1));$("next").addEventListener("click",()=>move(1));
  $("viewer-favorite").addEventListener("click",()=>toggleFavorite(current.number));
  viewer.addEventListener("keydown",event=>{if(event.key==="ArrowRight"){event.preventDefault();move(1);}if(event.key==="ArrowLeft"){event.preventDefault();move(-1);}});
  render();
})();
