(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));
  const animate = (el, frames, options) => {
    if (!el) return Promise.resolve();
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const last = frames[frames.length - 1];
      Object.assign(el.style, last);
      return Promise.resolve();
    }
    if (!el.animate) return Promise.resolve();
    return el.animate(frames, options).finished.catch(() => {});
  };

  async function runIntro() {
    const screen = $("loading-screen");
    if (!screen) return;
    const params = new URLSearchParams(location.search);
    const forceReplay = params.has("intro");
    const sessionKey = "butterflyGirlCrystalIntroSeen";
    try {
      if (!forceReplay && sessionStorage.getItem(sessionKey) === "1") {
        screen.remove();
        return;
      }
      sessionStorage.setItem(sessionKey, "1");
    } catch (_) { /* Continue when browser storage is disabled. */ }

    const butterfly = $("crystal-flight");
    const secondButterfly = $("crystal-flight-second");
    const writtenTitle = $("loader-written-title");
    const frame = $("loader-frame");
    const identity = $("loader-identity");
    const leftCurtain = $("loader-curtain-left");
    const rightCurtain = $("loader-curtain-right");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const width = () => window.innerWidth;

    // 1) The crystal butterfly flies from right to left and leaves the name behind.
    if (reduced) {
      butterfly.style.left = "50%"; butterfly.style.opacity = "1";
      writtenTitle.style.clipPath = "inset(0 0 0 0)"; writtenTitle.style.opacity = "1";
    } else {
      const startX = width() + 220, endX = -220;
      const travelDist = startX - endX;
      // The written title should reveal at the exact pace the butterfly
      // travels, so compute the reveal % from the same x positions the
      // butterfly keyframes use (same offsets, same easing curve).
      const revealPct = (x) => ((startX - x) / travelDist) * 100;
      const midX1 = width() * .72, midX2 = width() * .35;
      butterfly.style.left = `${startX}px`; butterfly.style.opacity = "0";
      const travel = 1920;
      const flight = animate(butterfly, [
        { left: `${startX}px`, top: "47%", opacity: 0, transform: "translate(-50%,-50%) rotate(12deg) scale(.72)", offset: 0 },
        { left: `${midX1}px`, top: "44%", opacity: 1, transform: "translate(-50%,-50%) rotate(4deg) scale(.9)", offset: .25 },
        { left: `${midX2}px`, top: "51%", opacity: 1, transform: "translate(-50%,-50%) rotate(-3deg) scale(1)", offset: .625 },
        { left: `${endX}px`, top: "48%", opacity: 0, transform: "translate(-50%,-50%) rotate(-10deg) scale(.82)", offset: 1 }
      ], { duration: travel, easing: "cubic-bezier(.45,0,.55,1)", fill: "forwards" });
      const writing = animate(writtenTitle, [
        { clipPath: `inset(0 0 0 ${100 - revealPct(startX)}%)`, opacity: 0, offset: 0 },
        { clipPath: `inset(0 0 0 ${100 - revealPct(midX1)}%)`, opacity: 1, offset: .25 },
        { clipPath: `inset(0 0 0 ${100 - revealPct(midX2)}%)`, opacity: 1, offset: .625 },
        { clipPath: `inset(0 0 0 ${100 - revealPct(endX)}%)`, opacity: 1, offset: 1 }
      ], { duration: travel, easing: "cubic-bezier(.45,0,.55,1)", fill: "forwards" });
      await Promise.all([flight, writing]);
    }

    // 2) It returns left-to-right, revealing the supplied ornamental frame.
    if (!reduced) {
      const startX = -220, endX = width() + 220;
      const upperLine = window.matchMedia("(max-width: 650px)").matches ? "40%" : "30%";
      const lowerLine = window.matchMedia("(max-width: 650px)").matches ? "60%" : "70%";
      butterfly.style.left = `${startX}px`; butterfly.style.opacity = "0";
      secondButterfly.style.left = `${startX}px`; secondButterfly.style.opacity = "0";
      // Two crystal butterflies travel together: one traces the upper frame line,
      // the other traces the lower line, matching the supplied two-line artwork.
      const flyAcrossLine = (el, line, tilt) => animate(el, [
        { left: `${startX}px`, top: line, opacity: 0, transform: `translate(-50%,-50%) rotate(${-10 + tilt}deg) scale(.82)` },
        { left: `${width() * .5}px`, top: line, opacity: 1, transform: `translate(-50%,-50%) rotate(${2 + tilt}deg) scale(.96)` },
        { left: `${endX}px`, top: line, opacity: 0, transform: `translate(-50%,-50%) rotate(${10 + tilt}deg) scale(.82)` }
      ], { duration: 1720, easing: "cubic-bezier(.45,0,.55,1)", fill: "forwards" });
      await Promise.all([
        flyAcrossLine(butterfly, upperLine, -2),
        flyAcrossLine(secondButterfly, lowerLine, 2),
        // Reveal the ornamental frame over the exact same timeline and easing
        // as the two butterflies tracing its upper and lower edges. This keeps
        // the butterflies on the visible leading edge instead of letting the
        // frame finish before they reach the opposite side.
        animate(frame, [
          { clipPath: "inset(0 100% 0 0)", opacity: 0, offset: 0 },
          { clipPath: "inset(0 50% 0 0)", opacity: 1, offset: 0.5 },
          { clipPath: "inset(0 0 0 0)", opacity: 1, offset: 1 }
        ], { duration: 1720, easing: "cubic-bezier(.45,0,.55,1)", fill: "forwards" })
      ]);
    } else {
      frame.style.clipPath = "inset(0 0 0 0)"; frame.style.opacity = "1";
    }
    await animate(writtenTitle, [
      { opacity: 1, filter: "blur(0px)" },
      { opacity: 0, filter: "blur(8px)" }
    ], { duration: reduced ? 1 : 450, easing: "ease-out", fill: "forwards" });

    // 3) The identity rises from below into the frame.
    identity.style.visibility = "visible";
    await animate(identity, [
      { opacity: 0, transform: "translate(-50%,calc(-50% + 58px))" },
      { opacity: 1, transform: "translate(-50%,-50%)" }
    ], { duration: reduced ? 1 : 1060, easing: "cubic-bezier(.16,1,.3,1)", fill: "forwards" });
    // No extra hold: the complete intro animation is timed to about eight seconds.

    // 4) Velvet-like curtains close, then open to reveal the actual site.
    if (!reduced) {
      screen.classList.add("loader-curtains-closed");
      await Promise.all([
        animate(leftCurtain, [{ transform: "translateX(-105%)" }, { transform: "translateX(0%)" }], { duration: 980, easing: "cubic-bezier(.7,0,.2,1)", fill: "forwards" }),
        animate(rightCurtain, [{ transform: "translateX(105%)" }, { transform: "translateX(0%)" }], { duration: 980, easing: "cubic-bezier(.7,0,.2,1)", fill: "forwards" })
      ]);
      await sleep(290);
      // While the curtains are fully closed (nothing behind them is visible),
      // drop the loader's own backdrop and artwork so that opening the
      // curtains reveals the real site instead of the loading screen again.
      screen.classList.add("loader-reveal");
      screen.style.pointerEvents = "none";
      await Promise.all([
        animate(leftCurtain, [{ transform: "translateX(0%)" }, { transform: "translateX(-105%)" }], { duration: 1260, easing: "cubic-bezier(.7,0,.2,1)", fill: "forwards" }),
        animate(rightCurtain, [{ transform: "translateX(0%)" }, { transform: "translateX(105%)" }], { duration: 1260, easing: "cubic-bezier(.7,0,.2,1)", fill: "forwards" })
      ]);
    } else {
      screen.classList.add("loader-reveal");
    }
    screen.classList.add("loader-exit");
    await sleep(reduced ? 0 : 300);
    screen.remove();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", runIntro, { once: true });
  else runIntro();
})();
