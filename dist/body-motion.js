// All continuous scrolling and portrait motion request a turn on this frame clock.
const motionFrames = (() => {
  const waiting = new Map();
  let frame = null;

  function tick(now) {
    frame = null;
    const batch = [...waiting];
    waiting.clear();
    for (const [update, since] of batch) update(now, Math.max(0, now - since) / 1000);
  }

  return {
    request(update, since = performance.now()) {
      if (!waiting.has(update)) waiting.set(update, since);
      if (frame === null) frame = requestAnimationFrame(tick);
    },
    cancel(update) {
      waiting.delete(update);
      if (!waiting.size && frame !== null) {
        cancelAnimationFrame(frame);
        frame = null;
      }
    }
  };
})();

const motionClamp = (value, min, max) => Math.min(max, Math.max(min, value));

function motionCurve(keys, frame) {
  const first = keys[0];
  if (frame <= first[0]) return first.slice(1);
  const index = keys.findIndex((point) => point[0] >= frame);
  if (index < 0) return keys.at(-1).slice(1);
  const a = keys[index - 1];
  const b = keys[index];
  const fraction = (frame - a[0]) / (b[0] - a[0]);
  return a.slice(1).map((value, i) => value + (b[i + 1] - value) * fraction);
}

function setBodyPose(node, [x, y, roll, scale]) {
  const { reviewWidth, reviewHeight } = portfolioMotion.body;
  node.style.transform = `translate3d(${100 * x / reviewWidth}vw, ${100 * y / reviewHeight}vh, 0) rotate(${roll}deg) scale(${scale})`;
}

