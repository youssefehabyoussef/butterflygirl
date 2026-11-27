(() => {
    "use strict";

    const endpoint = "/api/v1/status";
    const params = new URLSearchParams(window.location.search);
    const allowedTests = ["offline", "twitch", "kick", "youtube", "tiktok", "multi", "vods"];
    const requestedTest = params.get("test");
    const statusEndpoint = allowedTests.includes(requestedTest)
        ? `${endpoint}?test=${encodeURIComponent(requestedTest)}`
        : endpoint;

    const els = {
        navDot: document.getElementById("nav-status-dot"),
        navText: document.getElementById("nav-status-text"),
        heroLabel: document.getElementById("hero-live-label"),
        heroPlatform: document.getElementById("hero-platform"),
        title: document.getElementById("stream-status-title"),
        description: document.getElementById("stream-status-description"),
        platform: document.getElementById("status-platform"),
        action: document.getElementById("status-action"),
        icon: document.getElementById("status-icon"),
        watch: document.getElementById("watch-live-btn"),
        watchLabel: document.getElementById("watch-live-label"),
        liveDetails: document.getElementById("live-details"),
        streamTitle: document.getElementById("live-title"),
        category: document.getElementById("live-category"),
        viewers: document.getElementById("live-viewers"),
        recentPanel: document.getElementById("recent-panel"),
        recentList: document.getElementById("recent-list"),
        streamExtra: document.getElementById("stream-extra")
    };

    if (!els.title) return;

    const nicePlatform = (value) => {
        const map = {
            twitch: "Twitch",
            kick: "Kick",
            youtube: "YouTube",
            tiktok: "TikTok",
            youtube_vods: "YouTube VODs"
        };
        return map[value] || String(value || "Unknown");
    };

    const reduceMotion = window.matchMedia &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // Counts the viewer number up/down from whatever it last showed instead
    // of just snapping to the new value, so the live card feels alive.
    function animateViewerCount(el, toValue, label) {
        const from = Number(el.dataset.rawValue) || 0;
        const to = Number(toValue) || 0;
        el.dataset.rawValue = String(to);

        if (reduceMotion || from === to) {
            el.textContent = label(to);
            return;
        }

        const duration = 600;
        const start = performance.now();

        function step(now) {
            const progress = Math.min(1, (now - start) / duration);
            const eased = 1 - Math.pow(1 - progress, 3);
            const current = Math.round(from + (to - from) * eased);
            el.textContent = label(current);
            if (progress < 1) requestAnimationFrame(step);
        }

        requestAnimationFrame(step);
    }

    const escapeHtml = (value) => String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");

    const getLivePlatforms = (data) =>
        Array.isArray(data.platforms)
            ? data.platforms.filter(platform => platform && platform.is_live)
            : [];

    function renderRecentVods(data) {
        const vods = Array.isArray(data.recent_vods) ? data.recent_vods : [];

        if (!els.recentPanel || !els.recentList) return;

        if (!vods.length) {
            els.recentPanel.hidden = true;
            els.recentList.innerHTML = "";
        } else {
            els.recentPanel.hidden = false;
            els.recentList.innerHTML = vods.slice(0, 6).map(item => `
                <a class="recent-item" href="${escapeHtml(item.url || "#")}" target="_blank" rel="noopener">
                    <span class="recent-thumb">▶</span>
                    <span>
                        <strong>${escapeHtml(item.title || "Previous stream")}</strong>
                        <small>${escapeHtml(nicePlatform(item.platform))} · ${escapeHtml(item.date || "")}</small>
                    </span>
                    <b>↗</b>
                </a>
            `).join("");
        }

        if (els.streamExtra) {
            els.streamExtra.hidden = !vods.length;
        }
    }

    function render(data) {
        const livePlatforms = getLivePlatforms(data);
        const live = livePlatforms.length > 0;
        const isArabic = document.documentElement.dir === "rtl";
        const t = window.BG?.t || ((key) => key);

        // Pick the live stream with the largest known concurrent audience.
        // If viewer counts tie, the stream with the earliest start time wins.
        const withViewerCounts = livePlatforms.filter(p =>
            Number.isFinite(Number(p.viewer_count)) && p.viewer_count !== null &&
            p.viewer_count !== ""
        );
        const rankingPool = withViewerCounts.length ? withViewerCounts : livePlatforms;
        const detailSource = [...rankingPool].sort((a, b) => {
            const viewersA = Number.isFinite(Number(a.viewer_count)) ? Number(a.viewer_count) : -1;
            const viewersB = Number.isFinite(Number(b.viewer_count)) ? Number(b.viewer_count) : -1;
            if (withViewerCounts.length && viewersA !== viewersB) return viewersB - viewersA;
            const timeA = Date.parse(a.started_at || "") || Number.MAX_SAFE_INTEGER;
            const timeB = Date.parse(b.started_at || "") || Number.MAX_SAFE_INTEGER;
            return timeA - timeB;
        })[0] || null;
        const platformText = detailSource ? nicePlatform(detailSource.name) : "";

        // Navbar status reflects the aggregate state, not a single platform.
        els.navDot?.classList.toggle("live", live);
        if (els.navText) {
            els.navText.textContent = live
                ? (isArabic ? "مباشر الآن" : "Live now")
                : (isArabic ? "غير مباشر" : "Offline");
        }

        // Hero keeps the original compact design but can show multiple platforms.
        if (els.heroLabel) {
            els.heroLabel.textContent = live
                ? (isArabic ? "مباشر الآن" : "LIVE NOW")
                : "OFFLINE";
        }

        if (els.heroPlatform) {
            els.heroPlatform.textContent = live ? platformText : "—";
        }

        els.title.textContent = live
            ? t("status.liveTitle")
            : t("status.offlineTitle");

        els.description.textContent = live
            ? t("status.liveDescription", { platform: platformText })
            : t("status.offlineDescription");

        // One chip per platform: live / offline / not tracked / unknown.
        const allPlatforms = Array.isArray(data.platforms) ? data.platforms : [];
        const stateOf = (p) => p.is_live ? "live"
            : p.error ? "unknown"
            : p.configured === false ? "untracked"
            : "off";
        const stateText = {
            live: isArabic ? "مباشر الآن" : "Live now",
            off: isArabic ? "غير مباشر" : "Offline",
            untracked: isArabic ? "الحالة غير متتبعة" : "Status not tracked",
            unknown: isArabic ? "تعذر التحقق" : "Could not check"
        };

        els.platform.innerHTML = allPlatforms.length
            ? allPlatforms.map(p => {
                const state = stateOf(p);
                const external = /^https?:\/\//i.test(p.url || "");
                const href = external ? p.url : "#socials";
                const attrs = external ? ' target="_blank" rel="noopener noreferrer"' : "";
                return `
                <a class="live-platform-chip is-${state}" href="${escapeHtml(href)}"${attrs}
                   title="${escapeHtml(nicePlatform(p.name))} — ${escapeHtml(stateText[state])}">
                    <span class="chip-dot"></span>${escapeHtml(nicePlatform(p.name))}
                </a>`;
            }).join("")
            : "—";

        // Mark the matching social cards with a LIVE badge.
        document.querySelectorAll(".social-card[data-platform]").forEach(card => {
            const info = allPlatforms.find(p => p.name === card.dataset.platform);
            const isLive = Boolean(info && info.is_live);
            card.classList.toggle("is-live", isLive);
            const copy = card.querySelector(".social-copy");
            let badge = card.querySelector(".card-live");
            if (isLive && copy && !badge) {
                badge = document.createElement("em");
                badge.className = "card-live";
                copy.appendChild(badge);
            }
            if (badge) {
                if (isLive) badge.textContent = isArabic ? "● مباشر" : "● LIVE";
                else badge.remove();
            }
        });

        els.icon.textContent = live ? "●" : "✦";
        els.icon.classList.toggle("is-live", live);

        if (els.action) {
            if (live && livePlatforms.length === 1) {
                els.action.href = livePlatforms[0].url || "#streams";
                els.action.textContent = t("status.watchLive");
                els.action.style.display = "";
            } else if (live && livePlatforms.length > 1) {
                els.action.href = "#streams";
                els.action.textContent = t("status.choosePlatform");
                els.action.style.display = "";
            } else {
                const preferred = allPlatforms.find(p => p.name === "twitch" && /^https?:\/\//i.test(p.url || ""))
                    || allPlatforms.find(p => /^https?:\/\//i.test(p.url || ""));
                els.action.href = preferred ? preferred.url : "#streams";
                els.action.textContent = t("status.openChannel");
                els.action.style.display = "";
            }
        }

        if (els.watch) {
            els.watch.href = live ? "#streams" : "#streams";
            els.watch.classList.toggle("is-live", live);
        }

        if (els.watchLabel) {
            els.watchLabel.textContent = live ? t("hero.watchLive") : t("hero.checkLive");
        }

        // Show title, category and viewer count from the winning live platform.
        const hasDetails = live && detailSource &&
            (detailSource.title || detailSource.category || detailSource.viewer_count != null);

        if (els.liveDetails) {
            els.liveDetails.hidden = !hasDetails;
            if (hasDetails) {
                // textContent (not innerHTML): a stream title can never inject HTML.
                if (els.streamTitle) {
                    els.streamTitle.textContent = detailSource.title || "";
                    els.streamTitle.hidden = !detailSource.title;
                }
                els.category.textContent = detailSource.category
                    ? t("live.category", { value: detailSource.category })
                    : "";
                els.category.hidden = !detailSource.category;
                if (detailSource.viewer_count != null) {
                    animateViewerCount(
                        els.viewers,
                        detailSource.viewer_count,
                        (n) => t("live.viewers", { value: n.toLocaleString() })
                    );
                } else {
                    els.viewers.textContent = "";
                }
                els.viewers.hidden = detailSource.viewer_count == null;
            }
        }

        renderRecentVods(data);
    }

    async function loadStatus() {
        try {
            const response = await fetch(statusEndpoint, {
                headers: { "Accept": "application/json" },
                cache: "no-store"
            });

            if (!response.ok) throw new Error(`HTTP ${response.status}`);

            const payload = await response.json();
            render(payload.data || {});
        } catch (error) {
            console.warn("[Butterfly Status] Could not load status:", error);
            render({ is_live: false, platforms: [], recent_vods: [] });
        }
    }

    window.addEventListener("languagechange", loadStatus);
    loadStatus();

    // Re-check the live leader once per minute without requiring a page refresh.
    window.setInterval(() => {
        if (!document.hidden) loadStatus();
    }, 60_000);
})();
