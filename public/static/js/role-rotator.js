(() => {
    "use strict";

    const roles = [
        "Streamer",
        "Content Creator",
        "YouTuber",
        "Tech Reviewer",
        "Kick Partner",
        "Riot Partner"
    ];

    function initRoleRotator() {
        const label = document.getElementById("hero-role-rotator");
        if (!label || label.dataset.rotatorReady === "true") return;
        label.dataset.rotatorReady = "true";

        let index = 0;
        const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const interval = reducedMotion ? 4000 : 2600;
        const fadeDuration = reducedMotion ? 0 : 420;

        window.setInterval(() => {
            label.classList.add("is-changing");
            window.setTimeout(() => {
                index = (index + 1) % roles.length;
                label.textContent = roles[index];
                label.classList.remove("is-changing");
            }, fadeDuration);
        }, interval);
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", initRoleRotator, { once: true });
    } else {
        initRoleRotator();
    }
})();
