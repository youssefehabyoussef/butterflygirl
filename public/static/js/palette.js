(() => {
    "use strict";
    const modal = document.getElementById("palette-modal");
    const storedTheme = localStorage.getItem("bg-palette-theme") || "dreamy-violet";
    const allowedThemes = ["dreamy-violet", "rose-garden", "moonlit-ocean", "midnight-spell", "enchanted-forest", "cyber-dream"];
    const restoredTheme = allowedThemes.includes(storedTheme) ? storedTheme : "dreamy-violet";
    // Restore the same theme on every site page, not only the homepage selector.
    document.documentElement.dataset.theme = restoredTheme;
    document.body.dataset.theme = restoredTheme;
    if (!modal) {
        window.addEventListener("storage", event => {
            if (event.key === "bg-palette-theme" && allowedThemes.includes(event.newValue)) {
                document.documentElement.dataset.theme = event.newValue;
                document.body.dataset.theme = event.newValue;
            }
        });
        return;
    }

    const validThemes = ["dreamy-violet", "rose-garden", "moonlit-ocean", "midnight-spell", "enchanted-forest", "cyber-dream"];
    const labels = {
        "dreamy-violet": "Dreamy Violet",
        "rose-garden": "Rose Garden",
        "moonlit-ocean": "Moonlit Ocean",
        "midnight-spell": "Midnight Spell",
        "enchanted-forest": "Enchanted Forest",
        "cyber-dream": "Cyber Dream"
    };
    let current = localStorage.getItem("bg-palette-theme") || "dreamy-violet";
    if (!validThemes.includes(current)) current = "dreamy-violet";

    function applyTheme(name) {
        if (!validThemes.includes(name)) return;
        current = name;
        document.body.dataset.theme = name;
        document.documentElement.dataset.theme = name;
        localStorage.setItem("bg-palette-theme", name);
        modal.querySelectorAll("[data-theme-choice]").forEach(button => {
            const selected = button.dataset.themeChoice === name;
            button.classList.toggle("is-selected", selected);
            button.setAttribute("aria-pressed", String(selected));
        });
        const currentLabel = document.getElementById("palette-current");
        if (currentLabel) currentLabel.textContent = document.documentElement.lang === "ar" ? `الثيم الحالي: ${labels[name]}` : `Current: ${labels[name]}`;
    }

    function updatePaletteLanguage() {
        const isArabic = document.documentElement.lang === "ar";
        const title = document.getElementById("palette-title");
        const description = modal.querySelector(".palette-description");
        const kicker = modal.querySelector(".palette-kicker");
        const footer = modal.querySelector(".palette-footer");
        if (title) title.textContent = isArabic ? "اختاري الأجواء المناسبة" : "Choose your atmosphere";
        if (description) description.textContent = isArabic ? "ستة عوالم صغيرة، وعالم واحد لـ ButterflyGirl." : "Six little worlds, one ButterflyGirl.";
        if (kicker) kicker.textContent = isArabic ? "غرفة الألوان السرية" : "A SECRET COLOR ROOM";
        const currentLabel = document.getElementById("palette-current");
        if (currentLabel) currentLabel.textContent = isArabic ? `الثيم الحالي: ${labels[current]}` : `Current: ${labels[current]}`;
        if (footer && footer.children[1]) footer.children[1].textContent = isArabic ? "يُحفظ على هذا الجهاز" : "Saved on this device";
        modal.querySelectorAll(".palette-option").forEach(button => {
            const small = button.querySelector("small");
            if (!small) return;
            const descriptions = {
                "dreamy-violet": ["بنفسجي هادئ · الافتراضي", "Soft purple · Default"],
                "rose-garden": ["وردي ناعم · زهور", "Blush pink · Floral"],
                "moonlit-ocean": ["أزرق عميق · ضوء القمر", "Deep blue · Moonlight"],
                "midnight-spell": ["برقوقي داكن · سحر", "Dark plum · Magic"],
                "enchanted-forest": ["زمردي · غابة ساحرة", "Emerald · Enchanted"],
                "cyber-dream": ["نيون · مستقبل", "Neon · Futuristic"]
            };
            small.textContent = descriptions[button.dataset.themeChoice][isArabic ? 0 : 1];
        });
    }

    function openPalette() {
        modal.hidden = false;
        modal.setAttribute("aria-hidden", "false");
        document.body.classList.add("palette-open");
        applyTheme(current);
        updatePaletteLanguage();
        setTimeout(() => modal.querySelector("[data-theme-choice].is-selected")?.focus(), 40);
    }

    function closePalette() {
        modal.hidden = true;
        modal.setAttribute("aria-hidden", "true");
        document.body.classList.remove("palette-open");
    }

    modal.querySelectorAll("[data-theme-choice]").forEach(button => {
        button.addEventListener("click", () => applyTheme(button.dataset.themeChoice));
    });
    modal.querySelectorAll("[data-palette-close]").forEach(el => el.addEventListener("click", closePalette));
    document.addEventListener("keydown", event => {
        if (event.key === "Escape" && !modal.hidden) closePalette();
    });

    // Restore the visitor's last selected palette on every visit.
    applyTheme(current);
    updatePaletteLanguage();
    window.addEventListener("languagechange", updatePaletteLanguage);

    // Secret keyboard trigger. Ignore typing inside forms and editable elements.
    let buffer = "";
    let resetTimer;
    document.addEventListener("keydown", event => {
        const target = event.target;
        if (event.ctrlKey || event.metaKey || event.altKey ||
            (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)))) return;
        if (event.key.length !== 1 || !/[a-z]/i.test(event.key)) return;
        buffer = (buffer + event.key.toLowerCase()).slice(-7);
        clearTimeout(resetTimer);
        resetTimer = setTimeout(() => buffer = "", 1800);
        if (buffer.endsWith("palette")) {
            buffer = "";
            openPalette();
        }
    });

    window.BG_Palette = { open: openPalette, close: closePalette, set: applyTheme, current: () => current };
})();
