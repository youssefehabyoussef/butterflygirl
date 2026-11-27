(() => {
  "use strict";
  const id = document.body.dataset.eventId;
  const $ = (s) => document.querySelector(s);
  const title = $("#event-title"), status = $("#event-status"), participant = $("#participant-name"), category = $("#participant-category");
  const countdown = $("#vote-countdown"), instruction = $("#vote-instruction"), state = $("#vote-state"), voteCount = $("#vote-count"), progress = $("#vote-progress-fill"), leaderboard = $("#leaderboard");
  let latestEvent = null;
  const safe = (v) => String(v ?? "");
  function render(event) {
    if (!event) { status.textContent = "WAITING"; return; }
    latestEvent = event; title.textContent = event.title || "ButterflyGirl Event"; status.textContent = String(event.status || "WAITING").toUpperCase();
    const current = (event.participants || []).find(x => x.is_current);
    participant.textContent = current?.display_name || "في انتظار المشارك التالي";
    category.textContent = current?.category || "Talent Show";
    const until = Number(event.vote_open_until || 0);
    const open = until > Date.now();
    $("#vote-card").classList.toggle("voting-open", open);
    if (open) {
      const remaining = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      countdown.textContent = `00:${String(remaining).padStart(2,"0")}`;
      state.textContent = "التقييم مفتوح الآن"; instruction.textContent = "أرسل رقمًا من 1 إلى 10 في شات Kick";
      progress.style.width = `${Math.max(0, Math.min(100, (remaining / Number(event.vote_seconds || 16)) * 100))}%`;
    } else { countdown.textContent = "—"; state.textContent = "التصويت مغلق"; instruction.textContent = "التقييم من 1 إلى 10 في شات Kick"; progress.style.width = "0%"; }
    voteCount.textContent = current ? safe(current.vote_count) : "0";
    const sorted = [...(event.participants || [])].sort((a,b) => (Number(b.average_rating || 0)-Number(a.average_rating || 0)) || (Number(b.vote_count||0)-Number(a.vote_count||0)));
    leaderboard.replaceChildren();
    if (!sorted.length) { leaderboard.textContent = "سيظهر الترتيب بعد إضافة المشاركين."; return; }
    sorted.forEach((person,index) => {
      const row = document.createElement("div"); row.className = "leader-row";
      const rank = document.createElement("span"); rank.className = "leader-rank"; rank.textContent = `#${index+1}`;
      const name = document.createElement("span"); name.className = "leader-name"; name.textContent = person.display_name;
      const small = document.createElement("small"); small.textContent = `${person.vote_count} صوت` ; name.append(small);
      const score = document.createElement("b"); score.className = "leader-score"; score.textContent = person.average_rating == null ? "—" : `${Number(person.average_rating).toFixed(2)}/10`;
      row.append(rank,name,score); leaderboard.append(row);
    });
  }
  async function update() {
    try { const response = await fetch(`/api/v1/events/${encodeURIComponent(id)}`, { cache:"no-store" }); if (!response.ok) throw new Error("Event unavailable"); const data = await response.json(); render(data.event); }
    catch (_) { status.textContent = "WAITING FOR CONNECTION"; }
  }
  update(); setInterval(update, 1100);
})();
