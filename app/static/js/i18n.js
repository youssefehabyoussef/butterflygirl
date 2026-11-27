(() => {
    "use strict";

    const translations = {
        en: {
            "nav.home": "Home",
            "nav.socials": "Socials",
            "nav.live": "Live",
            "nav.about": "About",
            "nav.collaborations": "Collaborations",
            "nav.easterEggs": "Easter Eggs",
            "nav.museum": "Museum",
            "status.checking": "Checking",
            "hero.eyebrow": "Streamer",
            "hero.title": "A little place<br><span>for ButterflyGirl.</span>",
            "hero.description": "Streams, socials, updates, and everything you need to find ButterflyGirl — gathered in one soft purple corner of the web.",
            "hero.checkLive": "Check live status",
            "hero.watchLive": "Watch live",
            "hero.socials": "Find the socials",
            "hero.streamStatus": "stream status",
            "hero.currentPlatform": "current platform",
            "hero.online": "ONLINE",
            "hero.homeBase": "home base",
            "status.kicker": "STREAM STATUS",
            "status.platform": "PLATFORM",
            "status.openChannel": "Open channel ↗",
            "status.watchLive": "Watch live ↗",
            "status.choosePlatform": "Choose a platform ↗",
            "status.liveTitle": "ButterflyGirl is live right now",
            "status.liveDescription": "Streaming live on {platform}. Join the stream and say hello.",
            "status.offlineTitle": "ButterflyGirl is currently offline",
            "status.offlineDescription": "No active stream detected right now. Check back later for the next stream.",
            "status.failed": "Live status is temporarily unavailable.",
            "recent.kicker": "RECENT VODS",
            "recent.title": "Recent VODs.",
            "socials.kicker": "FIND BUTTERFLYGIRL",
            "socials.title": "Follow the wings.",
            "socials.description": "The places where streams, posts, videos, and community updates live.",
            "socials.youtube": "Videos & clips",
            "socials.twitch": "Live streams",
            "socials.kick": "Live streams",
            "socials.soon": "Soon",
            "socials.youtube_vods": "Recorded streams",
            "socials.tiktok": "Short-form content",
            "socials.instagram": "Photos & stories",
            "socials.discord": "Community",
            "socials.note": "More links can be added later without changing the layout.",
            "about.kicker": "ABOUT",
            "about.title": "A simple home for ButterflyGirl.",
            "about.description": "This is the starting point: one clean place for the community to find the right accounts and know where ButterflyGirl is streaming.",
            "about.point1": "✦ Social links",
            "about.point2": "✦ Live status",
            "about.point3": "✦ One simple home",
            "footer": "Made by YOFS2005 for the community",
            "live.category": "Category: {value}",
            "live.viewers": "{value} viewers",
            "recent.kicker": "RECENT VODS",
            "latest.kicker": "A LITTLE SOMETHING NEW",
            "latest.title": "Latest <span>moments.</span>",
            "latest.all": "View all collaborations ↗",
            "latest.openVideo": "Open video ↗",
            "latest.empty": "New moments are on their way — check back soon.",
            "latest.emptyLink": "Explore collaborations ↗",
            "collab.kicker": "BEYOND THE STREAM",
            "collab.title": "Collaborations<span>.</span>",
            "collab.description": "Special moments, projects, games, and brands we got to create something with.",
            "collab.countSuffix": "featured collaborations",
            "collab.all": "All",
            "collab.openDetails": "Open details",
            "collab.loadYoutube": "▶ Load YouTube video",
            "collab.openVideo": "Open this video ↗",
            "collab.emptyTitle": "The next collaboration is on its way.",
            "collab.emptyDescription": "This space is where special videos and shared projects will appear.",
            "eggs.kicker": "A LITTLE MYSTERY",
            "eggs.title": "The secret side <span>of ButterflyGirl.</span>",
            "eggs.description": "A collection of hidden moments, tiny surprises, and things waiting to be discovered. The codes stay secret — the discoveries are yours.",
            "eggs.progress": "Your discoveries",
            "eggs.openSearch": "Enter a secret code",
            "eggs.openMuseum": "Unlock the Secret Museum",
            "eggs.palette": "Open the Color Room",
            "eggs.collectionKicker": "HIDDEN IN PLAIN SIGHT",
            "eggs.collectionTitle": "Find the <span>little wonders.</span>",
            "eggs.statusFound": "Discovered",
            "eggs.statusHidden": "Still hidden",
            "eggs.name.bomba": "A little chaos",
            "eggs.hint.bomba": "A mischievous surprise is hiding in the garden.",
            "eggs.name.butterflygirl": "The ButterflyGirl secret",
            "eggs.hint.butterflygirl": "A secret connected to the wings and the name.",
            "eggs.name.konami": "The classic sequence",
            "eggs.hint.konami": "A familiar code, reimagined in purple.",
            "eggs.name.yofs2005": "Everything is fine",
            "eggs.hint.yofs2005": "A developer-flavored moment.",
            "eggs.name.hossamx": "HOSSAM X",
            "eggs.hint.hossamx": "A special key for a special guest.",
            "eggs.name.credits": "The Credits",
            "eggs.hint.credits": "Meet the people and stories behind the project.",
        },
        ar: {
            "nav.home": "الرئيسية",
            "nav.socials": "الحسابات",
            "nav.live": "البث",
            "nav.about": "عن الموقع",
            "nav.collaborations": "التعاونات",
            "nav.easterEggs": "الأسرار",
            "nav.museum": "المتحف",
            "status.checking": "جاري التحقق",
            "hero.eyebrow": "Streamer",
            "hero.title": "مساحة صغيرة<br><span>لـ ButterflyGirl.</span>",
            "hero.description": "البثوث والحسابات والتحديثات وكل ما تحتاجه للوصول إلى ButterflyGirl — في مكان واحد وبنفس الطابع البنفسجي الهادئ.",
            "hero.checkLive": "تحقق من حالة البث",
            "hero.watchLive": "شاهد البث",
            "hero.socials": "الحسابات",
            "hero.streamStatus": "حالة البث",
            "hero.currentPlatform": "المنصة الحالية",
            "hero.online": "متاح",
            "hero.homeBase": "الموقع الرسمي",
            "status.kicker": "حالة البث",
            "status.platform": "المنصة",
            "status.openChannel": "فتح القناة ↗",
            "status.watchLive": "شاهد البث ↗",
            "status.choosePlatform": "اختر منصة البث ↗",
            "status.liveTitle": "ButterflyGirl تبث الآن",
            "status.liveDescription": "البث مباشر على {platform}. انضم للبث وقل مرحبًا.",
            "status.offlineTitle": "ButterflyGirl ليست على البث حاليًا",
            "status.offlineDescription": "لا يوجد بث مباشر حاليًا. يمكنك العودة لاحقًا لمعرفة موعد البث القادم.",
            "status.failed": "حالة البث غير متاحة مؤقتًا.",
            "recent.kicker": "آخر الـVODs",
            "recent.title": "آخر الـVODs.",
            "socials.kicker": "اعثر على ButterflyGirl",
            "socials.title": "تابعها على منصاتها.",
            "socials.description": "أماكن البثوث والمنشورات والفيديوهات وتحديثات المجتمع.",
            "socials.youtube": "فيديوهات ومقاطع",
            "socials.twitch": "بثوث مباشرة",
            "socials.kick": "بثوث مباشرة",
            "socials.soon": "قريبًا",
            "socials.youtube_vods": "البثوث المسجلة",
            "socials.tiktok": "محتوى قصير",
            "socials.instagram": "صور وStories",
            "socials.discord": "المجتمع",
            "socials.note": "يمكن إضافة المزيد من الحسابات لاحقًا بدون تغيير شكل الصفحة.",
            "about.kicker": "عن الموقع",
            "about.title": "مساحة بسيطة لـ ButterflyGirl.",
            "about.description": "هذه هي البداية: مكان واحد مرتب يساعد المجتمع على الوصول للحسابات الصحيحة ومعرفة مكان البث الحالي.",
            "about.point1": "✦ الحسابات",
            "about.point2": "✦ حالة البث",
            "about.point3": "✦ مكان واحد بسيط",
            "footer": "صُنع بواسطة YOFS2005 من أجل المجتمع",
            "live.category": "التصنيف: {value}",
            "live.viewers": "{value} مشاهد",
            "recent.kicker": "آخر الـVODs",
            "latest.kicker": "شيء جديد يستحق المشاهدة",
            "latest.title": "أحدث <span>اللحظات.</span>",
            "latest.all": "عرض كل التعاونات ↗",
            "latest.openVideo": "فتح الفيديو ↗",
            "latest.empty": "هناك لحظات جديدة في الطريق — عُد قريبًا لمشاهدتها.",
            "latest.emptyLink": "استكشف التعاونات ↗",
            "collab.kicker": "ما وراء البث",
            "collab.title": "التعاونات<span>.</span>",
            "collab.description": "لحظات ومشاريع وألعاب وعلامات تجارية صنعنا معها شيئًا مميزًا.",
            "collab.countSuffix": "تعاون مميز",
            "collab.all": "الكل",
            "collab.openDetails": "عرض التفاصيل",
            "collab.loadYoutube": "▶ تشغيل فيديو YouTube",
            "collab.openVideo": "فتح الفيديو ↗",
            "collab.emptyTitle": "التعاون القادم في الطريق.",
            "collab.emptyDescription": "ستجد هنا الفيديوهات المميزة والمشاريع المشتركة.",
            "eggs.kicker": "قليل من الغموض",
            "eggs.title": "الجانب السري <span>من ButterflyGirl.</span>",
            "eggs.description": "مجموعة من اللحظات المخفية والمفاجآت الصغيرة والأشياء التي تنتظر من يكتشفها. الأكواد تظل سرية، أما الاكتشافات فهي لك.",
            "eggs.progress": "اكتشافاتك",
            "eggs.openSearch": "أدخل كودًا سريًا",
            "eggs.openMuseum": "افتح المتحف السري",
            "eggs.palette": "افتح غرفة الألوان",
            "eggs.collectionKicker": "أسرار على مرأى من الجميع",
            "eggs.collectionTitle": "اكتشف <span>العجائب الصغيرة.</span>",
            "eggs.statusFound": "تم اكتشافه",
            "eggs.statusHidden": "لا يزال مخفيًا",
            "eggs.name.bomba": "قليل من الفوضى",
            "eggs.hint.bomba": "مفاجأة مشاغبة تختبئ في الحديقة.",
            "eggs.name.butterflygirl": "سر ButterflyGirl",
            "eggs.hint.butterflygirl": "سر مرتبط بالأجنحة والاسم.",
            "eggs.name.konami": "التسلسل الكلاسيكي",
            "eggs.hint.konami": "كود مألوف، لكن بلمسة بنفسجية.",
            "eggs.name.yofs2005": "كل شيء على ما يرام",
            "eggs.hint.yofs2005": "لحظة بطابع المطوّر.",
            "eggs.name.hossamx": "HOSSAM X",
            "eggs.hint.hossamx": "مفتاح خاص لضيف مميز.",
            "eggs.name.credits": "شكر وتقدير",
            "eggs.hint.credits": "تعرّف على الأشخاص والحكايات خلف المشروع.",
        }
    };

    function getLanguage() {
        return localStorage.getItem("bg-language") || "en";
    }

    function t(key, vars = {}) {
        let value = translations[getLanguage()]?.[key] ?? translations.en[key] ?? key;
        Object.entries(vars).forEach(([name, replacement]) => {
            value = value.replace(`{${name}}`, replacement);
        });
        return value;
    }

    function applyLanguage(lang) {
        const safe = lang === "ar" ? "ar" : "en";
        localStorage.setItem("bg-language", safe);

        document.documentElement.lang = safe;
        document.documentElement.dir = safe === "ar" ? "rtl" : "ltr";
        document.documentElement.dataset.lang = safe;

        document.querySelectorAll("[data-i18n]").forEach((el) => {
            const value = t(el.dataset.i18n);
            if (value !== undefined) el.textContent = value;
        });

        document.querySelectorAll("[data-i18n-html]").forEach((el) => {
            el.innerHTML = t(el.dataset.i18nHtml);
        });

        const toggle = document.getElementById("lang-toggle");
        if (toggle) {
            toggle.setAttribute("aria-label", safe === "ar" ? "Switch to English" : "التبديل إلى العربية");
            toggle.title = safe === "ar" ? "English" : "العربية";
        }

        window.dispatchEvent(new CustomEvent("languagechange", { detail: { lang: safe } }));
    }

    window.BG = window.BG || {};
    window.BG.t = t;
    window.BG.getLanguage = getLanguage;
    window.BG.applyLanguage = applyLanguage;

    document.addEventListener("DOMContentLoaded", () => {
        document.getElementById("lang-toggle")?.addEventListener("click", () => {
            applyLanguage(getLanguage() === "ar" ? "en" : "ar");
        });
        applyLanguage(getLanguage());
    });
})();
