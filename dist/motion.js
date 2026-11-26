function createGalleryMotion({ list, projects, controls }) {
  const work = list.closest(".work-screen") || list.closest(".work");
  const viewport = list.parentElement;
  const canvas = viewport.querySelector(".gallery-surface");
  const focusFrame = viewport.querySelector(".gallery-focus");
  const stage = work.querySelector(".work-stage");
  const caption = work.querySelector(".gallery-caption");
  const captionTitle = caption.querySelector("strong");
  const captionType = caption.querySelector("span");
  const hint = work.querySelector(".gallery-hint");
  const indexLabel = controls.querySelector(".gallery-index");
  const [previous, next] = controls.querySelectorAll("[data-step]");
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const widePointer = matchMedia("(min-width: 768px) and (min-height: 540px) and (orientation: landscape) and (pointer: fine)");
  const touchPointer = matchMedia("(pointer: coarse)");

  let items = [];
  let frame = 0;
  let frameTime = 0;
  let position = 0;
  let velocity = 0;
  let target = 0;
  let selection = -1;
  let previewed;
  let captionAnimation;
  let cardWidth = 0;
  let viewWidth = 0;
  let viewHeight = 0;
  let gesture;
  let suppressClick = false;
  let surface;
  let surfaceReady = false;
  let settleTimer;
  let wheeling = false;
  let geometry = portfolioMotion.strip.wide;

  const clamp = (value, max) => Math.max(0, Math.min(value, max));
  const animated = () => list.dataset.animated === "true";
  const lastIndex = () => Math.max(0, items.length - 1);
  const wraps = () => items.length >= 3;
  const indexOf = (index) => wraps() ? ((Math.round(index) % items.length) + items.length) % items.length : clamp(Math.round(index), lastIndex());
  const settings = portfolioMotion.strip;

  viewport.style.setProperty("--grid-shade", String(portfolioMotion.grid.shade));
  viewport.style.setProperty("--grid-hover-duration", `${-Math.log(.05) / portfolioMotion.grid.followRate}s`);

  function requestFrame() {
    if (!frame) frame = requestAnimationFrame(render);
  }

  function measure() {
    cardWidth = items[0]?.offsetWidth || 0;
    viewWidth = viewport.clientWidth;
    viewHeight = viewport.clientHeight;
    geometry = widePointer.matches ? settings.wide : settings.narrow;
    viewport.style.setProperty("--card-ratio", String(geometry.width / geometry.height));
    viewport.style.setProperty("--focus-size", `${cardWidth * geometry.focusWidth / geometry.width}px`);
    viewport.style.setProperty("--focus-ratio", String(geometry.focusWidth / geometry.focusHeight));
  }

  function showSelection(index) {
    if (selection === index) return;
    selection = index;
    const selected = items[index];
    if (!selected) return;
    const capTitle = selected.querySelector(".project-caption strong")?.textContent || "";
    const capSub = selected.querySelector(".project-caption small")?.textContent || "";
    captionTitle.textContent = capTitle;
    captionType.textContent = capSub;
    indexLabel.textContent = `${index + 1} / ${items.length}`;
    previous.disabled = !wraps() && index === 0;
    next.disabled = !wraps() && index === lastIndex();
    captionAnimation?.cancel();
    if (!reduceMotion.matches) {
      captionAnimation = caption.animate(
        [{ opacity: .42, translate: "0 .4rem" }, { opacity: 1, translate: "0 0" }],
        { duration: settings.captionInMs, easing: "cubic-bezier(.16, 1, .3, 1)" }
      );
    }
  }

  function showPreview() {
    const rounded = Math.round(position);
    const settled = !wheeling && !gesture?.active && Math.abs(velocity) < settings.previewVelocity &&
      Math.abs(position - rounded) < settings.previewOffset;
    const active = settled ? items[indexOf(rounded)] : undefined;
    if (previewed === active) return;
    if (previewed) delete previewed.dataset.preview;
    if (active) active.dataset.preview = "true";
    previewed = active;
  }

  function drawStrip(movement = 0) {
    const step = cardWidth * geometry.pitch / geometry.width;
    const panels = [];
    const useSurface = surfaceReady && animated();

    items.forEach((item, index) => {
      let offset = index - position;
      if (wraps()) offset -= Math.round(offset / items.length) * items.length;
      const distance = Math.abs(offset);
      const x = offset * step;
      panels.push({ id: item.id, x });

      if (useSurface) {
        const lateral = Math.abs(x) * 2 / Math.max(1, viewWidth);
        const edge = clamp((lateral - .18) / .94, 1);
        const curve = edge * edge * (3 - 2 * edge);
        const flare = 1 + (viewWidth <= 760 ? .24 : .58) * curve * curve;
        const shift = Math.sign(x) * .017 * viewWidth * curve;
        item.style.setProperty("--panel-transform", `translate3d(calc(-50% + ${x + shift}px), -50%, 0) scaleY(${flare})`);
        item.style.setProperty("--panel-events", distance > 2.35 ? "none" : "auto");
        return;
      }

      const y = distance * distance * 4;
      const z = -distance * 68;
      const angle = Math.max(-46, Math.min(46, offset * -23));
      const scale = 1 - distance * .038;
      item.style.setProperty("--panel-transform", `translate3d(calc(-50% + ${x}px), calc(-50% + ${y}px), ${z}px) rotateY(${angle}deg) scale(${scale})`);
      item.style.setProperty("--panel-layer", String(100 - Math.round(distance * 20)));
      item.style.setProperty("--panel-opacity", String(Math.max(.2, 1 - distance * .2)));
      item.style.setProperty("--panel-shade", String(Math.min(.36, distance * .16)));
      item.style.setProperty("--panel-focus", String(Math.max(0, 1 - distance * 2)));
      item.style.setProperty("--panel-events", distance > 1.9 ? "none" : "auto");
    });

    if (useSurface) {
      surface.draw(panels, viewWidth, viewHeight, cardWidth, cardWidth * geometry.height / geometry.width, movement);
      focusFrame.style.setProperty("--focus-level", String(1 - Math.abs(position - Math.round(position)) * .7));
    }

    showSelection(indexOf(Math.round(position)));
    showPreview();
  }

  function foldGrid() {
    const area = list.getBoundingClientRect();
    if (area.bottom < 0 || area.top > window.innerHeight) return;
    const top = document.querySelector(".site-header")?.offsetHeight || 60;
    const foldDepth = 140;

    for (const item of items) {
      const rect = item.getBoundingClientRect();
      const outgoing = 1 - clamp((rect.bottom - top) / foldDepth, 1);
      const incoming = 1 - clamp((window.innerHeight - rect.top) / foldDepth, 1);
      const amount = Math.max(outgoing, incoming);
      item.style.setProperty("--grid-fold", String(amount));
      item.style.setProperty("--grid-angle", `${amount * (outgoing > incoming ? 72 : -44)}deg`);
      item.style.setProperty("--grid-origin", outgoing > incoming ? "bottom" : "top");
    }
  }

  function render(now) {
    frame = 0;
    if (!animated()) {
      if (list.dataset.folding === "true") foldGrid();
      return;
    }
    const elapsed = frameTime ? Math.min((now - frameTime) / 1000, .05) : 1 / 60;
    frameTime = now;
    const rate = gesture?.active ? settings.dragRate : wheeling ? settings.wheelRate : settings.glideRate;
    ({ position, velocity } = dampedStep(position, velocity, target, rate, elapsed));

    if (Math.abs(target - position) < .001 && Math.abs(velocity) < .01) {
      position = target;
      velocity = 0;
      frameTime = 0;
    } else {
      requestFrame();
    }
    drawStrip(velocity);
  }

  function showSurface() {
    const show = surfaceReady && animated();
    viewport.dataset.surface = String(show);
    canvas.hidden = !show;
    focusFrame.hidden = !animated();
  }

  function goTo(index, instant = false) {
    target = wraps() ? index : clamp(index, lastIndex());
    if (instant) {
      position = target;
      velocity = 0;
    }
    requestFrame();
  }

  function applyWheel(delta) {
    wheeling = true;
    clearTimeout(settleTimer);
    goTo(target + delta);
    settleTimer = setTimeout(() => {
      wheeling = false;
      goTo(Math.round(target));
    }, settings.wheelSettleMs);
  }

  function refresh({ reset = false } = {}) {
    const strip = list.dataset.layout === "strip";
    const enhanced = strip && !reduceMotion.matches;
    clearTimeout(settleTimer);
    wheeling = false;
    items = projects.filter((project) => !project.hidden);

    list.dataset.animated = String(enhanced);
    list.dataset.folding = String(!strip && !reduceMotion.matches);
    focusFrame.hidden = !enhanced;
    caption.hidden = !enhanced;
    hint.hidden = !enhanced || items.length < 2;
    hint.textContent = touchPointer.matches ? "Swipe to browse" : "Scroll or drag to browse";
    indexLabel.hidden = !enhanced || items.length < 2;

    if (reset) list.scrollTo({ left: 0, behavior: "instant" });
    if (enhanced && surface === undefined) {
      surface = typeof projectTextureImages === "undefined" ? null : createProjectSurface(canvas, (ready) => {
        surfaceReady = ready;
        showSurface();
        requestFrame();
      });
    }
    showSurface();
    measure();

    if (enhanced) {
      selection = -1;
      controls.hidden = items.length < 2;
      position = reset ? 0 : wraps() ? target : clamp(target, lastIndex());
      target = position;
      velocity = 0;
      drawStrip();
    } else {
      if (previewed) delete previewed.dataset.preview;
      previewed = undefined;
    }
    requestFrame();
  }

  controls.addEventListener("click", (event) => {
    const control = event.target.closest("[data-step]");
    if (!control || control.disabled) return;
    const delta = Number(control.dataset.step);
    if (animated()) {
      goTo(Math.round(target) + delta);
      return;
    }
    const width = items[0].getBoundingClientRect().width;
    list.scrollBy({ left: delta * width, behavior: "smooth" });
  });

  list.addEventListener("keydown", (event) => {
    if (!animated() || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
    event.preventDefault();
    const index = indexOf(Math.round(target) + (event.key === "ArrowLeft" ? -1 : 1));
    goTo(Math.round(target) + (event.key === "ArrowLeft" ? -1 : 1));
    items[index]?.querySelector(".project-button").focus({ preventScroll: true });
  });

  // Global mouse wheel listener for momentum 3D strip scrolling & cinematic screen transitions
  let lastHeroTransition = 0;

  window.addEventListener("wheel", (event) => {
    const screen = document.documentElement.dataset.screen;
    const heroScreen = document.querySelector(".hero-screen");
    const isIntro = heroScreen?.dataset.intro === "waiting" || heroScreen?.dataset.intro === "playing" || document.documentElement.dataset.intro;

    if (document.documentElement.classList.contains("is-transitioning")) {
      event.preventDefault();
      return;
    }

    if (screen === "hero") {
      // If intro is active, ignore wheel inputs
      if (isIntro) return;

      // Natural downward scroll on Hero triggers the smooth zoom-in transition into Work
      if (event.deltaY > 0) {
        event.preventDefault();
        const now = performance.now();
        if (now - lastHeroTransition > 500) {
          lastHeroTransition = now;
          if (typeof window.transitionHeroToPortfolio === "function") {
            window.transitionHeroToPortfolio(true);
          } else if (typeof window.navigateSection === "function") {
            window.navigateSection("#work");
          }
        }
      }
      return;
    }

    if (screen !== "portfolio") return;

    if (!animated()) {
      if (list.dataset.folding === "true") foldGrid();
      return;
    }

    if (event.ctrlKey) return;

    // Check if scrolling back up into hero:
    // If target is at card 0 and user scrolls upward deliberately
    if (event.deltaY < -20 && Math.abs(event.deltaY) > Math.abs(event.deltaX) * 1.5 && target <= 0.05 && Math.abs(velocity) < 0.25) {
      const now = performance.now();
      if (now - lastHeroTransition > 500) {
        lastHeroTransition = now;
        event.preventDefault();
        if (typeof window.transitionHeroToPortfolio === "function") {
          window.transitionHeroToPortfolio(false);
          return;
        } else if (typeof window.navigateSection === "function") {
          window.navigateSection("#top");
          return;
        }
      }
    }

    // Use greater magnitude axis so both vertical wheel and horizontal swipe work seamlessly
    const delta = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
    if (Math.abs(delta) < 2) return;

    event.preventDefault();
    const unit = event.deltaMode === 1 ? 40 : event.deltaMode === 2 ? window.innerHeight : 1;
    const factor = cardWidth * geometry.pitch / geometry.width;
    applyWheel(delta * unit / Math.max(1, factor * 0.9));
  }, { passive: false });

  // Touch swipe support for smooth mobile gestures between Hero and Portfolio
  let heroTouchStartY = 0;
  let heroTouchStartX = 0;
  let heroTouchStartTime = 0;

  window.addEventListener("touchstart", (event) => {
    if (event.touches.length !== 1) return;
    heroTouchStartY = event.touches[0].clientY;
    heroTouchStartX = event.touches[0].clientX;
    heroTouchStartTime = performance.now();
  }, { passive: true });

  window.addEventListener("touchend", (event) => {
    if (!heroTouchStartY || event.changedTouches.length !== 1) return;
    const diffY = event.changedTouches[0].clientY - heroTouchStartY;
    const diffX = event.changedTouches[0].clientX - heroTouchStartX;
    const duration = performance.now() - heroTouchStartTime;
    heroTouchStartY = 0;

    if (duration > 650) return;
    if (Math.abs(diffY) < 35 || Math.abs(diffY) < Math.abs(diffX) * 1.4) return;

    const screen = document.documentElement.dataset.screen;
    if (document.documentElement.classList.contains("is-transitioning")) return;

    // Swipe up on hero -> smooth zoom into portfolio
    if (screen === "hero" && diffY < -35) {
      if (typeof window.transitionHeroToPortfolio === "function") {
        window.transitionHeroToPortfolio(true);
      }
    }
    // Swipe down on portfolio at card 0 -> smooth zoom back to hero
    else if (screen === "portfolio" && diffY > 35 && target <= 0.05) {
      if (typeof window.transitionHeroToPortfolio === "function") {
        window.transitionHeroToPortfolio(false);
      }
    }
  }, { passive: true });

  // Keyboard navigation between Hero and Portfolio
  window.addEventListener("keydown", (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.target?.closest("input, textarea, select, [contenteditable='true']")) return;
    const screen = document.documentElement.dataset.screen;
    if (document.documentElement.classList.contains("is-transitioning")) return;

    if (screen === "hero" && ["ArrowDown", "PageDown", " "].includes(event.key)) {
      event.preventDefault();
      if (typeof window.transitionHeroToPortfolio === "function") {
        window.transitionHeroToPortfolio(true);
      }
    } else if (screen === "portfolio" && ["ArrowUp", "PageUp", "Home"].includes(event.key) && target <= 0.05) {
      event.preventDefault();
      if (typeof window.transitionHeroToPortfolio === "function") {
        window.transitionHeroToPortfolio(false);
      }
    }
  });

  // Drag and touch gestures for smooth interactive swipe
  viewport.addEventListener("pointerdown", (event) => {
    if (!animated() || lastIndex() === 0 || !event.isPrimary || event.button !== 0) return;
    suppressClick = false;
    gesture = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      lastX: event.clientX,
      time: event.timeStamp,
      velocity: 0,
      position: target,
      active: false
    };
  });

  window.addEventListener("dragstart", (event) => {
    if (animated()) event.preventDefault();
  });

  window.addEventListener("pointermove", (event) => {
    if (!gesture || event.pointerId !== gesture.id) return;
    const horizontal = event.clientX - gesture.x;
    const vertical = event.clientY - gesture.y;

    if (!gesture.active) {
      if (Math.abs(vertical) > settings.dragThresholdPx && Math.abs(vertical) > Math.abs(horizontal)) {
        gesture = undefined;
        return;
      }
      if (Math.abs(horizontal) < settings.dragThresholdPx) return;
      clearTimeout(settleTimer);
      wheeling = false;
      gesture.active = true;
      suppressClick = true;
      work.dataset.dragging = "true";
      viewport.setPointerCapture(event.pointerId);
    }

    const elapsed = Math.max(1, event.timeStamp - gesture.time);
    const vel = (event.clientX - gesture.lastX) / elapsed;
    gesture.velocity = Math.max(-1.8, Math.min(1.8, vel));
    gesture.time = event.timeStamp;
    gesture.lastX = event.clientX;
    if (event.cancelable) event.preventDefault();
    goTo(gesture.position - horizontal / Math.max(1, cardWidth * 0.85));
  }, { passive: false });

  function endGesture(event) {
    if (!gesture || event.pointerId !== gesture.id) return;
    if (gesture.active) {
      const recent = event.timeStamp - gesture.time < 120 && event.type === "pointerup";
      const throwDistance = recent ? gesture.velocity * 120 / cardWidth : 0;
      goTo(Math.round(target - throwDistance));
      delete work.dataset.dragging;
    }
    gesture = undefined;
  }

  window.addEventListener("pointerup", endGesture);
  window.addEventListener("pointercancel", endGesture);
  viewport.addEventListener("lostpointercapture", endGesture);

  list.addEventListener("click", (event) => {
    if (!suppressClick || event.detail === 0) return;
    event.preventDefault();
    event.stopPropagation();
    suppressClick = false;
  }, true);

  list.addEventListener("scroll", () => {
    if (list.dataset.folding === "true") foldGrid();
  }, { passive: true });

  window.addEventListener("resize", () => refresh());
  reduceMotion.addEventListener("change", () => refresh());
  widePointer.addEventListener("change", () => refresh());
  refresh();

  return { refresh, goTo };
}

