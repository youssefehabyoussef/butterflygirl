/*
 * ButterflyGirl Credits
 * Add the four portrait images and the final group image to:
 * app/static/assets/credits/people/
 * Then run: python scripts/sync_static.py
 */
window.BG_CREDITS_CONFIG = {
  music: "/static/assets/T&B_RADIO_SONG.wav",
  returnMessage: "شخصية بترفلاي منتظراكم ولكن لاثبات الاستحقاقية لازم تحصل على المفاتيح علشان توصلها عنطريق ايجاد الeaster eggs الصحيحة للوصول للتحديات النهائية لمقابلة شخصية بترفلاي",
  slideDuration: 5600,
  groupDuration: 7200,
  scenes: [
    {
      id: "yofs2005",
      type: "profile",
      eyebrow: "CREDITS · 01 / 05",
      title: "Yofs2005",
      subtitle: "Main Programmer",
      layout: "profile",
      transition: "dark",
      duration: 5600,
      image: "/static/assets/credits/people/yofs2005.webp",
      imageAlt: "Yofs2005 — Main Programmer"
    },
    {
      id: "butterflygirl",
      type: "profile",
      eyebrow: "CREDITS · 02 / 05",
      title: "ButterflyGirl",
      subtitle: "Grand Director",
      layout: "profile",
      transition: "particles",
      duration: 5600,
      image: "/static/assets/credits/people/butterflygirl.webp",
      imageAlt: "ButterflyGirl — Grand Director"
    },
    {
      id: "marwa",
      type: "profile",
      eyebrow: "CREDITS · 03 / 05",
      title: "Marwa",
      subtitle: "QC & Lead Tester",
      layout: "profile",
      transition: "curtain",
      duration: 5600,
      image: "/static/assets/credits/people/marwa.webp",
      imageAlt: "Marwa — QC and Lead Tester"
    },
    {
      id: "yb-king0",
      type: "profile",
      eyebrow: "CREDITS · 04 / 05",
      title: "yb_king0",
      subtitle: "Secondary Tester",
      layout: "profile",
      transition: "particles",
      duration: 5600,
      image: "/static/assets/credits/people/yb_king0.webp",
      imageAlt: "yb_king0 — Secondary Tester"
    },
    {
      id: "group-photo",
      type: "group",
      eyebrow: "CREDITS · 05 / 05",
      title: "Together in One Frame",
      subtitle: "A shared moment from the making of ButterflyGirl.",
      layout: "group",
      transition: "dark",
      duration: 7200,
      members: [
        { name: "Yofs2005", role: "Main Programmer", image: "/static/assets/credits/people/yofs2005.webp", imageAlt: "Yofs2005" },
        { name: "ButterflyGirl", role: "Grand Director", image: "/static/assets/credits/people/butterflygirl.webp", imageAlt: "ButterflyGirl" },
        { name: "Marwa", role: "QC & Lead Tester", image: "/static/assets/credits/people/marwa.webp", imageAlt: "Marwa" },
        { name: "yb_king0", role: "Secondary Tester", image: "/static/assets/credits/people/yb_king0.webp", imageAlt: "yb_king0" }
      ]
    }
  ]
};
