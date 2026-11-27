(() => {
  "use strict";
  const body = document.body;
  const csrf = body.dataset.csrf || "";
  const role = body.dataset.role || "webmaster";
  const fullAccess = ["developer", "admin", "co_owner"].includes(role);
  const developerOnly = role === "developer";
  const apiRoot = "/control/api/";
  let selectedEvent = null;

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const text = (value) => String(value ?? "");
  const escapeHtml = (value) => text(value).replace(/[&<>"']/g, (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

  async function requestApi(path, options = {}) {
    const headers = new Headers(options.headers || {});
    if (!(options.body instanceof FormData)) headers.set("Content-Type", "application/json");
    if (options.method && options.method !== "GET") headers.set("X-CSRF-Token", csrf);
    const response = await fetch(apiRoot + path.replace(/^\//, ""), { credentials: "same-origin", ...options, headers });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || result.message || `HTTP ${response.status}`);
    return result;
  }

  function showMessage(id, message, error = false) {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = message;
    el.classList.toggle("is-error", error);
    el.classList.toggle("is-success", !error);
  }

  function formObject(form) {
    return Object.fromEntries(new FormData(form).entries());
  }

  // Dashboard sections behave as separate pages while retaining a single secure session.
  const pageLabels = {
    overview: ["نظرة عامة", "ملخص حالة الموقع والوصول"],
    collaborations: ["إدارة التعاونات", "إضافة المحتوى ومتابعة حالة النشر"],
    approvals: ["طلبات الموافقة", "مراجعة طلبات إضافة وحذف التعاونات"],
    museum: ["Secret Museum", "إضافة صور المتحف وإدارة بيانات الحقوق"],
    events: ["إدارة الإيفنتات", "التحكم في الإيفنتات والتقييم والبث"],
    users: ["الأدوار والفريق", "صلاحيات Discord وسجل حسابات الفريق"],
    security: ["الأمان", "إعدادات الحماية ووضع القراءة فقط"],
    logs: ["سجل النشاط", "مراجعة العمليات ومحاولات الوصول"],
  };
  function showPage(name, updateHash = true) {
    const available = new Set($$(".dashboard-page").map(section => section.dataset.page));
    const page = available.has(name) ? name : "overview";
    $$(".dashboard-page").forEach(section => section.classList.toggle("active", section.dataset.page === page));
    $$("[data-page-link]").forEach(link => {
      const active = link.dataset.pageLink === page;
      link.classList.toggle("active", active);
      if (active) link.setAttribute("aria-current", "page"); else link.removeAttribute("aria-current");
    });
    const heading = pageLabels[page] || pageLabels.overview;
    if ($("#page-title")) $("#page-title").textContent = heading[0];
    if ($("#page-subtitle")) $("#page-subtitle").textContent = heading[1];
    if (updateHash && location.hash !== `#${page}`) history.replaceState(null, "", `#${page}`);
  }
  $$('[data-page-link]').forEach(link => link.addEventListener("click", event => { event.preventDefault(); showPage(link.dataset.pageLink); }));
  window.addEventListener("hashchange", () => showPage(location.hash.slice(1), false));
  showPage(location.hash.slice(1) || "overview", false);

  // Collaborations
  const collabForm = $("#collab-form");
  const collabRows = $("#collab-rows");
  function resetCollabForm() {
    collabForm?.reset();
    if (!$("#collab-id")) return;
    $("#collab-id").value = "";
    $("#collab-partner").value = "ButterflyGirl";
    $("#collab-category").value = "Other";
    $("#collab-submit").textContent = "إرسال طلب إضافة";
    $("#collab-title").dataset.userEdited = "0";
    $("#collab-partner").dataset.userEdited = "0";
    const preview = $("#collab-preview"); if (preview) preview.hidden = true;
  }
  $("#collab-reset")?.addEventListener("click", resetCollabForm);
  $("#collab-title")?.addEventListener("input", event => event.currentTarget.dataset.userEdited = "1");
  $("#collab-partner")?.addEventListener("input", event => event.currentTarget.dataset.userEdited = "1");
  let previewTimer = null, previewSequence = 0;
  $("#collab-url")?.addEventListener("input", () => {
    clearTimeout(previewTimer);
    previewTimer = setTimeout(loadMediaPreview, 650);
  });
  $("#collab-thumbnail")?.addEventListener("input", event => {
    const image = $("#collab-preview-image");
    if (image && event.currentTarget.value.trim()) image.src = event.currentTarget.value.trim();
  });
  async function loadMediaPreview() {
    const url = $("#collab-url")?.value.trim();
    const preview = $("#collab-preview");
    if (!preview || !url) { if (preview) preview.hidden = true; return; }
    const sequence = ++previewSequence;
    preview.hidden = false;
    $("#collab-preview-status").textContent = "جارٍ التحقق من المنصة وصورة الغلاف…";
    try {
      const data = await requestApi(`v1/admin/collaborations/preview?url=${encodeURIComponent(url)}`);
      if (sequence !== previewSequence) return;
      $("#collab-preview-image").src = data.thumbnail_url || "";
      $("#collab-preview-title").textContent = data.title || "أدخل عنوان الفيديو يدويًا";
      $("#collab-preview-author").textContent = `${data.platform} · ${data.partner || ""}`;
      $("#collab-preview-status").textContent = data.thumbnail_url ? "تم العثور على غلاف تلقائيًا؛ سيتم التحقق منه مرة أخرى عند الإرسال." : "لم يتم العثور على غلاف تلقائيًا؛ أضف رابط صورة غلاف HTTPS قبل الإرسال.";
      if (data.thumbnail_url) $("#collab-thumbnail").value = data.thumbnail_url;
      if (data.title && $("#collab-title").dataset.userEdited !== "1") $("#collab-title").value = data.title;
      if (data.partner && $("#collab-partner").dataset.userEdited !== "1") $("#collab-partner").value = data.partner;
    } catch (error) {
      if (sequence !== previewSequence) return;
      $("#collab-preview-image").removeAttribute("src");
      $("#collab-preview-title").textContent = "";
      $("#collab-preview-author").textContent = "";
      $("#collab-preview-status").textContent = `تعذر فحص الرابط تلقائيًا: ${error.message} — أضف الغلاف يدويًا إذا كان الرابط مدعومًا.`;
    }
  }
  collabForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = formObject(collabForm);
    data.tags = String(data.tags || "").split(",").map(x => x.trim()).filter(Boolean);
    data.sort_order = Number(data.sort_order || 0);
    if (!data.thumbnail_url) return showMessage("collab-message", "لا يمكن إرسال طلب بدون صورة غلاف.", true);
    try {
      const result = await requestApi("v1/admin/collaborations", { method: "POST", body: JSON.stringify(data) });
      showMessage("collab-message", result.pending ? `تم إرسال طلب الإضافة للموافقة (${result.request_id}).` : "تم تحديث التعاون.");
      await refreshCollaborations();
      resetCollabForm();
      if (fullAccess) await refreshApprovalRequests();
    } catch (error) { showMessage("collab-message", error.message, true); }
  });

  async function refreshCollaborations() {
    if (!collabRows) return;
    try {
      const { items = [] } = await requestApi("v1/admin/collaborations");
      collabRows.replaceChildren();
      if (!items.length) {
        const tr = document.createElement("tr"); tr.innerHTML = '<td colspan="5" class="empty-cell">لا توجد تعاونات في قاعدة البيانات بعد.</td>'; collabRows.append(tr); return;
      }
      items.forEach(item => {
        const tr = document.createElement("tr");
        const id = text(item.id); tr.dataset.id = id;
        const platform = text(item.platform || "youtube");
        tr.innerHTML = `<td><b>${escapeHtml(item.title)}</b><small>${escapeHtml(item.video_url || item.youtube_url || item.video_id)}</small></td><td>${escapeHtml(platform)}</td><td>${escapeHtml(item.partner)}</td><td>${item.published ? "منشور" : "مخفي"} · #${Number(item.sort_order || 0)}</td><td></td>`;
        const actions = $("td:last-child", tr);
        if (fullAccess) {
          const edit = document.createElement("button"); edit.type = "button"; edit.className = "tiny-button"; edit.textContent = "تعديل";
          edit.addEventListener("click", () => {
            $("#collab-id").value = id; $("#collab-url").value = item.video_url || item.youtube_url || "";
            $("#collab-thumbnail").value = item.thumbnail_url || ""; $("#collab-title").value = item.title || "";
            $("#collab-title").dataset.userEdited = "1"; $("#collab-partner").value = item.partner || "";
            $("#collab-partner").dataset.userEdited = "1"; $("#collab-category").value = item.category || "Other";
            $("#collab-date").value = item.date || ""; $("#collab-role").value = item.role || "";
            $("#collab-order").value = Number(item.sort_order || 0); $("#collab-description").value = item.description || "";
            $("#collab-tags").value = Array.isArray(item.tags) ? item.tags.join(", ") : "";
            $("#collab-submit").textContent = "حفظ التعديلات"; showPage("collaborations");
          });
          actions.append(edit);
          const visibility = document.createElement("button"); visibility.type = "button"; visibility.className = "tiny-button"; visibility.textContent = item.published ? "إخفاء من الموقع" : "إظهار على الموقع";
          visibility.addEventListener("click", async () => {
            try { await requestApi(`v1/admin/collaborations/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify({ published: !item.published, sort_order: item.sort_order || 0 }) }); await refreshCollaborations(); }
            catch (error) { showMessage("collab-message", error.message, true); }
          });
          actions.append(visibility);
        }
        const del = document.createElement("button"); del.type = "button"; del.className = "tiny-button danger"; del.textContent = "طلب حذف";
        del.addEventListener("click", async () => {
          if (!confirm("سيتم إرسال طلب حذف للموافقة، ولن يُحذف الفيديو الآن. هل تريد المتابعة؟")) return;
          try {
            const result = await requestApi(`v1/admin/collaborations/${encodeURIComponent(id)}`, { method: "DELETE", body: JSON.stringify({}) });
            showMessage("collab-message", `تم إرسال طلب الحذف للموافقة (${result.request_id || ""}).`);
            if (fullAccess) await refreshApprovalRequests();
          } catch (error) { showMessage("collab-message", error.message, true); }
        });
        actions.append(del); collabRows.append(tr);
      });
    } catch (error) { showMessage("collab-message", error.message, true); }
  }

  // Museum images are committed to the website repository through the Worker and indexed in D1.
  const museumForm = $("#museum-form");
  museumForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const file = $("#museum-file").files[0];
    if (!file) return showMessage("museum-message", "اختر صورة أولًا.", true);
    if (file.size > 4 * 1024 * 1024) return showMessage("museum-message", "الحد الأقصى لحجم الصورة 4MB.", true);
    const data = new FormData(museumForm);
    data.set("rights_confirmed", $("#museum-rights-confirmed").checked ? "yes" : "no");
    try {
      await requestApi("v1/admin/museum-images", { method: "POST", body: data });
      showMessage("museum-message", "تم رفع الصورة ونشرها مباشرة في Secret Museum.");
      museumForm.reset();
      $("#museum-license").value = "Permission granted";
      await refreshMuseum();
    } catch (error) { showMessage("museum-message", error.message, true); }
  });

  async function refreshMuseum() {
    const grid = $("#museum-items");
    if (!grid) return;
    try {
      const { items = [] } = await requestApi("v1/admin/museum-images");
      grid.replaceChildren();
      if (!items.length) { grid.textContent = "المتحف لا يحتوي على صور حتى الآن."; grid.className = "empty-cell"; return; }
      grid.className = "museum-admin-grid";
      items.forEach(item => {
        const card = document.createElement("article"); card.className = "museum-admin-card"; card.dataset.id = item.id;
        const img = document.createElement("img"); img.src = item.src; img.alt = item.title || "Museum image";
        const info = document.createElement("div");
        const title = document.createElement("b"); title.textContent = item.title || "Untitled";
        const artist = document.createElement("small"); artist.textContent = item.artist || "بدون اسم فنان";
        const status = document.createElement("span"); status.textContent = item.published ? "منشورة" : "مخفية";
        info.append(title, artist, status);
        if (fullAccess) {
          const actions = document.createElement("div"); actions.className = "card-actions";
          const toggle = document.createElement("button"); toggle.className = "tiny-button"; toggle.textContent = item.published ? "إخفاء" : "نشر";
          toggle.addEventListener("click", async () => {
            try { await requestApi(`v1/admin/museum-images/${encodeURIComponent(item.id)}`, { method: "PATCH", body: JSON.stringify({ title: item.title || "", artist: item.artist || "", attribution: item.attribution || "", source_url: item.source_url || "", rights_note: item.rights_note || "", license_name: item.license || "", published: !item.published }) }); await refreshMuseum(); }
            catch (error) { showMessage("museum-message", error.message, true); }
          });
          const edit = document.createElement("button"); edit.className = "tiny-button"; edit.textContent = "تعديل البيانات";
          edit.addEventListener("click", async () => {
            const titleValue = prompt("عنوان الصورة", item.title || ""); if (titleValue === null) return;
            const artistValue = prompt("اسم الفنان", item.artist || ""); if (artistValue === null) return;
            const attributionValue = prompt("بيانات النسبة لصاحب العمل", item.attribution || ""); if (attributionValue === null) return;
            const sourceValue = prompt("رابط المصدر (يمكن تركه فارغًا)", item.source_url || ""); if (sourceValue === null) return;
            const licenseValue = prompt("الترخيص / الإذن", item.license || "Permission granted"); if (licenseValue === null) return;
            try { await requestApi(`v1/admin/museum-images/${encodeURIComponent(item.id)}`, { method: "PATCH", body: JSON.stringify({ ...item, title: titleValue, artist: artistValue, attribution: attributionValue, source_url: sourceValue, license_name: licenseValue, published: item.published }) }); await refreshMuseum(); }
            catch (error) { showMessage("museum-message", error.message, true); }
          });
          const del = document.createElement("button"); del.className = "tiny-button danger"; del.textContent = "حذف";
          del.addEventListener("click", async () => {
            if (!confirm("هل تريد حذف الصورة من المتحف؟")) return;
            try { await requestApi(`v1/admin/museum-images/${encodeURIComponent(item.id)}`, { method: "DELETE", body: JSON.stringify({}) }); await refreshMuseum(); }
            catch (error) { showMessage("museum-message", error.message, true); }
          });
          actions.append(edit, toggle, del); info.append(actions);
        }
        card.append(img, info); grid.append(card);
      });
    } catch (error) { showMessage("museum-message", error.message, true); }
  }

  // Event control is available to Full Access roles only.
  const eventList = $("#event-list");
  async function refreshEvents(selectId = selectedEvent?.id) {
    if (!eventList) return;
    try {
      const { items = [] } = await requestApi("v1/admin/events");
      eventList.replaceChildren();
      if (!items.length) { eventList.textContent = "لا توجد إيفنتات."; selectedEvent = null; renderSelectedEvent(); return; }
      items.forEach(item => {
        const button = document.createElement("button"); button.className = "event-picker"; button.dataset.eventId = item.id;
        const name = document.createElement("b"); name.textContent = item.title;
        const status = document.createElement("small"); status.textContent = item.status;
        button.append(name, status); button.addEventListener("click", () => { selectedEvent = item; renderSelectedEvent(); }); eventList.append(button);
      });
      selectedEvent = items.find(x => x.id === selectId) || items[0];
      renderSelectedEvent();
    } catch (error) { eventList.textContent = error.message; }
  }

  function renderSelectedEvent() {
    const event = selectedEvent;
    $("#selected-event-title") && ($("#selected-event-title").textContent = event?.title || "اختر إيفنت");
    $("#selected-event-status") && ($("#selected-event-status").textContent = event?.status || "—");
    $("#selected-event-id") && ($("#selected-event-id").textContent = event?.id || "");
    const participants = $("#participant-list");
    if (participants) {
      participants.replaceChildren();
      (event?.participants || []).forEach(person => {
        const row = document.createElement("div"); row.className = "participant-row";
        const info = document.createElement("span"); info.textContent = `${person.display_name} · ${person.vote_count} أصوات · ${person.average_rating ?? "—"}/10`;
        const current = document.createElement("small"); current.textContent = person.is_current ? "العرض الحالي" : person.status;
        const select = document.createElement("button"); select.className = "tiny-button"; select.textContent = "عرض الآن"; select.disabled = person.is_current;
        select.addEventListener("click", () => eventAction("show_participant", person.id));
        row.append(info, current, select); participants.append(row);
      });
      if (!event?.participants?.length) participants.textContent = "أضف المشاركين لبدء الإيفنت.";
    }
    const overlayUrl = event ? `${location.origin}/control/events/overlay/${encodeURIComponent(event.id)}` : "";
    $("#overlay-url") && ($("#overlay-url").textContent = overlayUrl || "اختر الإيفنت لعرض الرابط");
    $$(".event-picker").forEach(button => button.classList.toggle("active", button.dataset.eventId === event?.id));
    const openVote = $("[data-event-action='open_vote']");
    if (openVote) openVote.textContent = `فتح التقييم · ${event?.vote_seconds || 16}s`;
  }

  async function eventAction(action, participantId = null) {
    if (!selectedEvent) return;
    try {
      await requestApi(`v1/admin/events/${encodeURIComponent(selectedEvent.id)}/action`, {
        method: "POST", body: JSON.stringify({ action, participant_id: participantId, seconds: selectedEvent.vote_seconds || 16 })
      });
      await refreshEvents(selectedEvent.id);
    } catch (error) { alert(error.message); }
  }

  $("#event-create-form")?.addEventListener("submit", async event => {
    event.preventDefault();
    const data = formObject(event.currentTarget); data.vote_seconds = Number(data.vote_seconds || 16);
    try {
      const result = await requestApi("v1/admin/events", { method: "POST", body: JSON.stringify(data) });
      showMessage("event-create-message", "تم إنشاء الإيفنت."); await refreshEvents(result.id); event.currentTarget.reset();
    } catch (error) { showMessage("event-create-message", error.message, true); }
  });

  $("#participant-form")?.addEventListener("submit", async event => {
    event.preventDefault(); if (!selectedEvent) return alert("اختر إيفنت أولًا.");
    const data = formObject(event.currentTarget);
    try {
      await requestApi(`v1/admin/events/${encodeURIComponent(selectedEvent.id)}/participants`, { method: "POST", body: JSON.stringify(data) });
      event.currentTarget.reset(); await refreshEvents(selectedEvent.id);
    } catch (error) { alert(error.message); }
  });
  $$("[data-event-action]").forEach(button => button.addEventListener("click", () => eventAction(button.dataset.eventAction)));

  $("#kick-subscribe")?.addEventListener("click", async () => {
    const button = $("#kick-subscribe"); button.disabled = true; button.textContent = "جارٍ الربط…";
    try {
      const result = await fetch("/control/kick/subscribe", { method: "POST", headers: { "X-CSRF-Token": csrf }, credentials: "same-origin" }).then(async r => { const data = await r.json().catch(() => ({})); if (!r.ok) throw new Error(data.error || "Kick subscription failed"); return data; });
      alert(result.ok ? "تم طلب الاشتراك في Kick chat.message.sent." : `تعذر الاشتراك: ${result.error || "راجع إعدادات Kick"}`);
    } catch (error) { alert(error.message); }
    finally { button.disabled = false; button.textContent = "ربط Kick Chat Webhook"; }
  });

  $("#lockdown-form")?.addEventListener("submit", async event => {
    event.preventDefault();
    const form = formObject(event.currentTarget);
    const lockdown = form.lockdown === "true";
    try {
      await requestApi("v1/admin/site-settings", { method: "PUT", body: JSON.stringify({ lockdown, reason: form.reason || "" }) });
      location.reload();
    } catch (error) { alert(error.message); }
  });

  $("#copy-overlay")?.addEventListener("click", async () => {
    const value = $("#overlay-url")?.textContent || "";
    if (!value.startsWith("http")) return;
    try { await navigator.clipboard.writeText(value); $("#copy-overlay").textContent = "تم النسخ"; setTimeout(() => $("#copy-overlay").textContent = "نسخ الرابط", 1400); }
    catch (_) { alert(value); }
  });

  async function refreshApprovalRequests() {
    const list = $("#approval-list");
    if (!list || !fullAccess) return;
    try {
      const { items = [] } = await requestApi("v1/admin/collaboration-requests");
      const pending = items.filter(item => item.status === "pending");
      const count = $("#approval-count"); if (count) count.textContent = String(pending.length);
      list.replaceChildren();
      if (!pending.length) { list.innerHTML = '<div class="empty-cell">لا توجد طلبات معلقة حاليًا.</div>'; return; }
      pending.forEach(item => {
        const card = document.createElement("article"); card.className = "approval-card"; card.dataset.requestId = item.id;
        const heading = document.createElement("div"); heading.className = "approval-card-head";
        const strong = document.createElement("strong"); strong.textContent = item.action === "create" ? "طلب إضافة تعاون" : item.action === "delete" ? "طلب حذف تعاون" : "طلب تعديل تعاون";
        const badge = document.createElement("span"); badge.className = "status-chip warn"; badge.textContent = "قيد المراجعة"; heading.append(strong, badge);
        const title = document.createElement("h3"); title.textContent = item.payload?.title || item.target_id || "تعاون";
        const details = document.createElement("p"); details.textContent = `بواسطة ${item.requester_name || "مستخدم"} · ${item.requester_role || ""} · ${item.payload?.platform || ""} · ${item.created_at || ""}`;
        const actions = document.createElement("div"); actions.className = "approval-actions";
        const approve = document.createElement("button"); approve.className = "primary-button"; approve.type = "button"; approve.textContent = "موافقة وتنفيذ";
        approve.addEventListener("click", () => decideApproval(item.id, "approve", approve));
        const reject = document.createElement("button"); reject.className = "danger-button"; reject.type = "button"; reject.textContent = "رفض الطلب";
        reject.addEventListener("click", () => decideApproval(item.id, "reject", reject));
        actions.append(approve, reject); card.append(heading, title, details, actions); list.append(card);
      });
    } catch (error) { list.textContent = error.message; }
  }

  async function decideApproval(id, decision, button) {
    if (button) button.disabled = true;
    try {
      await requestApi(`v1/admin/collaboration-requests/${encodeURIComponent(id)}/${decision}`, { method: "POST", body: JSON.stringify({}) });
      await refreshApprovalRequests(); await refreshCollaborations();
    } catch (error) { alert(error.message); if (button) button.disabled = false; }
  }
  $("#refresh-approvals")?.addEventListener("click", refreshApprovalRequests);

  async function refreshTeam() {
    if (!developerOnly) return;
    try {
      const data = await requestApi("v1/admin/team-members");
      const renderRows = (container, items, revoked) => {
        if (!container) return;
        container.replaceChildren();
        if (!items.length) { container.textContent = revoked ? "لا توجد حسابات موقوفة." : "لا توجد حسابات مسجلة بعد."; return; }
        items.forEach(item => {
          const row = document.createElement("article"); row.className = "team-row";
          const info = document.createElement("div"); const name = document.createElement("b"); name.textContent = item.username || item.user_id;
          const meta = document.createElement("small"); meta.textContent = revoked ? (item.reason || "بدون سبب مسجل") : `${item.user_id} · ${item.last_role} · آخر دخول ${item.last_seen}`;
          info.append(name, meta);
          const action = document.createElement("button"); action.type = "button"; action.className = revoked ? "tiny-button" : "tiny-button danger";
          action.textContent = revoked ? "استعادة الوصول" : "إيقاف وصول الموقع";
          action.addEventListener("click", async () => {
            const reason = revoked ? "" : (prompt("سبب إيقاف الوصول (اختياري)", "") ?? null);
            if (reason === null) return;
            try { await requestApi(`v1/admin/team-members/${encodeURIComponent(item.user_id)}/${revoked ? "restore" : "revoke"}`, { method: "POST", body: JSON.stringify({ reason }) }); await refreshTeam(); }
            catch (error) { alert(error.message); }
          });
          row.append(info, action); container.append(row);
        });
      };
      renderRows($("#team-list"), data.items || [], false);
      renderRows($("#revoked-list"), data.revoked || [], true);
    } catch (error) { if ($("#team-list")) $("#team-list").textContent = error.message; }
  }

  refreshCollaborations();
  refreshMuseum();
  if (fullAccess) { refreshEvents(); refreshApprovalRequests(); }
  if (developerOnly) refreshTeam();
})();