function createMotionCursor() {
  const cursor = document.querySelector(".motion-cursor");
  const label = cursor.querySelector("span");
  const root = document.documentElement;
  const header = document.querySelector(".site-header");
  const enabled = matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)");
  let point;
  let x = 0;
  let y = 0;
  let frame = 0;
  let lastFrame = 0;
  let headerX = .5;
  let headerY = .5;

  function hide() {
    delete cursor.dataset.visible;
    delete cursor.dataset.pressed;
    delete root.dataset.galleryPointer;
    point = undefined;
    lastFrame = 0;
  }

  function draw(now) {
    frame = 0;
    if (!point) return;
    const ticks = lastFrame ? Math.min((now - lastFrame) * .06, 3) : 1;
    lastFrame = now;
    const follow = 1 - (1 - portfolioMotion.pointer.followAt60Hz) ** ticks;
    const cursorFollow = 1 - .64 ** ticks;
    x += (point.x - x) * cursorFollow;
    y += (point.y - y) * cursorFollow;
    const aimX = point.x / window.innerWidth;
    const aimY = point.y / window.innerHeight;
    headerX += (aimX - headerX) * follow;
    headerY += (aimY - headerY) * follow;

    if (header) {
      header.style.setProperty("--pointer-x", `${headerX * 100}%`);
      header.style.setProperty("--pointer-light", String(1 - headerY * 0.7));
    }
    cursor.style.transform = `translate3d(${x}px, ${y}px, 0)`;

    const headerMoving = Math.abs(aimX - headerX) + Math.abs(aimY - headerY) > portfolioMotion.pointer.snap;
    if (headerMoving || Math.abs(point.x - x) + Math.abs(point.y - y) > .35) {
      frame = requestAnimationFrame(draw);
    } else {
      lastFrame = 0;
    }
  }

  function updateMode(target) {
    const gallery = target?.closest('.project-list[data-animated="true"]');
    const dragging = document.querySelector('.work-screen[data-dragging="true"], .work[data-dragging="true"]');
    if (!target?.closest(".hero-screen, .work-screen, .site-header, .gallery-viewport, .case-screen")) {
      hide();
      return;
    }
    const mode = dragging ? "drag" : gallery && target.closest(".project-button") ? "open"
      : gallery ? "drag" : target.closest("a, button, [role='button']") ? "interactive" : "default";

    cursor.dataset.visible = "true";
    cursor.dataset.mode = mode;
    label.textContent = mode === "open" ? "Open" : mode === "drag" ? "Drag" : "";
    if (gallery || dragging) root.dataset.galleryPointer = "true";
    else delete root.dataset.galleryPointer;
  }

  window.addEventListener("pointermove", (event) => {
    if (!enabled.matches || event.pointerType !== "mouse") return;
    if (!point) {
      x = event.clientX;
      y = event.clientY;
    }
    point = { x: event.clientX, y: event.clientY };
    updateMode(event.target);
    if (!frame) frame = requestAnimationFrame(draw);
  });

  window.addEventListener("pointerdown", () => {
    if (point) cursor.dataset.pressed = "true";
  });
  window.addEventListener("pointerup", () => { delete cursor.dataset.pressed; });
  window.addEventListener("pointerout", (event) => {
    if (!event.relatedTarget) hide();
  });
  window.addEventListener("keydown", hide);
  window.addEventListener("blur", hide);
  window.addEventListener("hashchange", hide);
  enabled.addEventListener("change", hide);
  return { hide };
}

