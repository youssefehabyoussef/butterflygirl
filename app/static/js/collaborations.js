document.addEventListener('DOMContentLoaded', () => {
  function mountEmbed(box) {
    const src = box?.dataset.embedUrl;
    if (!src || !/^https:\/\//i.test(src)) return;
    const frame = document.createElement('iframe');
    frame.src = src; frame.title = 'ButterflyGirl collaboration video'; frame.loading = 'lazy';
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    frame.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
    frame.allowFullscreen = true; box.replaceChildren(frame);
  }
  document.querySelectorAll('.collab-toggle').forEach((button) => {
    button.addEventListener('click', () => {
      const details = button.nextElementSibling; const isOpen = details.hidden; details.hidden = !isOpen;
      button.setAttribute('aria-expanded', String(isOpen));
    });
  });
  document.querySelectorAll('.load-video').forEach((button) => button.addEventListener('click', () => mountEmbed(button.closest('.collab-player'))));
  document.querySelectorAll('.latest-watch').forEach((button) => button.addEventListener('click', () => {
    const card = button.closest('.latest-card'); const src = card?.dataset.embedUrl;
    if (src && /^https:\/\//i.test(src)) {
      const frame = document.createElement('iframe'); frame.src = src; frame.title = 'ButterflyGirl collaboration video'; frame.loading = 'lazy';
      frame.referrerPolicy = 'strict-origin-when-cross-origin'; frame.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share'; frame.allowFullscreen = true;
      card.replaceChildren(frame); card.classList.add('is-playing');
    } else if (card?.dataset.videoUrl) window.open(card.dataset.videoUrl, '_blank', 'noopener,noreferrer');
  }));
  document.querySelectorAll('[data-filter]').forEach((button) => button.addEventListener('click', () => {
    document.querySelectorAll('[data-filter]').forEach((item) => item.classList.toggle('active', item === button));
    document.querySelectorAll('.collab-card').forEach((card) => { card.hidden = button.dataset.filter !== 'all' && card.dataset.category !== button.dataset.filter; });
  }));
});
