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

// Preserve the projective part of the pointer pose across both route handoffs.
function fadeHomeMatrix(matrix, weight) {
  const identity = [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1];
  const values = matrix.toFloat64Array().map((v,i) => identity[i] + (v-identity[i])*weight);
  return `matrix3d(${values.join(",")})`;
}

function createBodyMotion() {
  const root = document.documentElement;
  const homeImage = document.querySelector(".backdrop-img");
  const about = document.querySelector(".about-screen");
  const aboutPanel = about.querySelector(".about-sweep-panel");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const pointer = matchMedia("(pointer: fine) and (hover: hover)");
  const settings = portfolioMotion.body;
  const aim = [0, 0];
  const look = [0, 0];
  const pointerPosition = [0, 0];
  let homeRestoreStart;
  let heldLook = [0, 0];
  let screen = root.dataset.screen;
  let change;
  const plane = document.querySelector(".shot-plane");
  const shot = createHomeShot(root, aboutPanel, reduced);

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
    if (origin(homeImage, settings.homeOrigin)) plane.style.transformOrigin = homeImage.style.transformOrigin;
  }

  function clear() {
    change = undefined;
    homeRestoreStart = undefined;
    root.classList.remove("transition-hero-about", "is-transitioning");
    delete root.dataset.galleryFlight;
    motionFrames.cancel(update);
    plane.style.removeProperty("transform");
    if (aboutPanel) aboutPanel.inert = false;
  }

  function update(now, elapsed) {
    if (reduced.matches || root.dataset.intro) {
      clear();
      return;
    }
    if (!change && screen === "hero" && !shot.moving) {
      const follow = motionFollow(settings.home.followAt60Hz, elapsed);
      let moving = false;
      for (let i = 0; i < look.length; i += 1) {
        const difference = aim[i] - look[i];
        if (Math.abs(difference) <= portfolioMotion.pointer.snap) look[i] = aim[i];
        else {
          look[i] += difference * follow;
          moving = true;
        }
      }
      const {limit, fov, relief} = settings.home;
      let strength = 1;
      if (homeRestoreStart !== undefined) {
        const timing = portfolioMotion.route;
        const t = motionClamp((now-homeRestoreStart)*timing.speed/(1000*timing.pullBack*1.4),0,1);
        strength = t<.5 ? 4*t*t*t : 1-4*(1-t)**3;
        if (t===1) homeRestoreStart=undefined;
        else moving=true;
      }
      const yaw = look[0] * limit * strength, pitch = look[1] * limit * strength;
      const radians = Math.PI/180;
      const distance = plane.clientHeight / (2*Math.tan(fov*radians/2));
      const dx = -Math.sin(yaw*radians)*relief*plane.clientHeight/2;
      const dy = Math.sin(pitch*radians)*relief*plane.clientHeight/2;
      // Orbit at a fixed focal length. The stationary photo fills the narrow
      // edges uncovered by projection while the face keeps its apparent size.
      plane.style.transform = `perspective(${distance}px) translate3d(${dx}px,${dy}px,0) rotateX(${pitch}deg) rotateY(${-yaw}deg)`;
      if (moving) motionFrames.request(update, now);
      return;
    }
    if (!change) return;

    const ms = now - change.start;
    const local = ms * settings.fps / 1000;
    if (change.kind === "recede") {
      const pose = motionCurve(settings.recede, local);
      const weight = 1 - motionClamp(local / settings.recede.at(-1)[0], 0, 1);
      setBodyPose(plane, pose);
      if (change.from && weight) plane.style.transform += " " + fadeHomeMatrix(change.from, weight);
      if (local >= settings.recede.at(-1)[0]) return;

    }
    motionFrames.request(update, now);
  }

  function resetAim() {
    aim.fill(0);
    look.fill(0);
    plane.style.removeProperty("transform");
  }

  function recede() {
    if (reduced.matches) return;
    const matrix = getComputedStyle(plane).transform;
    change = {
      kind: "recede",
      start: performance.now(),
      from: matrix === "none" ? null : new DOMMatrix(matrix)
    };
    motionFrames.request(update);
  }

  function route({ initial, revealAbout }) {
    const next = root.dataset.screen;
    if (!initial && next === screen) {
      if (next === "hero" && change?.kind === "recede") {
        clear();
        motionFrames.request(update);
      }
      return shot.moving;
    }
    const previous = screen;
    screen = next;
    // Keep the live pointer pose through the first presented Home frame.
    const pose = {css:plane.style.transform, matrix:getComputedStyle(plane).transform};
    if (previous === "hero" && next === "about" && !shot.moving) heldLook = [...look];
    clear();
    resetAim();
    if (previous === "about" && next === "hero") {
      for (let i=0; i<look.length; i++) look[i] = aim[i] = heldLook[i];
    }
    if (next === "about" || next === "hero") {
      root.toggleAttribute("data-shot-gallery", next === "about" && ["portfolio","case"].includes(previous));
      const animate = !initial && (next === "about"
        ? ["hero","portfolio","case"].includes(previous) : previous === "about");
      if (animate && previous === "portfolio" && !reduced.matches) {
        root.dataset.galleryFlight = "";
        const flight = document.querySelector(".work-stage").animate(
          [{scale:1,opacity:1},{scale:.72,opacity:0}],
          {duration:settings.aboutFilm.galleryExitMs,easing:"cubic-bezier(.55,.085,.68,.53)"});
        flight.finished.then(() => delete root.dataset.galleryFlight, () => {});
      }
      return shot.route(next, animate, revealAbout, previous === "hero" ? pose : null);
    }
    shot.leave();
    heldLook = [0, 0];

    return false;
  }

  function aboutScroll() {
    // No-op: portrait scrolling removed with the film approach
  }

  window.addEventListener("pointermove", (event) => {
    if (!pointer.matches || event.pointerType !== "mouse" || reduced.matches) return;
    pointerPosition[0] = motionClamp(2 * event.clientX / innerWidth - 1, -1, 1);
    pointerPosition[1] = motionClamp(1 - 2 * event.clientY / innerHeight, -1, 1);
    if (screen !== "hero" || root.dataset.intro || (root.dataset.homeContact && root.dataset.contactStage!=="restore") || change || shot.moving) return;
    [aim[0],aim[1]]=pointerPosition;
    motionFrames.request(update);
  }, { passive: true });
  function center() {
    pointerPosition.fill(0);
    if (screen !== "hero" || change || shot.moving) return;
    aim.fill(0);
    motionFrames.request(update);
  }
  window.addEventListener("pointerout", (event) => { if (!event.relatedTarget) center(); });
  window.addEventListener("blur", center);
  window.addEventListener("resize", measureOrigins);
  if (homeImage) homeImage.addEventListener("load", measureOrigins);
  reduced.addEventListener("change", () => {
    clear();
    resetAim();
  });
  measureOrigins();
  function restoreHome() {
    homeRestoreStart=performance.now();
    for (let i=0;i<2;i++) aim[i]=look[i]=pointerPosition[i];
    motionFrames.request(update);
  }
  return { recede, route, aboutScroll, restoreHome, contactFilm:shot.contactFilm, leaveFilm:shot.leave };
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
