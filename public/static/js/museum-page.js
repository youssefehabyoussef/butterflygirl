document.addEventListener("DOMContentLoaded", async () => {
  const grid = document.getElementById("museum-grid");
  const count = document.getElementById("museum-count");
  if (!grid || !count) return;
  try {
    const response = await fetch("/api/v1/museum-images", { headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error("Museum service unavailable");
    const payload = await response.json();
    const items = Array.isArray(payload.items) ? payload.items : [];
    grid.replaceChildren();
    count.textContent = `${items.length} ${items.length === 1 ? "memory" : "memories"}`;
    if (!items.length) {
      const empty = document.createElement("div"); empty.className = "museum-empty"; empty.textContent = "The gallery is waiting for its first memory. ✦"; grid.append(empty); return;
    }
    items.forEach((item) => {
      if (!item || typeof item.src !== "string") return;
      const figure = document.createElement("figure"); figure.className = "museum-frame";
      const img = document.createElement("img"); img.src = item.src; img.alt = item.title || (item.artist ? `Artwork by ${item.artist}` : "Community artwork"); img.loading = "lazy";
      const caption = document.createElement("figcaption"); caption.textContent = item.attribution || (item.artist ? `Art by ${item.artist}` : item.title || "Community artwork");
      if (item.source_url) { const link = document.createElement("a"); link.href = item.source_url; link.target = "_blank"; link.rel = "noopener noreferrer"; link.textContent = caption.textContent; caption.replaceChildren(link); }
      figure.append(img, caption); grid.append(figure);
    });
    if (!grid.children.length) { const empty = document.createElement("div"); empty.className = "museum-empty"; empty.textContent = "No gallery images are available right now."; grid.append(empty); }
  } catch (_) { count.textContent = "Gallery unavailable"; grid.replaceChildren(); const empty = document.createElement("div"); empty.className = "museum-empty"; empty.textContent = "The museum could not load right now. Please try again later."; grid.append(empty); }
});
