(() => {
  "use strict";
  const discoveryKeys = ["bg-easter-egg-discoveries", "bg-egg-discovered"];
  const ids = ["bomba", "butterflygirl", "konami", "yofs2005", "hossamx", "credits"];
  const t = (key) => window.BG?.t?.(key) || key;

  function getDiscovered() {
    const found = new Set();
    for (const key of discoveryKeys) {
      try {
        const parsed = JSON.parse(localStorage.getItem(key) || "[]");
        if (Array.isArray(parsed)) parsed.forEach(value => found.add(String(value).toLowerCase()));
      } catch (_) {}
    }
    return found;
  }

  function render() {
    const found = getDiscovered();
    const count = ids.filter(id => found.has(id)).length;
    const countEl = document.getElementById("eggs-found-count");
    const fill = document.getElementById("eggs-progress-fill");
    if (countEl) countEl.textContent = String(count);
    if (fill) fill.style.width = `${(count / ids.length) * 100}%`;
    document.querySelectorAll("[data-egg-id]").forEach(card => {
      const discovered = found.has(card.dataset.eggId);
      card.classList.toggle("is-discovered", discovered);
      const status = card.querySelector("[data-discovery-status]");
      const mark = card.querySelector(".egg-card-mark");
      if (status) status.textContent = t(discovered ? "eggs.statusFound" : "eggs.statusHidden");
      if (mark) mark.textContent = discovered ? "✓" : "?";
    });
  }

  document.querySelector("[data-open-secret-search]")?.addEventListener("click", () => window.BG_EasterEggSearch?.open());
  document.querySelector("[data-open-color-room]")?.addEventListener("click", () => window.BG_Palette?.open());
  window.addEventListener("storage", render);
  window.addEventListener("languagechange", render);
  document.addEventListener("DOMContentLoaded", render);
  render();
})();
