/* Encyclo Quantum interaction layer: subtle pointer parallax for the intro emblem. */
(() => {
  const root = document.querySelector('.encyclo-orbital-wrap');
  if (!root || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  let raf = 0, px = 0, py = 0, tx = 0, ty = 0;
  root.addEventListener('pointermove', (event) => {
    const r = root.getBoundingClientRect();
    tx = ((event.clientX - r.left) / r.width - .5) * 2;
    ty = ((event.clientY - r.top) / r.height - .5) * 2;
    if (!raf) raf = requestAnimationFrame(() => {
      px += (tx - px) * .22; py += (ty - py) * .22;
      root.style.setProperty('--pointer-x', `${px * 9}px`);
      root.style.setProperty('--pointer-y', `${py * 9}px`);
      root.style.setProperty('--pointer-rotate', `${px * 3}deg`);
      raf = 0;
    });
  });
  root.addEventListener('pointerleave', () => {
    root.style.setProperty('--pointer-x', '0px');
    root.style.setProperty('--pointer-y', '0px');
    root.style.setProperty('--pointer-rotate', '0deg');
  });
})();
