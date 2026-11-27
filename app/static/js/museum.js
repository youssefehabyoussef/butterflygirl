(() => {
  "use strict";
  const PUZZLE_IMAGE = "/static/assets/butterflygirl-home.jpg";
  const GRID = 3;
  const t = (en, ar) => document.documentElement.lang === "ar" ? ar : en;
  const unlocked = () => localStorage.getItem("bg-museum-unlocked") === "1";
  const unlock = () => localStorage.setItem("bg-museum-unlocked", "1");
  let puzzleEls = null, museumEls = null, order = [], selected = null, moves = 0;

  function sparkle(count = 14) {
    const trail = document.getElementById("egg-butterfly-trail");
    if (!trail) return;
    for (let i = 0; i < count; i++) {
      const b = document.createElement("span"); b.className = "egg-mini-butterfly"; b.textContent = Math.random() > .5 ? "🦋" : "✦";
      b.style.left = `${50 + (Math.random() * 10 - 5)}%`; b.style.top = `${50 + (Math.random() * 10 - 5)}%`;
      b.style.setProperty("--dx", `${(Math.random() * 80 - 40)}vw`); b.style.setProperty("--dy", `${(Math.random() * 70 - 35)}vh`);
      b.style.setProperty("--r", `${Math.random() * 360}deg`); b.style.animationDelay = `${Math.random() * .15}s`;
      trail.appendChild(b); setTimeout(() => b.remove(), 1400);
    }
  }

  const key = document.createElement("button");
  key.type = "button"; key.id = "museum-key";
  key.setAttribute("aria-label", t("A quiet corner of the site.", "زاوية هادئة من الموقع."));
  key.innerHTML = "<span>&#10022;</span>";
  document.body.appendChild(key);
  key.addEventListener("click", () => unlocked() ? openMuseum() : openPuzzle());
  document.querySelectorAll("[data-open-secret-museum]").forEach(link => {
    link.addEventListener("click", event => {
      event.preventDefault();
      key.click(); // The puzzle remains the only way into the Museum.
    });
  });

  function buildPuzzle() {
    const overlay = document.createElement("div"); overlay.className = "puzzle-overlay"; overlay.id = "puzzle-overlay";
    overlay.hidden = true; overlay.setAttribute("aria-hidden", "true");
    const card = document.createElement("div"); card.className = "puzzle-card"; card.setAttribute("role", "dialog"); card.setAttribute("aria-modal", "true");
    card.setAttribute("aria-labelledby", "puzzle-title");
    const close = document.createElement("button"); close.type = "button"; close.className = "puzzle-close"; close.textContent = "×"; close.setAttribute("aria-label", t("Close", "إغلاق"));
    const kicker = document.createElement("p"); kicker.className = "puzzle-kicker"; kicker.textContent = t("SOMETHING HIDDEN", "شيء مخفي");
    const title = document.createElement("h3"); title.id = "puzzle-title"; title.textContent = t("Put her back together.", "أعيدي ترتيبها.");
    const hint = document.createElement("p"); hint.className = "puzzle-hint"; hint.textContent = t("Click two pieces to swap them, then check your answer.", "اضغط على قطعتين لتبديل مكانهما، وبعدها افحص الحل.");
    const board = document.createElement("div"); board.className = "puzzle-board"; board.style.setProperty("--grid", GRID);
    const foot = document.createElement("div"); foot.className = "puzzle-foot";
    const movesLabel = document.createElement("span"); movesLabel.className = "puzzle-moves"; movesLabel.append(document.createTextNode(`${t("Moves", "الحركات")}: `));
    const moveCount = document.createElement("b"); moveCount.id = "puzzle-move-count"; moveCount.textContent = "0"; movesLabel.append(moveCount);
    const reshuffle = document.createElement("button"); reshuffle.type = "button"; reshuffle.className = "puzzle-reshuffle"; reshuffle.textContent = t("Reshuffle", "إعادة الخلط");
    foot.append(movesLabel, reshuffle);
    const feedback = document.createElement("p"); feedback.className = "puzzle-feedback"; feedback.id = "puzzle-feedback"; feedback.setAttribute("role", "status"); feedback.setAttribute("aria-live", "polite");
    const check = document.createElement("button"); check.type = "button"; check.className = "puzzle-check"; check.textContent = t("Check", "تحقق من الحل");
    card.append(close, kicker, title, hint, board, foot, feedback, check); overlay.append(card); document.body.append(overlay);
    close.addEventListener("click", closePuzzle);
    overlay.addEventListener("click", e => { if (e.target === overlay) closePuzzle(); });
    reshuffle.addEventListener("click", shuffle);
    check.addEventListener("click", checkPuzzle);
    return { overlay, board, moveCount, feedback, check };
  }

  function isSolved() { return order.every((v, i) => v === i); }
  function shuffle() {
    do {
      order = [...Array(GRID * GRID).keys()];
      for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    } while (isSolved());
    selected = null; moves = 0; renderBoard();
    puzzleEls.feedback.textContent = ""; puzzleEls.board.classList.remove("is-solved"); puzzleEls.check.disabled = false;
  }
  function renderBoard() {
    const { board, moveCount } = puzzleEls; board.replaceChildren(); moveCount.textContent = String(moves);
    order.forEach((tileIndex, cell) => {
      const row = Math.floor(tileIndex / GRID), col = tileIndex % GRID;
      const btn = document.createElement("button"); btn.type = "button"; btn.className = "puzzle-tile";
      btn.style.backgroundImage = `url("${PUZZLE_IMAGE}")`; btn.style.backgroundSize = `${GRID * 100}% ${GRID * 100}%`;
      btn.style.backgroundPosition = `${(col * 100) / (GRID - 1)}% ${(row * 100) / (GRID - 1)}%`;
      btn.dataset.cell = String(cell); btn.setAttribute("aria-label", `${t("Puzzle piece", "قطعة أحجية")} ${cell + 1}`);
      btn.addEventListener("click", () => onTileClick(cell)); board.append(btn);
    });
  }
  function onTileClick(cell) {
    if (selected === null) { selected = cell; puzzleEls.board.children[cell]?.classList.add("is-selected"); return; }
    if (selected === cell) { puzzleEls.board.children[cell]?.classList.remove("is-selected"); selected = null; return; }
    [order[selected], order[cell]] = [order[cell], order[selected]]; moves += 1; selected = null; renderBoard(); puzzleEls.feedback.textContent = "";
  }
  function checkPuzzle() {
    if (!isSolved()) {
      puzzleEls.feedback.textContent = t("Not quite right. The pieces are not in the correct places yet.", "لسه الحل مش صحيح. فيه قطع مش في أماكنها الصحيحة، جرّب تاني.");
      puzzleEls.feedback.classList.add("is-error"); puzzleEls.feedback.classList.remove("is-success"); return;
    }
    puzzleEls.feedback.textContent = t("Perfect. The hidden door is opening…", "ممتاز! الباب المخفي بيتفتح...");
    puzzleEls.feedback.classList.add("is-success"); puzzleEls.feedback.classList.remove("is-error");
    puzzleEls.board.classList.add("is-solved"); puzzleEls.check.disabled = true; sparkle(26); unlock();
    setTimeout(() => { closePuzzle(); openMuseum(); key.classList.add("is-unlocked"); }, 950);
  }
  function openPuzzle() {
    if (!puzzleEls) puzzleEls = buildPuzzle(); shuffle();
    puzzleEls.overlay.hidden = false; puzzleEls.overlay.setAttribute("aria-hidden", "false");
    requestAnimationFrame(() => puzzleEls.overlay.classList.add("is-open")); document.addEventListener("keydown", onEscClosePuzzle);
  }
  function closePuzzle() {
    if (!puzzleEls) return; puzzleEls.overlay.classList.remove("is-open"); document.removeEventListener("keydown", onEscClosePuzzle);
    setTimeout(() => { puzzleEls.overlay.hidden = true; puzzleEls.overlay.setAttribute("aria-hidden", "true"); }, 250);
  }
  function onEscClosePuzzle(e) { if (e.key === "Escape") closePuzzle(); }

  const EGG_LIST = [
    ["bomba", "Bomba"], ["butterflygirl", "ButterflyGirl"], ["konami", "Konami"],
    ["yofs2005", "Yofs2005"], ["hossamx", "HOSSAM X"], ["credits", "Credits"],
  ];
  function buildMuseum() {
    const overlay = document.createElement("div"); overlay.className = "museum-overlay"; overlay.id = "museum-overlay";
    overlay.hidden = true; overlay.setAttribute("aria-hidden", "true");
    const card = document.createElement("div"); card.className = "museum-card"; card.setAttribute("role", "dialog"); card.setAttribute("aria-modal", "true"); card.setAttribute("aria-labelledby", "museum-title");
    const close = document.createElement("button"); close.type = "button"; close.className = "museum-close"; close.textContent = "×"; close.setAttribute("aria-label", t("Close", "إغلاق"));
    const kicker = document.createElement("p"); kicker.className = "museum-kicker"; kicker.textContent = t("YOU FOUND IT", "لقد وجدته");
    const title = document.createElement("h3"); title.id = "museum-title"; title.textContent = t("The Secret Museum", "المتحف السري");
    const sub = document.createElement("p"); sub.className = "museum-sub"; sub.textContent = t("A little gallery for the art the community made.", "معرض صغير لفن صنعه المجتمع من أجلها.");
    const progress = document.createElement("div"); progress.className = "museum-discoveries";
    const progressTitle = document.createElement("h4"); progressTitle.textContent = t("Secrets you have found", "الأسرار التي اكتشفتها");
    const progressText = document.createElement("p"); progressText.className = "museum-progress-text";
    const eggGrid = document.createElement("div"); eggGrid.className = "museum-egg-grid";
    progress.append(progressTitle, progressText, eggGrid);
    const galleryTitle = document.createElement("h4"); galleryTitle.className = "museum-gallery-title"; galleryTitle.textContent = t("Community Gallery", "معرض المجتمع");
    const grid = document.createElement("div"); grid.className = "museum-grid";
    card.append(close, kicker, title, sub, progress, galleryTitle, grid); overlay.append(card); document.body.append(overlay);
    close.addEventListener("click", closeMuseum); overlay.addEventListener("click", e => { if (e.target === overlay) closeMuseum(); });
    return { overlay, grid, progressText, eggGrid };
  }
  function renderDiscoveries() {
    if (!museumEls) return;
    const found = new Set();
    try { JSON.parse(localStorage.getItem("bg-easter-egg-discoveries") || "[]").forEach(x => found.add(x)); } catch (_) {}
    try { JSON.parse(localStorage.getItem("bg-egg-discovered") || "[]").forEach(x => found.add(x)); } catch (_) {}
    const count = EGG_LIST.filter(([id]) => found.has(id) || (id === "bomba" && found.has("bomba")) || (id === "butterflygirl" && found.has("butterfly-word"))).length;
    museumEls.progressText.textContent = `${count} / ${EGG_LIST.length} · ${Math.round(count / EGG_LIST.length * 100)}%`;
    museumEls.eggGrid.replaceChildren();
    EGG_LIST.forEach(([id, name]) => {
      const item = document.createElement("div"); item.className = "museum-egg-item";
      const mark = document.createElement("span"); mark.textContent = (found.has(id) || (id === "butterflygirl" && found.has("butterfly-word"))) ? "✦" : "?";
      const label = document.createElement("b"); label.textContent = name;
      const state = document.createElement("small"); state.textContent = (found.has(id) || (id === "butterflygirl" && found.has("butterfly-word"))) ? t("Discovered", "مكتشف") : t("Undiscovered", "غير مكتشف");
      item.append(mark, label, state); museumEls.eggGrid.append(item);
    });
  }
  function appendArt(item) {
    const figure = document.createElement("figure"); figure.className = "museum-frame";
    const img = document.createElement("img"); img.src = item.src; img.alt = item.artist ? `Fan art by ${item.artist}` : (item.title || "Fan art"); img.loading = "lazy";
    const caption = document.createElement("figcaption");
    const credit = item.attribution || (item.artist ? `Art by ${item.artist}` : item.title || "Community artwork");
    if (item.source_url) { const link = document.createElement("a"); link.href = item.source_url; link.target = "_blank"; link.rel = "noopener noreferrer"; link.textContent = credit; caption.append(link); }
    else caption.textContent = credit;
    figure.append(img, caption); museumEls.grid.append(figure);
  }
  async function loadMuseumImages() {
    museumEls.grid.replaceChildren();
    try {
      const response = await fetch("/api/v1/museum-images", { headers: { "Accept": "application/json" } });
      if (!response.ok) throw new Error("Museum images unavailable");
      const data = await response.json();
      (Array.isArray(data.items) ? data.items : []).forEach(appendArt);
    } catch (_) { /* The public museum remains available even while the API is offline. */ }
    if (!museumEls.grid.children.length) {
      const empty = document.createElement("div"); empty.className = "museum-frame is-empty";
      const icon = document.createElement("span"); icon.className = "museum-frame-icon"; icon.textContent = "✦";
      const message = document.createElement("p"); message.textContent = t("Fan art coming soon.", "فن الجمهور قريبًا."); empty.append(icon, message); museumEls.grid.append(empty);
    }
  }
  function openMuseum() {
    window.location.assign("/museum");
  }
  function closeMuseum() {
    if (!museumEls) return; museumEls.overlay.classList.remove("is-open"); document.removeEventListener("keydown", onEscCloseMuseum);
    setTimeout(() => { museumEls.overlay.hidden = true; museumEls.overlay.setAttribute("aria-hidden", "true"); }, 300);
  }
  function onEscCloseMuseum(e) { if (e.key === "Escape") closeMuseum(); }
  if (unlocked()) key.classList.add("is-unlocked");
})();
