(() => {
  "use strict";
  const form = document.getElementById("bg-egg-search-form");
  const panel = document.getElementById("bg-egg-search");
  const input = document.getElementById("bg-egg-search-input");
  const status = document.getElementById("bg-egg-search-status");
  if (!form || !panel || !input || !status) return;

  // Secret entry is intentionally scoped to its dedicated page.
  // The shared form exists in the base layout, but stays unavailable elsewhere.
  const isMobile = window.matchMedia("(max-width: 760px)").matches;
  const isEggsPage = Boolean(document.querySelector("[data-easter-eggs-page]"));

  const t = (en, ar) => document.documentElement.lang === "ar" ? ar : en;
  function updateLanguage() {
    input.placeholder = t("Enter a secret code…", "اكتب كود السر…");
    input.setAttribute("aria-label", t("Easter egg code", "كود السر"));
    const submit = form.querySelector("button[type=submit]");
    if (submit) submit.textContent = t("Discover", "اكتشف");
    document.getElementById("bg-egg-search-close")?.setAttribute("aria-label", t("Close", "إغلاق"));
  }
  updateLanguage();
  window.addEventListener("languagechange", updateLanguage);
  let hideTimer = null;
  const codes = new Map([
    ["BOMBA", "bomba"], ["BUTTERFLYGIRL", "butterflygirl"], ["KONAMI", "konami"],
    ["YOFS2005", "yofs2005"], ["HOSSAMX", "hossamx"],
  ]);

  function discoveries() {
    try { const value = JSON.parse(localStorage.getItem("bg-easter-egg-discoveries") || "[]"); return Array.isArray(value) ? value : []; }
    catch (_) { return []; }
  }
  function remember(id) {
    const value = discoveries();
    if (!value.includes(id)) value.push(id);
    localStorage.setItem("bg-easter-egg-discoveries", JSON.stringify(value));
    window.BG_EasterEggs?.discover(id);
  }
  function normalize(value) { return String(value || "").replace(/\s+/gu, "").toUpperCase(); }
  function resetTimer() { clearTimeout(hideTimer); hideTimer = setTimeout(closeSearch, 30000); }
  function openSearch() {
    panel.hidden = false; panel.classList.add("is-open"); panel.setAttribute("aria-hidden", "false");
    resetTimer(); setTimeout(() => input.focus(), 30);
  }
  function closeSearch() {
    panel.classList.remove("is-open"); panel.setAttribute("aria-hidden", "true"); clearTimeout(hideTimer);
    setTimeout(() => { if (!panel.classList.contains("is-open")) panel.hidden = true; }, 220);
  }
  function setStatus(message, isError = false) {
    status.textContent = message; status.classList.toggle("is-error", isError); status.classList.toggle("is-success", !isError);
  }
  function runEffect(id) {
    const open = window.BG_EasterEggs?.open;
    const messages = {
      bomba: { title: "BOOMBA.", message: t("A little chaos found its way into the butterfly garden.", "شوية فوضى لقوا طريقهم لحديقة الفراشات."), kicker: "ULTRA SECRET", burst: 42 },
      butterflygirl: { title: "The wings know you.", message: t("You found the ButterflyGirl secret. Stay close to the light.", "لقيت سر ButterflyGirl. خليك قريب من النور."), kicker: "BUTTERFLYGIRL", burst: 34 },
      konami: { title: "The butterfly knows the code.", message: t("Classic sequence. Purple edition.", "الـsequence الكلاسيكي، بس بالنسخة البنفسجية."), kicker: "SECRET CODE", burst: 42 },
      yofs2005: { title: "Everything is fine.", message: "Everything is fine.", kicker: "YOFS2005", burst: 28 },
      hossamx: { title: "HOSSAM X", message: t("You found the HOSSAM X secret.", "اكتشفت سر HOSSAM X."), kicker: "HOSSAM X", burst: 32 },
    };
    const config = messages[id];
    if (config && open) open(id, config);
    const modal = document.getElementById("egg-modal");
    if (modal) {
      modal.classList.remove("bg-effect-fire", "bg-effect-bomba", "bg-effect-butterfly");
      if (id === "yofs2005") modal.classList.add("bg-effect-fire");
      if (id === "bomba") modal.classList.add("bg-effect-bomba");
      if (id === "butterflygirl") modal.classList.add("bg-effect-butterfly");
    }
    if (id === "credits") startCredits();
  }
  function checkCode() {
    const code = normalize(input.value);
    if (!code) { setStatus(t("Enter a code first.", "اكتب الكود الأول."), true); return; }
    if (code === "CREDITS") {
      remember("credits"); closeSearch(); startCredits(); return;
    }
    if (code === "PALETTE") {
      closeSearch(); window.BG_Palette?.open(); return;
    }
    const id = codes.get(code);
    if (!id) { setStatus(t("That code is not correct. Try again.", "الكود ده مش صحيح. جرّب تاني."), true); return; }
    remember(id); setStatus(t("Secret discovered!", "تم اكتشاف السر!")); closeSearch(); runEffect(id);
  }
  form.addEventListener("submit", event => { event.preventDefault(); checkCode(); });
  input.addEventListener("input", resetTimer);
  panel.addEventListener("pointerdown", resetTimer);
  document.getElementById("bg-egg-search-close")?.addEventListener("click", closeSearch);
  document.addEventListener("keydown", event => {
    if (event.key === "Escape") closeSearch();
    if (isEggsPage && event.key === "/" && !event.ctrlKey && !event.metaKey && !event.altKey && !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) {
      event.preventDefault(); panel.hidden ? openSearch() : closeSearch();
    }
  });

  // Mobile discovery gestures are intentionally disabled outside the page.
  // The dedicated page provides a visible, accessible code-entry control.
  const isMobileGesture = () => isMobile && isEggsPage;
  let heroTapAt = 0, avatarTapAt = 0, gestureStage = 0, gestureTimer = null;
  let suppressBrandClickUntil = 0;

  // On the dedicated Easter Eggs page only, place the mobile form in normal
  // document flow under the page introduction. Other pages keep it hidden.
  if (isMobile && isEggsPage) {
    panel.hidden = false;
    panel.classList.add("is-open", "is-inline");
    panel.setAttribute("aria-hidden", "false");
    const anchor = document.querySelector("[data-easter-eggs-page] .eggs-hero")
      || document.querySelector("[data-easter-eggs-page]")
      || panel.parentElement;
    anchor?.insertAdjacentElement("afterend", panel);
  }

  function resetMobileGesture() {
    gestureStage = 0;
    heroTapAt = 0;
    avatarTapAt = 0;
    if (gestureTimer) window.clearTimeout(gestureTimer);
    gestureTimer = null;
  }

  function armMobileGesture() {
    gestureStage = 1;
    avatarTapAt = 0;
    if (gestureTimer) window.clearTimeout(gestureTimer);
    gestureTimer = window.setTimeout(resetMobileGesture, 7000);
  }

  const heroPortrait = document.querySelector(".channel-image");
  const navbarAvatar = document.querySelector(".nav-butterfly img");

  heroPortrait?.addEventListener("pointerup", event => {
    if (event.pointerType !== "touch" || !isMobileGesture()) return;
    event.preventDefault();
    const now = Date.now();
    if (now - heroTapAt <= 430) {
      heroTapAt = 0;
      armMobileGesture();
    } else {
      heroTapAt = now;
      if (gestureStage !== 1) resetMobileGesture();
    }
  });

  navbarAvatar?.addEventListener("pointerup", event => {
    if (event.pointerType !== "touch" || !isMobileGesture() || gestureStage !== 1) return;
    event.preventDefault();
    suppressBrandClickUntil = Date.now() + 650;
    const now = Date.now();
    if (now - avatarTapAt <= 430) {
      resetMobileGesture();
      openSearch();
    } else {
      avatarTapAt = now;
    }
  });

  document.querySelector(".nav-brand")?.addEventListener("click", event => {
    if (Date.now() < suppressBrandClickUntil) event.preventDefault();
  });

  if (!isEggsPage) {
    panel.hidden = true;
    panel.classList.remove("is-open", "is-inline");
    panel.setAttribute("aria-hidden", "true");
  }

  window.BG_EasterEggSearch = {
    getAll: () => [...discoveries()],
    discover: remember,
    open: openSearch,
    close: closeSearch,
  };

  // Five-slide Credits: four individual roles, then one group image.
  // Natural completion returns to the homepage and shows the exact requested message.
  function startCredits() {
    if (document.getElementById("bg-credits-scene")) return;

    const config = window.BG_CREDITS_CONFIG || {};
    const slides = Array.isArray(config.scenes) ? config.scenes : [];
    if (!slides.length) return;

    const scene = document.createElement("div");
    scene.id = "bg-credits-scene";
    scene.className = "credits-scene";
    scene.setAttribute("role", "dialog");
    scene.setAttribute("aria-modal", "true");
    scene.setAttribute("aria-label", "ButterflyGirl Credits");

    const skip = document.createElement("button");
    skip.type = "button";
    skip.className = "credits-skip";
    skip.textContent = t("Skip / Close", "تخطي / إغلاق");
    skip.setAttribute("aria-label", t("Skip credits", "تخطي شكر وتقدير"));

    const progress = document.createElement("div");
    progress.className = "credits-progress";
    progress.setAttribute("aria-hidden", "true");
    const progressFill = document.createElement("span");
    progress.append(progressFill);

    const audio = document.createElement("audio");
    audio.src = config.music || "/static/assets/T&B_RADIO_SONG.wav";
    audio.preload = "auto";
    audio.loop = false;

    const viewport = document.createElement("div");
    viewport.className = "credits-viewport";
    const slideHost = document.createElement("div");
    slideHost.className = "credits-slide-host";
    viewport.append(slideHost);

    const counter = document.createElement("div");
    counter.className = "credits-counter";
    counter.setAttribute("aria-live", "polite");

    scene.append(skip, progress, viewport, counter, audio);
    document.body.append(scene);
    document.body.classList.add("credits-active");

    let current = 0;
    let closed = false;
    let timer = null;
    let transitionTimer = null;

    const clearTimers = () => {
      if (timer) window.clearTimeout(timer);
      if (transitionTimer) window.clearTimeout(transitionTimer);
      timer = transitionTimer = null;
    };

    const close = () => {
      if (closed) return;
      closed = true;
      clearTimers();
      audio.pause();
      audio.currentTime = 0;
      document.removeEventListener("keydown", onKeydown);
      scene.classList.remove("is-visible");
      document.body.classList.remove("credits-active");
      window.setTimeout(() => scene.remove(), 650);
    };

    function finishCredits() {
      if (closed) return;
      try { sessionStorage.setItem("bg-credits-return-message", "1"); } catch (_) {}
      close();
      window.setTimeout(() => window.location.assign("/"), 720);
    }

    function onKeydown(event) {
      if (event.key === "Escape") close();
    }

    function addParticles() {
      const layer = document.createElement("div");
      layer.className = "credits-particles";
      for (let i = 0; i < 28; i += 1) {
        const particle = document.createElement("i");
        particle.textContent = i % 4 === 0 ? "✦" : "·";
        particle.style.setProperty("--x", `${Math.random() * 100}%`);
        particle.style.setProperty("--y", `${Math.random() * 100}%`);
        particle.style.setProperty("--wait", `${Math.random() * 420}ms`);
        layer.append(particle);
      }
      scene.append(layer);
      window.setTimeout(() => layer.remove(), 1100);
    }

    function buildSlide(data, index) {
      const card = document.createElement("article");
      const layout = data.layout || "profile";
      card.className = `credits-slide layout-${layout}`;
      card.dataset.transition = data.transition || "dark";
      if (data.type) card.dataset.slideType = data.type;

      const art = document.createElement("div");
      art.className = "credits-art";
      if (data.type === "group" && Array.isArray(data.members)) {
        const groupGrid = document.createElement("div");
        groupGrid.className = "credits-group-grid";
        data.members.forEach(member => {
          const person = document.createElement("figure");
          person.className = "credits-group-member";
          const media = document.createElement("div");
          media.className = "credits-group-media";
          const placeholder = document.createElement("span");
          placeholder.className = "credits-group-placeholder";
          placeholder.textContent = "✧";
          const image = document.createElement("img");
          image.className = "credits-group-image";
          image.src = member.image;
          image.alt = member.imageAlt || member.name || "Credits member";
          image.loading = "eager";
          image.addEventListener("load", () => media.classList.add("has-image"), { once: true });
          media.append(placeholder, image);
          const name = document.createElement("figcaption");
          name.className = "credits-group-name";
          name.textContent = member.name || "";
          const role = document.createElement("span");
          role.className = "credits-group-role";
          role.textContent = member.role || "";
          person.append(media, name, role);
          groupGrid.append(person);
        });
        art.append(groupGrid);
      } else {
        const placeholder = document.createElement("div");
        placeholder.className = "credits-art-placeholder";
        placeholder.innerHTML = '<span class="credits-placeholder-butterfly">✧</span><span class="credits-placeholder-label">ADD YOUR IMAGE</span>';
        art.append(placeholder);
        if (data.image) {
          const image = document.createElement("img");
          image.className = "credits-art-image";
          image.src = data.image;
          image.alt = data.imageAlt || data.title || "Credits artwork";
          image.loading = "eager";
          image.addEventListener("load", () => art.classList.add("has-image"), { once: true });
          image.addEventListener("error", () => art.classList.remove("has-image"), { once: true });
          art.append(image);
        }
      }

      const copy = document.createElement("div");
      copy.className = "credits-copy";
      const eyebrow = document.createElement("span");
      eyebrow.className = "credits-eyebrow";
      eyebrow.textContent = data.eyebrow || `CREDITS · ${String(index + 1).padStart(2, "0")}`;
      const title = document.createElement("h2");
      title.className = "credits-title";
      title.textContent = data.title || "";
      const subtitle = document.createElement("p");
      subtitle.className = "credits-subtitle";
      subtitle.textContent = data.subtitle || "";
      copy.append(eyebrow, title);
      if (subtitle.textContent) copy.append(subtitle);

      (data.roles || []).forEach(role => {
        const row = document.createElement("div");
        row.className = "credits-role";
        const label = document.createElement("span");
        label.className = "credits-role-label";
        label.textContent = role.label || "";
        const names = document.createElement("strong");
        names.className = "credits-role-names";
        names.textContent = role.names || "";
        row.append(label, names);
        copy.append(row);
      });

      card.append(art, copy);
      return card;
    }

    function showSlide(index) {
      if (closed) return;
      current = index;
      const data = slides[index];
      if (!data) { finishCredits(); return; }

      const previous = slideHost.firstElementChild;
      const transition = data.transition || "dark";
      scene.dataset.transition = transition;
      if (transition === "particles") addParticles();
      if (previous) {
        previous.classList.add("is-leaving");
        previous.addEventListener("transitionend", () => previous.remove(), { once: true });
        window.setTimeout(() => previous.remove(), 900);
      }

      const next = buildSlide(data, index);
      slideHost.append(next);
      counter.textContent = `${String(index + 1).padStart(2, "0")} / ${String(slides.length).padStart(2, "0")}`;
      progressFill.style.width = `${((index + 1) / slides.length) * 100}%`;
      requestAnimationFrame(() => requestAnimationFrame(() => next.classList.add("is-active")));

      const duration = Math.max(2500, Number(data.duration) || Number(config.slideDuration) || 5600);
      timer = window.setTimeout(() => {
        if (index < slides.length - 1) {
          scene.classList.add(`transition-${transition}`);
          transitionTimer = window.setTimeout(() => {
            scene.classList.remove(`transition-${transition}`);
            showSlide(index + 1);
          }, transition === "curtain" ? 720 : 520);
        } else {
          finishCredits();
        }
      }, duration);
    }

    skip.addEventListener("click", close);
    scene.addEventListener("click", event => {
      if (event.target === scene || event.target === viewport) close();
    });
    document.addEventListener("keydown", onKeydown);
    requestAnimationFrame(() => scene.classList.add("is-visible"));

    const play = audio.play();
    if (play && typeof play.catch === "function") {
      play.catch(() => {
        const hint = document.createElement("button");
        hint.type = "button";
        hint.className = "credits-play";
        hint.textContent = t("Tap to play the credits music", "اضغط لتشغيل موسيقى النهاية");
        hint.addEventListener("click", () => {
          audio.play().then(() => hint.remove()).catch(() => {});
        });
        scene.append(hint);
      });
    }

    showSlide(0);
  }

  function showCreditsReturnMessage() {
    if (document.getElementById("bg-credits-return-message")) return;
    const config = window.BG_CREDITS_CONFIG || {};
    const messageText = config.returnMessage || "";
    const overlay = document.createElement("div");
    overlay.id = "bg-credits-return-message";
    overlay.className = "credits-return-overlay";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-labelledby", "bg-credits-return-title");

    const card = document.createElement("section");
    card.className = "credits-return-card";
    const closeButton = document.createElement("button");
    closeButton.type = "button";
    closeButton.className = "credits-return-close";
    closeButton.textContent = "×";
    closeButton.setAttribute("aria-label", t("Close message", "إغلاق الرسالة"));
    const ornament = document.createElement("span");
    ornament.className = "credits-return-ornament";
    ornament.textContent = "✦ BUTTERFLY ✦";
    const title = document.createElement("h2");
    title.id = "bg-credits-return-title";
    title.textContent = t("A message is waiting for you", "هناك رسالة في انتظاركم");
    const message = document.createElement("p");
    message.className = "credits-return-text";
    message.textContent = messageText;
    card.append(closeButton, ornament, title, message);
    overlay.append(card);
    document.body.append(overlay);

    const dismiss = () => {
      overlay.classList.remove("is-visible");
      document.removeEventListener("keydown", onReturnMessageKeydown);
      window.setTimeout(() => overlay.remove(), 240);
    };
    function onReturnMessageKeydown(event) { if (event.key === "Escape") dismiss(); }
    closeButton.addEventListener("click", dismiss);
    overlay.addEventListener("click", event => { if (event.target === overlay) dismiss(); });
    document.addEventListener("keydown", onReturnMessageKeydown);
    requestAnimationFrame(() => overlay.classList.add("is-visible"));
  }

  try {
    if (sessionStorage.getItem("bg-credits-return-message") === "1" && window.location.pathname === "/") {
      sessionStorage.removeItem("bg-credits-return-message");
      window.setTimeout(showCreditsReturnMessage, 500);
    }
  } catch (_) {}
})();
