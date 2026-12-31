/**
 * Memunculkan elemen beranda secara bertahap saat masuk layar.
 * Hanya tampilan: tanpa skrip ini, semua elemen tetap terlihat seperti biasa.
 */
(function () {
  'use strict';

  const grid = document.getElementById('twibbonGrid');
  if (!grid || !('IntersectionObserver' in window) ||
      matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const STAGGER = 90;

  const observer = new IntersectionObserver((entries) => {
    entries.filter((e) => e.isIntersecting).forEach(({ target }, i) => {
      observer.unobserve(target);
      target.style.setProperty('--reveal-delay', i * STAGGER + 'ms');
      target.classList.replace('reveal-wait', 'reveal-in');
      target.addEventListener('animationend', (e) => {
        if (e.target === target) target.classList.remove('reveal-in');
      });
    });
  }, { rootMargin: '0px 0px -6% 0px' });

  const watch = (el) => {
    el.classList.add('reveal-wait');
    observer.observe(el);
  };

  document.querySelectorAll(
    '.section h2, .toolbar, .card, .add-tile, .how-list li, .about-text p, .about-points div, .closing'
  ).forEach(watch);

  // Kartu kustom baru ditambahkan setelah IndexedDB selesai dibaca.
  new MutationObserver((changes) => {
    changes.forEach((c) => c.addedNodes.forEach((n) => {
      if (n.classList && n.classList.contains('card')) watch(n);
    }));
  }).observe(grid, { childList: true });
})();
