(() => {
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const statCards = document.querySelectorAll("[data-odometer-box]");
  const { counterMs } = portfolioMotion.about;
  let activeFrame = 0;

  function triggerOdometer() {
    if (motion.matches) return;
    cancelAnimationFrame(activeFrame);

    const start = performance.now();
    const targets = [];

    statCards.forEach((card) => {
      const odo = card.querySelector(".odometer");
      const target = Number(odo.dataset.target);
      const decimals = odo.dataset.target.split(".")[1]?.length || 0;
      const suffix = odo.dataset.suffix || "";
      targets.push({ el: odo.querySelector(".odometer-val") || odo, target, decimals, suffix });
    });

    function step(now) {
      const progress = Math.min(1, (now - start) / counterMs);
      // Power3.out quartic easing
      const ease = 1 - (1 - progress) ** 4;

      targets.forEach(({ el, target, decimals, suffix }) => {
        const current = (target * ease).toFixed(decimals);
        el.textContent = `${current}${suffix}`;
      });

      if (progress < 1) {
        activeFrame = requestAnimationFrame(step);
      }
    }

    activeFrame = requestAnimationFrame(step);
  }

  window.triggerOdometer = triggerOdometer;

  motion.addEventListener("change", () => {
    if (motion.matches) {
      cancelAnimationFrame(activeFrame);
      statCards.forEach((card) => {
        const odo = card.querySelector(".odometer");
        const targetVal = odo.dataset.target || "";
        const suffix = odo.dataset.suffix || "";
        const valEl = odo.querySelector(".odometer-val") || odo;
        valEl.textContent = `${targetVal}${suffix}`;
      });
    }
  });
})();