function createBodyMotion() {
  const root = document.documentElement;
  const homeImage = document.querySelector(".backdrop-img");
  const about = document.querySelector(".about-screen");
  const aboutFrame = about.querySelector(".about-portrait-stage");
  const aboutPhoto = about.querySelector(".about-portrait-img");
  const bridge = about.querySelector(".body-bridge");
  const film = about.querySelector(".about-film");
  const aboutPanel = about.querySelector(".about-sweep-panel");
  const eyeCrop = document.querySelector(".backdrop-eyes-layer");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const pointer = matchMedia("(pointer: fine) and (hover: hover)");
  const narrow = matchMedia("(max-width: 900px)");
  const settings = portfolioMotion.body;
  const neutral = [0, 0, 0, 1];
  const aim = [0, 0];
  const look = [0, 0];
  let screen = root.dataset.screen;
  let change;
  let bridgeAnchor;
  let aboutAnchor;
  let endFilmAnchor;

  function origin(image, [u, v]) {
    const { clientWidth: w, clientHeight: h } = image;
    const naturalWidth = image.naturalWidth ?? image.videoWidth;
    const naturalHeight = image.naturalHeight ?? image.videoHeight;
    if (!w || !h || !naturalWidth || !naturalHeight) return;
    const fit = Math.max(w / naturalWidth, h / naturalHeight);
    const [x, y] = getComputedStyle(image).objectPosition.split(" ").map(parseFloat);
    const anchor = [u * fit + (w - fit * naturalWidth) * x / 100, v * fit + (h - fit * naturalHeight) * y / 100];
    image.style.transformOrigin = `${anchor[0]}px ${anchor[1]}px`;
    return { anchor, fit };
  }

  function measureOrigins() {
    if (homeImage) origin(homeImage, settings.homeOrigin);
    if (bridge) bridgeAnchor = origin(bridge, settings.homeOrigin);
    if (aboutPhoto) aboutAnchor = origin(aboutPhoto, settings.aboutEyes.center);
    if (film) endFilmAnchor = origin(film, settings.aboutEyes.center);
  }

  let revealTimer = 0;

  function clear() {
    change = undefined;
    clearTimeout(revealTimer);
    revealTimer = 0;
    motionFrames.cancel(update);
    if (homeImage) homeImage.style.removeProperty("transform");
    if (bridge) {
      bridge.hidden = true;
      bridge.style.removeProperty("opacity");
    }
    if (film) {
      film.pause();
      film.currentTime = 0;
      film.hidden = true;
      film.style.removeProperty("opacity");
      film.style.removeProperty("transition");
    }
    delete about.dataset.aboutFilm;
    about.style.removeProperty("--about-vignette");
    about.style.removeProperty("--film-stage-ready");
    if (aboutPanel) aboutPanel.inert = false;
    if (aboutPhoto) aboutPhoto.style.removeProperty("transform");
    if (aboutFrame) aboutFrame.style.removeProperty("opacity");
    delete about.dataset.bodyEntering;
    about.style.removeProperty("--body-panel");
    if (eyeCrop) eyeCrop.style.removeProperty("transform");
    if (screen !== "about" || reduced.matches || !narrow.matches) {
      if (aboutPhoto) aboutPhoto.style.removeProperty("translate");
    }
  }

  function update(now, elapsed) {
    if (reduced.matches || root.dataset.intro) {
      clear();
      return;
    }
    if (!change && screen === "hero") {
      const follow = motionFollow(portfolioMotion.pointer.followAt60Hz, elapsed);
      let moving = false;
      for (let i = 0; i < look.length; i += 1) {
        const difference = aim[i] - look[i];
        if (Math.abs(difference) <= portfolioMotion.pointer.snap) look[i] = aim[i];
        else {
          look[i] += difference * follow;
          moving = true;
        }
      }
      const { x, y, roll, zoom } = settings.home;
      setBodyPose(homeImage, [-x * look[0], y * look[1], roll * look[0], 1 + zoom * Math.abs(look[1])]);
      if (moving) motionFrames.request(update, now);
      return;
    }
    if (!change) return;

    if (change.kind === "about-film") {
      updateAboutFilm(now);
      return;
    }

    const ms = now - change.start;
    const local = ms * settings.fps / 1000;
    if (change.kind === "recede") {
      const pose = motionCurve(settings.recede, local);
      const weight = 1 - motionClamp(local / settings.recede.at(-1)[0], 0, 1);
      setBodyPose(homeImage, pose.map((value, index) => value + (change.from[index] - neutral[index]) * weight));
      if (local >= settings.recede.at(-1)[0]) return;
    } else if (change.kind === "about") {
      const pushEnd = settings.aboutPush.at(-1)[0];
      const settleEnd = settings.aboutSettle.at(-1);
      const settle = motionCurve(settings.aboutSettle, local - pushEnd);
      const push = motionCurve(settings.aboutPush, local);
      if (local <= pushEnd || !bridgeAnchor || !aboutAnchor) {
        setBodyPose(bridge, push);
      } else {
        // Register both photos on their eye midpoint during the dissolve.
        // The endpoint is the resting crop of Clavin's About portrait.
        const px = innerWidth / settings.reviewWidth;
        const py = innerHeight / settings.reviewHeight;
        const [hx, hy] = bridgeAnchor.anchor;
        const [ax, ay] = aboutAnchor.anchor;
        const startX = hx + push[0] * px;
        const startY = hy + push[1] * py;
        const xProgress = motionClamp(settle[0] / settleEnd[1], 0, 1);
        const yProgress = motionClamp(settle[1] / settleEnd[2], 0, 1);
        const x = startX + (ax - startX) * xProgress;
        const y = startY + (ay - startY) * yProgress;
        const photoScale = bridgeAnchor.fit * settings.eyeSpanRatio * push[3] / aboutAnchor.fit;
        const fittedScale = photoScale ** (1 - xProgress);
        const roll = (settings.eyeRollDelta + push[2]) * (1 - xProgress);
        setBodyPose(bridge, [(x - hx) / px, (y - hy) / py, roll - settings.eyeRollDelta, fittedScale * push[3] / photoScale]);
        setBodyPose(aboutPhoto, [(x - ax) / px, (y - ay) / py, roll, fittedScale]);
      }
      const dissolve = motionClamp((local - pushEnd) / settings.aboutSettle[1][0], 0, 1);
      const t = motionClamp((ms - 1000 * settings.aboutSweepStartFrame / settings.fps) / settings.aboutSweepMs, 0, 1);
      const sweep = t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
      bridge.style.opacity = 1 - dissolve;
      aboutFrame.style.opacity = dissolve;
      about.style.setProperty("--body-panel", String(1 - sweep));
      if (local >= pushEnd + settleEnd[0] && t === 1) {
        clear();
        return;
      }
    } else {
      const limit = settings.contactCrop.at(-1);
      const pose = motionCurve(settings.contactCrop, local);
      setBodyPose(eyeCrop, [pose[0] - limit[1], pose[1] - limit[2], pose[2] - limit[3], pose[3] / limit[4]]);
      if (local >= limit[0]) {
        clear();
        return;
      }
    }
    motionFrames.request(update, now);
  }

  function resetAim() {
    aim.fill(0);
    look.fill(0);
    homeImage.style.removeProperty("transform");
  }

  function recede() {
    if (reduced.matches) return;
    const { x, y, roll, zoom } = settings.home;
    change = {
      kind: "recede",
      start: performance.now(),
      from: [-x * look[0], y * look[1], roll * look[0], 1 + zoom * Math.abs(look[1])]
    };
    motionFrames.request(update);
  }

  function finishAboutFilm(immediate = false) {
    if (change?.kind !== "about-film") return;
    const { reveal } = change;
    clear();
    if (immediate) {
      reveal?.();
    } else {
      // Trigger odometers & focus near the end of the 1.4s sweep, matching Ou().textAt = 1.0s
      revealTimer = setTimeout(() => {
        if (root.dataset.screen === "about") reveal?.();
      }, 650);
    }
  }

  function updateAboutFilm(now) {
    const run = change;
    if (!run || run.kind !== "about-film") return;

    if (film.currentTime !== run.lastTime) {
      run.lastTime = film.currentTime;
      run.lastAdvance = now;
      if (film.currentTime > 0.14 && about.style.getPropertyValue("--film-stage-ready") !== "1") {
        about.style.setProperty("--film-stage-ready", "1");
        root.classList.remove("transition-hero-about", "is-transitioning");
      }
    }

    const rate = film.playbackRate || settings.aboutFilm.playbackRate || 1.3;
    const remaining = film.duration ? (film.duration - film.currentTime) / rate : Infinity;

    if (film.ended || remaining <= (settings.aboutFilm.overlapSec ?? 0.08)) {
      finishAboutFilm(false);
      return;
    }

    if (now - run.lastAdvance > settings.aboutFilm.stallMs) {
      finishAboutFilm(false);
      return;
    }

    motionFrames.request(update, now);
  }

  function playAboutFilm(revealAbout) {
    if (!film) {
      revealAbout?.();
      return false;
    }
    about.dataset.aboutFilm = "";
    about.style.setProperty("--about-vignette", "0");
    about.style.setProperty("--film-stage-ready", "0");
    aboutFrame.style.removeProperty("opacity");
    aboutPhoto.style.removeProperty("transform");
    aboutPanel.inert = true;

    film.preload = "auto";
    film.muted = true;
    film.currentTime = 0;
    film.playbackRate = settings.aboutFilm.playbackRate;
    film.style.transition = `opacity ${settings.aboutFilm.cutMs || 300}ms linear`;
    film.style.opacity = "0";
    film.hidden = false;

    const run = { kind: "about-film", lastTime: 0, lastAdvance: performance.now(), reveal: revealAbout };
    change = run;

    film.play().then(() => {
      if (change !== run) return;
      requestAnimationFrame(() => {
        if (change !== run) return;
        film.style.opacity = "1";
      });
    }).catch(() => {
      if (change === run) finishAboutFilm(true);
    });
    motionFrames.request(update);
    return true;
  }

  if (film) {
    film.addEventListener("ended", () => {
      if (change?.kind !== "about-film" || film.hidden) return;
      finishAboutFilm(false);
    });
    film.addEventListener("error", () => {
      if (change?.kind === "about-film") finishAboutFilm(true);
    });
    film.lastElementChild?.addEventListener("error", () => {
      if (change?.kind === "about-film") finishAboutFilm(true);
    });
  }

  function route({ initial, revealAbout }) {
    const next = root.dataset.screen;
    if (next === screen) return change?.kind === "about-film";
    const previous = screen;
    screen = next;
    clear();
    resetAim();
    if (reduced.matches || initial) return false;
    if (next === "about" && previous === "hero") {
      return playAboutFilm(revealAbout);
    }
    if (next === "about") {
      revealAbout?.();
      return false;
    } else if (next === "contacts" && previous === "about") {
      change = { kind: "contact", start: performance.now() };
      motionFrames.request(update);
    }
    return false;
  }

  function aboutScroll(top) {
    if (screen !== "about" || reduced.matches || !narrow.matches) return;
    const progress = motionClamp(top / (settings.aboutSweepDistance * innerHeight), 0, 1);
    // The editable copy slides over the portrait. The smaller eye shift keeps
    // the visible portion of the image framed during a narrow-screen scroll.
    aboutPhoto.style.translate = `0 ${progress * (settings.aboutSettle.at(-1)[2] / settings.reviewHeight) * 100}vh`;
  }

  window.addEventListener("pointermove", (event) => {
    if (!pointer.matches || event.pointerType !== "mouse" || reduced.matches || screen !== "hero" || root.dataset.intro || change) return;
    aim[0] = motionClamp(2 * event.clientX / innerWidth - 1, -1, 1);
    aim[1] = motionClamp(1 - 2 * event.clientY / innerHeight, -1, 1);
    motionFrames.request(update);
  }, { passive: true });
  function center() {
    if (screen !== "hero" || change) return;
    aim.fill(0);
    motionFrames.request(update);
  }
  window.addEventListener("pointerout", (event) => { if (!event.relatedTarget) center(); });
  window.addEventListener("blur", center);
  window.addEventListener("resize", measureOrigins);
  if (homeImage) homeImage.addEventListener("load", measureOrigins);
  if (aboutPhoto) aboutPhoto.addEventListener("load", measureOrigins);
  if (bridge) bridge.addEventListener("load", measureOrigins);
  reduced.addEventListener("change", () => {
    if (change?.kind === "about-film") finishAboutFilm();
    else clear();
    resetAim();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && change?.kind === "about-film") finishAboutFilm();
  });
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && change?.kind === "about-film") finishAboutFilm();
  });
  narrow.addEventListener("change", () => {
    if (!narrow.matches) aboutPhoto.style.removeProperty("translate");
  });
  measureOrigins();
  return { recede, route, aboutScroll };
}

