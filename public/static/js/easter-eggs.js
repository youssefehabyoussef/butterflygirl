(() => {
    "use strict";

    const modal = document.getElementById("egg-modal");
    const title = document.getElementById("egg-title");
    const message = document.getElementById("egg-message");
    const kicker = document.getElementById("egg-kicker");
    const media = document.getElementById("egg-media");
    const toast = document.getElementById("egg-toast");
    const toastText = document.getElementById("egg-toast-text");
    const trail = document.getElementById("egg-butterfly-trail");

    const isEggsPage = Boolean(document.querySelector("[data-easter-eggs-page]"));
    const priorVisits = Number(localStorage.getItem("bg-egg-visits") || 0);
    function readDiscoveries() {
        try {
            const value = JSON.parse(localStorage.getItem("bg-egg-discovered") || "[]");
            return Array.isArray(value) ? value : [];
        } catch (_) {
            return [];
        }
    }
    const state = {
        clicks: {},
        keyBuffer: "",
        langClicks: 0,
        visits: isEggsPage ? priorVisits + 1 : priorVisits,
        discovered: readDiscoveries()
    };

    // Count visits to the dedicated discovery page only, not ordinary site views.
    if (isEggsPage) localStorage.setItem("bg-egg-visits", String(state.visits));

    const t = (en, ar) => document.documentElement.lang === "ar" ? ar : en;

    function remember(id) {
        if (!state.discovered.includes(id)) {
            state.discovered.push(id);
            localStorage.setItem("bg-egg-discovered", JSON.stringify(state.discovered));
        }
    }

    function discovered(id) {
        return state.discovered.includes(id);
    }

    function burst(count = 18) {
        if (!trail) return;
        for (let i = 0; i < count; i++) {
            const b = document.createElement("span");
            b.className = "egg-mini-butterfly";
            b.textContent = Math.random() > .5 ? "🦋" : "✦";
            b.style.left = `${45 + Math.random() * 10}%`;
            b.style.top = `${42 + Math.random() * 16}%`;
            b.style.setProperty("--dx", `${(Math.random() - .5) * 80}vw`);
            b.style.setProperty("--dy", `${(Math.random() - .5) * 70}vh`);
            b.style.setProperty("--rot", `${(Math.random() - .5) * 100}deg`);
            b.style.animationDelay = `${Math.random() * .15}s`;
            trail.appendChild(b);
            setTimeout(() => b.remove(), 1800);
        }
    }

    function showToast(text) {
        if (!toast) return;
        toastText.textContent = text;
        toast.hidden = false;
        clearTimeout(showToast.timer);
        showToast.timer = setTimeout(() => toast.hidden = true, 2600);
    }

    function openEgg(id, options = {}) {
        if (!modal) return;

        remember(id);
        document.body.classList.add("egg-secret-active");
        kicker.textContent = options.kicker || t("SECRET DISCOVERED", "تم اكتشاف سر");
        title.textContent = options.title || "You found a butterfly.";
        message.textContent = options.message || "There is a little more hidden around here.";
        media.hidden = true;
        media.innerHTML = "";

        if (options.media) {
            media.hidden = false;
            media.innerHTML = options.media;
        }

        modal.hidden = false;
        modal.setAttribute("aria-hidden", "false");
        burst(options.burst || 18);

        setTimeout(() => document.querySelector(".egg-close")?.focus(), 30);
    }

    function closeEgg() {
        if (!modal) return;
        modal.hidden = true;
        modal.setAttribute("aria-hidden", "true");
        document.body.classList.remove("egg-secret-active");
    }

    document.querySelectorAll("[data-egg-close]").forEach(el => {
        el.addEventListener("click", closeEgg);
    });

    if (isEggsPage) document.addEventListener("keydown", event => {
        if (event.key === "Escape") closeEgg();
        // Codes are entered through the unified search field; never run legacy
        // keyboard-word triggers while the user is typing into that field.
        if (event.target && event.target.closest && event.target.closest("#bg-egg-search")) return;

        // Keep a rolling keyboard buffer for word/sequence secrets.
        if (event.key.length === 1) {
            state.keyBuffer = (state.keyBuffer + event.key.toLowerCase()).slice(-24);

            if (state.keyBuffer.includes("butterfly")) {
                state.keyBuffer = "";
                openEgg("butterfly-word", {
                    title: "The wings heard you.",
                    message: t(
                        "You typed the right word. That was intentional.",
                        "كتبت الكلمة الصح. وده كان مقصود."
                    ),
                    kicker: "BUTTERFLY",
                    burst: 24
                });
            }

            if (state.keyBuffer.includes("forest")) {
                state.keyBuffer = "";
                openEgg("forest", {
                    title: t("A little forest memory.", "ذكرى صغيرة من الغابة."),
                    message: t(
                        "A hidden song from the forest.",
                        "أغنية مخفية من الغابة."
                    ),
                    kicker: "FOREST SECRET",
                    media: `<audio src="/static/assets/T&B_RADIO_SONG.wav" controls preload="metadata"></audio>`,
                    burst: 30
                });
            }

            if (state.keyBuffer.includes("song")) {
                state.keyBuffer = "";
                openEgg("forest-song", {
                    title: t("Hidden song.", "الأغنية المخفية."),
                    message: t(
                        "You found the music room.",
                        "لقيت غرفة الموسيقى."
                    ),
                    kicker: "MUSIC SECRET",
                    media: `<audio src="/static/assets/T&B_RADIO_SONG.wav" controls preload="metadata"></audio>`,
                    burst: 28
                });
            }

            if (state.keyBuffer.includes("bomba")) {
                state.keyBuffer = "";
                openEgg("bomba", {
                    title: "BOOMBA.",
                    message: t(
                        "Okay. You definitely found the weird one.",
                        "تمام. أنت لقيت السر الغريب فعلًا."
                    ),
                    kicker: "ULTRA SECRET",
                    burst: 36
                });
            }
        }

        // Konami-style sequence.
        if (event.key === "ArrowUp" || event.key === "ArrowDown" ||
            event.key === "ArrowLeft" || event.key === "ArrowRight" ||
            event.key === "b" || event.key === "a") {
            window.BG_EGG_KONAMI = window.BG_EGG_KONAMI || [];
            const seq = window.BG_EGG_KONAMI;
            seq.push(event.key);
            const expected = [
                "ArrowUp","ArrowUp","ArrowDown","ArrowDown",
                "ArrowLeft","ArrowRight","ArrowLeft","ArrowRight","b","a"
            ];
            if (seq.length > expected.length) seq.shift();

            if (seq.join("|") === expected.join("|")) {
                window.BG_EGG_KONAMI = [];
                openEgg("konami", {
                    title: "The butterfly knows the code.",
                    message: t(
                        "Classic sequence. Purple edition.",
                        "الـsequence الكلاسيكي، بس بالنسخة البنفسجية."
                    ),
                    kicker: "SECRET CODE",
                    burst: 42
                });
            }
        }
    });

    // Seven-click interactive channel-image Easter Egg.
    // This intentionally does NOT open a modal: the butterfly physically
    // crosses the page, reacts to the user, says "enough", then leaves.
    const channelImage = isEggsPage ? document.querySelector(".channel-image") : null;
    if (channelImage) {
        let channelEggRunning = false;
        let channelResetTimer;

        function channelReaction() {
            if (channelEggRunning) return;
            channelEggRunning = true;

            const stage = document.createElement("div");
            stage.className = "channel-egg-stage";
            stage.setAttribute("aria-hidden", "true");

            const butterfly = document.createElement("div");
            butterfly.className = "channel-egg-butterfly";
            butterfly.innerHTML = `
                <span class="channel-egg-butterfly-inner">
                    <span class="channel-egg-wing wing-left">◜</span>
                    <span class="channel-egg-body">●</span>
                    <span class="channel-egg-wing wing-right">◝</span>
                </span>
            `;

            const speech = document.createElement("div");
            speech.className = "channel-egg-speech";
            speech.textContent = t("Okay, enough! 🦋", "خلاص بقى! 😂🦋");

            stage.appendChild(butterfly);
            stage.appendChild(speech);
            document.body.appendChild(stage);

            // Small pre-reaction: make the image feel like it noticed the clicks.
            channelImage.classList.add("channel-egg-shake");

            // Enter from the left edge -> center -> speech -> return left.
            requestAnimationFrame(() => stage.classList.add("channel-egg-enter"));

            // A small sparkle puff right as she lands in the center.
            setTimeout(() => burst(10), 1100);

            setTimeout(() => {
                speech.classList.add("channel-egg-speech-show");
            }, 1250);

            // A second, smaller puff as she takes off again.
            setTimeout(() => burst(8), 2700);

            setTimeout(() => {
                stage.classList.remove("channel-egg-enter");
                stage.classList.add("channel-egg-exit");
                speech.classList.remove("channel-egg-speech-show");
            }, 2750);

            setTimeout(() => {
                stage.remove();
                channelImage.classList.remove("channel-egg-shake");
                channelEggRunning = false;
            }, 3750);
        }

        channelImage.addEventListener("click", event => {
            event.preventDefault();
            if (channelEggRunning) return;

            state.clicks.channel = (state.clicks.channel || 0) + 1;

            // 4-6 clicks get subtle feedback without interrupting the page.
            if (state.clicks.channel >= 4 && state.clicks.channel < 7) {
                channelImage.classList.remove("channel-egg-pulse");
                void channelImage.offsetWidth;
                channelImage.classList.add("channel-egg-pulse");
            }

            if (state.clicks.channel === 6) {
                showToast(t("One more...", "واحدة كمان..."));
            }

            if (state.clicks.channel >= 7) {
                state.clicks.channel = 0;
                clearTimeout(channelResetTimer);
                channelReaction();
            }

            clearTimeout(channelResetTimer);
            channelResetTimer = setTimeout(() => {
                state.clicks.channel = 0;
            }, 3000);
        });
    }

    // Five clicks on the BUTTERFLY floating pill.
    if (isEggsPage) document.querySelectorAll(".floating-pill").forEach(pill => {
        if (pill.textContent.trim().toLowerCase() !== "butterfly") return;
        pill.addEventListener("click", event => {
            event.preventDefault();
            state.clicks.pill = (state.clicks.pill || 0) + 1;
            if (state.clicks.pill === 5) {
                state.clicks.pill = 0;
                openEgg("floating-pill", {
                    title: "One more butterfly.",
                    message: t(
                        "That little label was not as decorative as it looked.",
                        "الـlabel الصغيرة دي ماكانتـش مجرد ديكور."
                    ),
                    kicker: "HIDDEN WING",
                    burst: 16
                });
            }
        });
    });

    // About butterfly: hold for 2.5 seconds.
    const aboutButterfly = isEggsPage ? document.querySelector(".about-butterfly") : null;
    let holdTimer;
    if (aboutButterfly) {
        const start = () => {
            holdTimer = setTimeout(() => {
                openEgg("hold-butterfly", {
                    title: "You stayed.",
                    message: t(
                        "Most people scroll past this little butterfly.",
                        "معظم الناس بتعدي من عند الفراشة دي."
                    ),
                    kicker: "SECRET GARDEN",
                    burst: 20
                });
            }, 2500);
        };
        const cancel = () => clearTimeout(holdTimer);
        aboutButterfly.addEventListener("pointerdown", start);
        ["pointerup","pointerleave","pointercancel"].forEach(e => aboutButterfly.addEventListener(e, cancel));
    }

    // Five language-toggle clicks in quick succession.
    const lang = isEggsPage ? document.getElementById("lang-toggle") : null;
    if (lang) {
        let langTimer;
        lang.addEventListener("click", () => {
            state.langClicks++;
            clearTimeout(langTimer);
            langTimer = setTimeout(() => state.langClicks = 0, 2200);
            if (state.langClicks >= 5) {
                state.langClicks = 0;
                openEgg("language", {
                    title: t("Lost in translation.", "ضاعت في الترجمة."),
                    message: t(
                        "You changed languages five times. The butterflies noticed.",
                        "غيرت اللغة خمس مرات. الفراشات أخدت بالها."
                    ),
                    kicker: "BILINGUAL WING",
                    burst: 18
                });
            }
        });
    }

    // Visit milestone secrets.
    if (isEggsPage && state.visits === 3) {
        setTimeout(() => openEgg("visit-three", {
            title: t("You came back.", "رجعت تاني."),
            message: t(
                "Three visits. We were starting to wonder.",
                "ثلاث زيارات. بدأنا نشك إنك بتدور على حاجة."
            ),
            kicker: "VISITOR SECRET",
            burst: 12
        }), 900);
    }

    // Hidden hash routes. They do not navigate anywhere.
    const hash = isEggsPage ? location.hash.toLowerCase() : "";
    if (hash === "#wings") {
        setTimeout(() => openEgg("hash-wings", {
            title: "The wings are listening.",
            message: t("You found a hidden route.", "لقيت طريق مخفي."),
            kicker: "HIDDEN ROUTE",
            burst: 28
        }), 500);
    }

    if (hash === "#bomba") {
        setTimeout(() => openEgg("hash-bomba", {
            title: "BOOMBA.",
            message: t("You knew where to look.", "أنت كنت عارف تدور فين."),
            kicker: "ULTRA SECRET",
            burst: 36
        }), 500);
    }

    // Public helper for future eggs and the future forest recording.
    window.BG_EasterEggs = {
        open: openEgg,
        close: closeEgg,
        discover: remember,
        discovered: () => [...state.discovered],
        visits: () => state.visits,
        showForestMedia: (url, type = "video") => {
            openEgg("forest-media", {
                title: t("Forest song.", "أغنية الغابة."),
                message: t(
                    "A tiny hidden memory from the forest.",
                    "ذكرى صغيرة مخبأة من الغابة."
                ),
                kicker: "FOREST SECRET",
                media: type === "image"
                    ? `<img src="${String(url).replace(/"/g, "&quot;")}" alt="Forest memory">`
                    : `<video src="${String(url).replace(/"/g, "&quot;")}" controls playsinline></video>`,
                burst: 34
            });
        }
    };
})();
