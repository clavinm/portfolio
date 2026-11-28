function createIntroSurface(canvas, config) {
  if (typeof PortfolioThree === "undefined") return null;
  const { Camera, GLSL3, Mesh, PlaneGeometry, RawShaderMaterial, Scene, Vector2, WebGLRenderer } = PortfolioThree;
  let renderer;
  try {
    renderer = new WebGLRenderer({ canvas, alpha: true, premultipliedAlpha: false });
  } catch {
    return null;
  }

  const resolution = new Vector2();
  const portrait = { value: 0 };
  const clearDots = { value: 0 };
  const geometry = new PlaneGeometry(2, 2);
  const material = new RawShaderMaterial({
    glslVersion: GLSL3,
    uniforms: {
      uResolution: { value: resolution },
      uPortrait: portrait,
      uClearDots: clearDots,
      uDensity: { value: config.dotsPerHeight },
      uStrength: { value: config.dotStrength }
    },
    vertexShader: `
      in vec3 position;
      void main() {
        gl_Position = vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      precision highp float;
      uniform vec2 uResolution;
      uniform float uPortrait;
      uniform float uClearDots;
      uniform float uDensity;
      uniform float uStrength;
      out vec4 fragColor;

      void main() {
        vec2 tile = gl_FragCoord.xy * uDensity / uResolution.y;
        vec2 cell = floor(tile);
        float seed = fract(sin(dot(cell, vec2(93.21, 41.73))) * 43758.54);
        float dotMask = 1.0 - smoothstep(.11, .42, length(fract(tile) - .5));
        float develop = smoothstep(seed - .17, seed + .17, uPortrait);
        float alpha = dotMask * develop * uPortrait * (1.0 - uClearDots) * uStrength;
        fragColor = vec4(.66, .88, .92, alpha);
      }
    `
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  const scene = new Scene();
  scene.add(mesh);
  const camera = new Camera();
  renderer.setClearColor(0, 0);

  return {
    resize() {
      renderer.setPixelRatio(window.devicePixelRatio);
      renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
      renderer.getDrawingBufferSize(resolution);
    },
    draw(portraitProgress, clearProgress) {
      portrait.value = portraitProgress;
      clearDots.value = clearProgress;
      renderer.render(scene, camera);
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      renderer.dispose();
    }
  };
}

function introBezier(value, [x1, y1, x2, y2]) {
  if (value <= 0 || value >= 1) return value;
  const component = (t, p1, p2) => 3 * t * (1 - t) * ((1 - t) * p1 + t * p2) + t ** 3;
  let low = 0;
  let high = 1;
  for (let iteration = 0; iteration < 18; iteration += 1) {
    const t = (low + high) / 2;
    if (component(t, x1, x2) < value) low = t;
    else high = t;
  }
  return component((low + high) / 2, y1, y2);
}

async function playHeroIntro() {
  const root = document.documentElement;
  const hero = document.querySelector(".hero-screen");
  const portrait = document.querySelector(".backdrop-img");
  const header = document.querySelector(".site-header");
  const title = hero.querySelector(".hero-stage-title");
  const name = hero.querySelector(".intro-name");
  const canvas = hero.querySelector(".intro-surface");
  const skip = hero.querySelector(".intro-skip");
  const cue = hero.querySelector(".hero-scroll-prompt");
  const arrow = cue.querySelector("path");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const onHome = () => root.dataset.screen === "hero" && (!location.hash || location.hash === "#top") && window.scrollY === 0;
  if (reduced.matches || !onHome() || document.hidden) return;

  const config = portfolioMotion.intro;
  const openingFilm = document.querySelector(".opening-film");
  let openingStarted = false;
  let openingDone = false;
  function showSeatedFrame() {
    openingDone = true;
    openingFilm.hidden = true;
    openingFilm.pause();
    portrait.style.removeProperty("visibility");
  }
  function playEntrance() {
    openingStarted = true;
    openingFilm.play().then(() => {
      if (controls.signal.aborted) return;
      openingFilm.hidden = false;
      portrait.style.visibility = "hidden";
    }).catch(showSeatedFrame);
  }
  const [firstName, lastName] = name.querySelectorAll("span");
  const [portfolio, about, contact] = header.querySelectorAll("nav a");
  const inks = {
    firstName,
    lastName,
    roleFirst: title.querySelector('[data-word="mobile"]'),
    roleWeb: title.querySelector('[data-word="web"]'),
    roleLast: title.querySelector('[data-word="developer"]'),
    roleJoin: title.querySelector('[data-word="amp"]'),
    brand: header.querySelector(".wordmark"),
    portfolio,
    about,
    contact,
    cue: cue.querySelector("span")
  };

  const originalHeaderInert = header.inert;
  const originalCueInert = cue.inert;
  const controls = new AbortController();
  const options = { signal: controls.signal };
  const rootProperties = ["--intro-field", "--portrait-reveal", "--portrait-color", "--portrait-exposure", "--room-reveal", "--masthead-reveal"];
  const inkProperties = ["--ink-opacity", "--ink-clip", "--ink-shift", "--ink-scale"];
  let surface;
  let frame;
  let start;
  let assetTimeout;

  function finish() {
    if (controls.signal.aborted) return;
    controls.abort();
    showSeatedFrame();
    clearTimeout(assetTimeout);
    cancelAnimationFrame(frame);
    const moveFocus = document.activeElement === skip;
    name.hidden = true;
    skip.hidden = true;
    canvas.hidden = true;
    header.inert = originalHeaderInert;
    cue.inert = originalCueInert;
    delete hero.dataset.intro;
    delete root.dataset.intro;
    for (const property of rootProperties) root.style.removeProperty(property);
    for (const node of Object.values(inks)) {
      for (const property of inkProperties) node.style.removeProperty(property);
    }
    arrow.style.removeProperty("--intro-stroke");
    arrow.style.removeProperty("--intro-arrow-visibility");
    surface?.dispose();
    if (moveFocus && onHome()) title.focus({ preventScroll: true });
  }

  header.inert = true;
  cue.inert = true;
  skip.hidden = false;
  root.dataset.intro = "waiting";
  hero.dataset.intro = "waiting";

  openingFilm.preload = "auto";
  openingFilm.addEventListener("ended", showSeatedFrame, options);
  openingFilm.addEventListener("error", showSeatedFrame, options);
  skip.addEventListener("click", finish, options);
  reduced.addEventListener("change", finish, options);
  window.addEventListener("hashchange", finish, options);
  window.addEventListener("pagehide", finish, options);
  window.addEventListener("resize", () => surface?.resize(), options);
  window.addEventListener("scroll", () => { if (!onHome()) finish(); }, { ...options, passive: true });
  window.addEventListener("keydown", (event) => { if (event.key === "Escape") finish(); }, options);
  document.addEventListener("visibilitychange", () => { if (document.hidden) finish(); }, options);
  canvas.addEventListener("webglcontextlost", () => {
    canvas.hidden = true;
    surface?.dispose();
    surface = null;
  }, options);

  try {
    const ready = await Promise.race([
      Promise.all([document.fonts.ready, portrait.decode()]).then(() => true),
      new Promise((resolve) => { assetTimeout = setTimeout(() => resolve(false), config.assetWaitMs); })
    ]);
    if (!ready || !onHome() || document.hidden || reduced.matches) {
      finish();
      return;
    }
  } catch {
    finish();
    return;
  } finally {
    clearTimeout(assetTimeout);
  }
  if (controls.signal.aborted) return;

  const clamp = (value) => Math.min(1, Math.max(0, value));
  function apply(ms) {
    const clockFrame = ms * config.fps / 1000;
    const nearest = Math.round(clockFrame);
    // Subtracting rAF timestamps can put an integer sample a few ulps off its frame.
    const localFrame = Math.abs(nearest - clockFrame) < 1e-7 ? nearest : clockFrame;
    const sample = (key) => {
      const [first, last] = config.tracks[key];
      return clamp((localFrame - first + 1) / (last - first + 1));
    };
    const room = introBezier(clamp((ms - config.room.startMs) / config.room.durationMs), config.room.ease);
    const photo = sample("portrait");
    if (photo > 0 && !openingStarted) playEntrance();
    const color = sample("color");
    root.style.setProperty("--portrait-reveal", photo);
    root.style.setProperty("--portrait-color", color);
    root.style.setProperty("--portrait-exposure", config.grayExposure + (1 - config.grayExposure) * room);
    root.style.setProperty("--room-reveal", room);
    root.style.setProperty("--masthead-reveal", sample("brand"));

    const nameExit = sample("nameExit");
    for (const [key, ink] of Object.entries(inks)) {
      const entry = sample(key);
      const remaining = 1 - entry;
      const exit = ink.parentElement === name ? nameExit : 0;
      ink.style.setProperty("--ink-opacity", entry * (1 - exit));
      const clip = remaining + exit;
      ink.style.setProperty("--ink-clip", clip === 0 ? "none" : `inset(-.1em -.12em calc(${clip * 100}% - .1em) -.12em)`);
      ink.style.setProperty("--ink-shift", (remaining - exit) * config.inkLiftEm + "em");
      ink.style.setProperty("--ink-scale", 1 - (1 - config.inkScale) * remaining);
    }
    const arrowProgress = sample("arrow");
    arrow.style.setProperty("--intro-stroke", 1 - introBezier(arrowProgress, config.arrowEase));
    arrow.style.setProperty("--intro-arrow-visibility", arrowProgress > 0 ? 1 : 0);
    surface?.draw(photo, 1 - (1 - color) * (1 - room));
  }

  const blank = "rgb(" + Array(3).fill(config.whiteField).join(" ") + ")";
  root.style.setProperty("--intro-field", blank);
  surface = createIntroSurface(canvas, config);
  if (surface) {
    canvas.hidden = false;
    surface.resize();
  }
  name.hidden = false;
  apply(0);
  root.dataset.intro = "playing";
  hero.dataset.intro = "playing";

  function tickIntro(now) {
    start ??= now;
    const end = config.endFrame * 1000 / config.fps;
    const ms = Math.min(now - start, end);
    apply(ms);
    const timedOut = now - start >= end + portfolioMotion.body.aboutFilm.stallMs;
    if (ms === end && (openingDone || timedOut)) finish();
    else frame = requestAnimationFrame(tickIntro);
  }

  frame = requestAnimationFrame(tickIntro);
}

playHeroIntro();