function createPanelScroll({
  element, active, follow, spring, dragAllowed, linePx = 40, snapPx, snapSpeed, onScroll = () => {}
}) {
  const settings = portfolioMotion.scroll;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let position = element.scrollTop;
  let target = position;
  let velocity = 0;
  let written = position;
  let drag;
  let running = false;
  const maxScroll = () => Math.max(0, element.scrollHeight - element.clientHeight);
  const bound = (top) => motionClamp(top, 0, maxScroll());

  function stop() {
    running = false;
    motionFrames.cancel(draw);
    position = target = written = element.scrollTop;
    velocity = 0;
  }

  function draw(now, seconds) {
    if (!active() || reduced.matches) {
      stop();
      return;
    }
    if (!drag?.active) target = bound(target);
    if (spring()) {
      const rate = drag?.active ? settings.dragRate : settings.glideRate;
      ({ position, velocity } = dampedStep(position, velocity, target, rate, seconds));
    } else {
      position += (target - position) * motionFollow(follow, seconds);
    }
    const threshold = snapPx ?? (spring() ? settings.springSnapPx : settings.snapPx);
    const close = Math.abs(position - target) < threshold;
    running = drag?.active || !close || Math.abs(velocity) >= (snapSpeed ?? settings.snapSpeed);
    if (!running) {
      position = target;
      velocity = 0;
    }
    element.scrollTo({ top: bound(position), behavior: "instant" });
    written = element.scrollTop;
    onScroll(written);
    if (running) motionFrames.request(draw, now);
  }

  element.addEventListener("wheel", (event) => {
    if (reduced.matches || !active() || event.defaultPrevented || !event.cancelable || event.ctrlKey ||
        event.shiftKey || Math.abs(event.deltaX) > Math.abs(event.deltaY) ||
        event.target.closest("textarea, select, [contenteditable=true]") || !maxScroll()) return;
    const units = event.deltaMode;
    const factor = units === WheelEvent.DOM_DELTA_LINE ? linePx : units === WheelEvent.DOM_DELTA_PAGE ? innerHeight : 1;
    event.preventDefault();
    if (!running) stop();
    target = bound(target + event.deltaY * factor);
    running = true;
    motionFrames.request(draw);
  }, { passive: false });

  element.addEventListener("scroll", () => {
    if (element.scrollTop !== written) stop();
    if (active()) onScroll(element.scrollTop);
  }, { passive: true });
  reduced.addEventListener("change", stop);

  if (!dragAllowed) return;
  element.addEventListener("pointerdown", (event) => {
    if (!active() || reduced.matches || !dragAllowed() || !maxScroll() || !event.isPrimary ||
        event.pointerType !== "touch" || event.target.closest("textarea, select, input, [contenteditable=true]")) return;
    drag = { id: event.pointerId, start: element.scrollTop, y: event.clientY, lastY: event.clientY, time: event.timeStamp, speed: 0 };
  });
  element.addEventListener("pointermove", (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    const distance = drag.y - event.clientY;
    if (!drag.active) {
      if (Math.abs(distance) < portfolioMotion.strip.dragThresholdPx) return;
      stop();
      drag.active = true;
      element.setPointerCapture(event.pointerId);
    }
    const desired = drag.start + distance;
    const edge = bound(desired);
    target = edge + (desired - edge) * settings.overscroll;
    const seconds = (event.timeStamp - drag.time) / 1000;
    if (seconds > 0) drag.speed = (drag.lastY - event.clientY) / seconds;
    drag.lastY = event.clientY;
    drag.time = event.timeStamp;
    motionFrames.request(draw);
  });
  function release(event) {
    if (!drag || event.pointerId !== drag.id) return;
    if (drag.active) {
      const push = event.type === "pointerup" && event.timeStamp - drag.time <= settings.flingIdleMs
        ? drag.speed * settings.fling : 0;
      target = bound(target + push);
      motionFrames.request(draw);
    }
    drag = undefined;
  }
  window.addEventListener("pointerup", release);
  window.addEventListener("pointercancel", release);
  element.addEventListener("lostpointercapture", (event) => {
    // Acquiring capture from the touched descendant first fires that descendant's loss.
    if (event.target === element) release(event);
  });
}

function attachPanelScrolling(body) {
  const root = document.documentElement;
  const narrow = matchMedia("(max-width: 900px)");
  const settings = portfolioMotion.scroll;
  const on = (screen) => () => root.dataset.screen === screen;
  const about = document.querySelector(".about-panel-scroll");
  const contact = document.querySelector(".contact-screen");
  const caseMedia = document.querySelector(".case-media-stage");
  const grid = document.querySelector(".project-list");
  createPanelScroll({
    element: about, active: on("about"), follow: settings.aboutFollow, spring: () => narrow.matches,
    dragAllowed: () => narrow.matches, onScroll: body.aboutScroll,
    snapPx: settings.snapPx, snapSpeed: settings.aboutSnapSpeed, linePx: settings.panelLinePx
  });
  createPanelScroll({
    element: contact, active: on("contacts"), follow: settings.contactFollow,
    spring: () => false, linePx: settings.panelLinePx
  });
  createPanelScroll({
    element: caseMedia, active: on("case"), spring: () => true, dragAllowed: () => true
  });
  createPanelScroll({
    element: grid, active: () => root.dataset.screen === "portfolio" && grid.dataset.layout === "grid",
    spring: () => true
  });
}