function createHeroTrail() {
  const hero = document.querySelector(".hero-screen") || document.querySelector(".hero");
  if (!hero) return;
  const canvas = hero.querySelector(".hero-trail");
  if (!canvas) return;
  const context = canvas.getContext("2d");
  const enabled = matchMedia("(pointer: fine) and (prefers-reduced-motion: no-preference)");
  if (!context) return;

  const points = [];
  let frame = 0;
  const lifetime = 550;

  function draw(now) {
    frame = 0;
    const { width, height } = canvas;
    context.clearRect(0, 0, width, height);
    while (points.length && now - points[0].time >= lifetime) points.shift();
    if (!points.length) {
      canvas.hidden = true;
      return;
    }

    for (let index = 1; index < points.length; index += 1) {
      const point = points[index];
      const previous = points[index - 1];
      const amount = 1 - (now - point.time) / lifetime;
      if (point.time - previous.time > 80) continue;
      context.lineCap = "round";
      context.lineWidth = 12 * amount;
      context.strokeStyle = `rgba(2, 30, 33, ${amount * .42})`;
      context.beginPath();
      context.moveTo(previous.x, previous.y);
      context.lineTo(point.x, point.y);
      context.stroke();
      context.fillStyle = `rgba(169, 238, 219, ${amount * .4})`;
      for (const [x, y] of point.grain) context.fillRect(point.x + x, point.y + y, 1.2, 1.2);
    }
    frame = requestAnimationFrame(draw);
  }

  hero.addEventListener("pointermove", (event) => {
    if (!enabled.matches || event.pointerType !== "mouse" || hero.dataset.intro === "playing") return;
    const rect = hero.getBoundingClientRect();
    if (canvas.width !== Math.round(rect.width) || canvas.height !== Math.round(rect.height)) {
      canvas.width = Math.round(rect.width);
      canvas.height = Math.round(rect.height);
      points.length = 0;
    }
    const grain = Array.from({ length: 8 }, () => [(Math.random() - .5) * 26, (Math.random() - .5) * 18]);
    points.push({ x: event.clientX - rect.left, y: event.clientY - rect.top, time: performance.now(), grain });
    if (points.length > 72) points.shift();
    canvas.hidden = false;
    if (!frame) frame = requestAnimationFrame(draw);
  }, { passive: true });
  enabled.addEventListener("change", () => { points.length = 0; });
}
