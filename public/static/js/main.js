(() => {
    "use strict";

    const year = document.getElementById("year");
    if (year) year.textContent = new Date().getFullYear();

    const shell = document.querySelector(".site-shell");
    if (shell) shell.classList.add("page-ready");

    document.querySelectorAll('a[href^="#"]').forEach(link => {
        link.addEventListener("click", (event) => {
            const href = link.getAttribute("href");
            if (!href || href === "#") return;
            const target = document.querySelector(href);
            if (target) {
                event.preventDefault();
                target.scrollIntoView({ behavior: "smooth", block: "start" });
            }
        });
    });

    const sections = [...document.querySelectorAll("main > section[id]")];
    const navLinks = [...document.querySelectorAll(".nav-links a")];

    if ("IntersectionObserver" in window && sections.length && navLinks.length) {
        const observer = new IntersectionObserver(entries => {
            entries.forEach(entry => {
                if (!entry.isIntersecting) return;
                navLinks.forEach(link => link.classList.toggle(
                    "active",
                    link.getAttribute("href") === `#${entry.target.id}`
                ));
            });
        }, { rootMargin: "-35% 0px -55% 0px", threshold: 0 });

        sections.forEach(section => observer.observe(section));
    }

    // Reveal-on-scroll: elements marked .reveal fade/rise into place the
    // first time they cross into view (see components.css for the CSS side).
    const revealTargets = [...document.querySelectorAll(".reveal")];

    if ("IntersectionObserver" in window && revealTargets.length) {
        const revealObserver = new IntersectionObserver((entries, obs) => {
            entries.forEach(entry => {
                if (!entry.isIntersecting) return;
                entry.target.classList.add("is-visible");
                obs.unobserve(entry.target);
            });
        }, { threshold: 0.15, rootMargin: "0px 0px -8% 0px" });

        revealTargets.forEach(target => revealObserver.observe(target));
    } else {
        revealTargets.forEach(target => target.classList.add("is-visible"));
    }
})();
