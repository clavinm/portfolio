(() => {
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const portrait = document.querySelector(".about-portrait");
  const figure = document.querySelector("[data-institution-count]");
  const { sweepMs, counterMs } = portfolioMotion.about;
  let animation = [];
  let countFrame = 0;

  const observer = new IntersectionObserver((entries) => {
    for (const { isIntersecting, target } of entries) {
      if (!isIntersecting) continue;
      observer.unobserve(target);
      if (motion.matches) continue;

      if (target === portrait) {
        const image = portrait.querySelector("img");
        const field = portrait.querySelector("span");
        const ease = "cubic-bezier(.65,0,.35,1)";
        animation = [
          image.animate([{ scale: 1 }, { scale: getComputedStyle(image).scale }], { duration: sweepMs, easing: ease }),
          field.animate([{ clipPath: "inset(0 0 0 100%)" }, { clipPath: getComputedStyle(field).clipPath }],
            { duration: sweepMs, easing: ease })
        ];
      } else {
        const start = performance.now();
        function roll(now) {
          const elapsed = Math.min(1, (now - start) / counterMs);
          figure.textContent = `${Math.round(60 * (1 - (1 - elapsed) ** 4))}+`;
          if (elapsed < 1) countFrame = requestAnimationFrame(roll);
        }
        countFrame = requestAnimationFrame(roll);
      }
    }
  }, { threshold: .25 });

  observer.observe(portrait);
  observer.observe(figure);
  motion.addEventListener("change", () => {
    if (!motion.matches) return;
    animation.forEach((entry) => entry.cancel());
    cancelAnimationFrame(countFrame);
    figure.textContent = "60+";
  });
})();
