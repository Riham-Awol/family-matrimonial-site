/* Reveal-on-scroll + animated counters (port of the classic observers).
   Call after each route render so freshly-mounted .reveal / [data-count]
   elements animate in. Elements already revealed are skipped. */
export function runReveals() {
  const revObs = new IntersectionObserver((entries) => entries.forEach((en) => {
    if (en.isIntersecting) { en.target.classList.add("in"); revObs.unobserve(en.target); }
  }), { threshold: 0.12 });
  document.querySelectorAll(".reveal:not(.in)").forEach((el) => revObs.observe(el));

  const cntObs = new IntersectionObserver((entries) => entries.forEach((en) => {
    if (!en.isIntersecting) return;
    const el = en.target, target = +el.dataset.count, dur = 1600, start = performance.now();
    (function tick(now) {
      const p = Math.min((now - start) / dur, 1), eased = 1 - Math.pow(1 - p, 3);
      el.textContent = Math.floor(eased * target).toLocaleString();
      if (p < 1) requestAnimationFrame(tick); else el.textContent = target.toLocaleString() + "+";
    })(start);
    cntObs.unobserve(el);
  }), { threshold: 0.5 });
  document.querySelectorAll("[data-count]").forEach((el) => cntObs.observe(el));

  return () => { revObs.disconnect(); cntObs.disconnect(); };
}
