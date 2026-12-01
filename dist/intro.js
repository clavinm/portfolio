// Stratified sampling places more points on lit, near surfaces. The atlas is
// bundled locally so direct-file previews and HTTP use the same sculpture.
function createIntroSurface(canvas, config, image) {
  if (typeof PortfolioThree === "undefined" || typeof introRelief === "undefined") return null;
  const { BufferGeometry, BufferAttribute, Points, RawShaderMaterial, Scene, Camera,
    Vector2, WebGLRenderer, GLSL3 } = PortfolioThree;
  let renderer;
  try {
    renderer = new WebGLRenderer({ canvas, alpha: true, premultipliedAlpha: false });
  } catch { return null; }

  const preset = config.sculpture;
  const { width, height, data } = introRelief;
  const field = Uint8Array.from(atob(data), char => char.charCodeAt(0));
  const mass = new Float64Array(width * height);
  let total = 0;
  for (let pixel = 0; pixel < mass.length; pixel++) {
    const tone = field[2*pixel] / 255;
    const depth = field[2*pixel+1] / 255;
    total += tone ** preset.density * depth ** preset.depthDensity;
    mass[pixel] = total;
  }
  const count = matchMedia("(max-width: 900px)").matches ? preset.countMobile : preset.count;
  const positions = new Float32Array(3 * count);
  const samples = new Float32Array(2 * count);
  let seed = 24301;
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  let pixel = 0;
  for (let i = 0; i < count; i++) {
    const threshold = (i + random()) * total / count;
    while (pixel < mass.length - 1 && mass[pixel] < threshold) pixel++;
    positions[3*i] = (pixel % width + random()) / width;
    positions[3*i+1] = (Math.floor(pixel / width) + random()) / height;
    positions[3*i+2] = field[2*pixel+1] / 255;
    samples[2*i] = field[2*pixel] / 255;
    samples[2*i+1] = random();
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  geometry.setAttribute("toneSeed", new BufferAttribute(samples, 2));
  const uniforms = {
    crop: {value: new Vector2()}, anchor: {value: new Vector2()}, clock: {value: 0},
    reveal: {value: 0}, clear: {value: 0}, radius: {value: 0},
    assemble: {value: preset.assemble}, flight: {value: preset.flight},
    relief: {value: preset.depthScale}, depthCurve: {value: preset.depthCurve},
    randomSize: {value: preset.sizeRandom}, brightness: {value: preset.brightness},
    settledInk: {value: preset.settledInk}
  };
  const material = new RawShaderMaterial({
    glslVersion: GLSL3, transparent: true, depthTest: false, depthWrite: false, uniforms,
    vertexShader: `
      precision highp float;
      in vec3 position;
      in vec2 toneSeed;
      uniform vec2 crop, anchor;
      uniform float clock, reveal, clear, radius, flight, assemble, relief, depthCurve, randomSize, brightness, settledInk;
      out float opacity;
      out float diameter;
      out float ink;
      void main() {
        float seed = toneSeed.y;
        float t = clamp((clock - seed * assemble) / flight, 0., 1.);
        if (t <= 0. || reveal <= 0. || clear >= 1.) {
          gl_Position = vec4(2.,2.,2.,1.); gl_PointSize = 1.; opacity = 0.; diameter = 1.; ink = 0.; return;
        }
        float depth = pow(position.z, depthCurve);
        vec2 finalXY = ((position.xy - anchor * (1.-crop)) / crop * 2.-1.) * vec2(1.,-1.);
        float distanceAtRest = 1.-(depth-.5)*relief;
        vec3 rest = vec3(finalXY * distanceAtRest, distanceAtRest);
        float remaining = pow(1.-t, 4.);
        float ray = 1.-1.04*remaining;
        float angle = fract(seed*7919.)*6.2831853;
        vec3 place = rest * ray;
        place.xy += normalize(finalXY + .35*vec2(cos(angle),sin(angle)) + .0001)
                    * .12 * remaining * remaining;
        place.xy += .06*vec2(sin(angle+clock*.25),cos(angle+clock*.25))*pow(remaining,1.5);
        gl_Position = vec4(place.xy,0.,place.z);
        float grain = mix(1., .35 + 2.4*pow(fract(seed*3571.),4.), randomSize);
        float sharp = radius * grain / max(place.z,.05);
        diameter = clamp(sharp,1.,radius*40.);
        gl_PointSize = diameter;
        float linearTone = pow(toneSeed.x,2.2);
        float tone = pow(linearTone*brightness / (1.+linearTone*(brightness-1.)), 1./2.2);
        float flare = .4*sin(t*3.14159265);
        ink = mix(1.,settledInk,smoothstep(.5,1.,reveal));
        opacity = min(1.,sharp*sharp) * mix(depth * (.15+.85*tone),1.,flare) *
                  smoothstep(0.,.12,t) * (1.-clear) * reveal;
      }`,
    fragmentShader: `
      precision highp float;
      in float opacity;
      in float diameter;
      in float ink;
      out vec4 color;
      void main() {
        float coverage = diameter <= 2. ? 1. : 1.-smoothstep(1.-2./diameter,1.,length(gl_PointCoord-.5)*2.);
        color = vec4(vec3(ink),clamp(opacity*coverage,0.,1.));
      }`
  });
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  const scene = new Scene();
  scene.add(points);
  const camera = new Camera();
  renderer.setClearColor(0,0);
  let visible = true;
  return {
    resize() {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h) return;
      renderer.setPixelRatio(devicePixelRatio);
      renderer.setSize(w,h,false);
      const ratio = (w/h) / (width/height);
      uniforms.crop.value.set(Math.min(1,ratio), Math.min(1,1/ratio));
      const [ax,ay] = getComputedStyle(image).objectPosition.split(" ").map(parseFloat);
      uniforms.anchor.value.set(ax/100,ay/100);
      uniforms.radius.value = preset.size * Math.sqrt(canvas.width*canvas.height/count);
    },
    draw(progress, clear, seconds) {
      const active = progress > 0 && clear < 1;
      if (active) {
        uniforms.clock.value = seconds;
        uniforms.reveal.value = progress;
        uniforms.clear.value = clear;
        renderer.render(scene,camera);
      } else if (visible) renderer.clear();
      visible = active;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      renderer.dispose();
    }
  };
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
  if (reduced.matches || !onHome() || document.hidden) {
    delete root.dataset.intro;
    return;
  }

  const config = portfolioMotion.intro;
  const inkSpread = document.querySelector("#name-liquid feMorphology");
  const inkBlur = document.querySelector("#name-liquid feGaussianBlur");
  const displacement = document.querySelector("#name-liquid feDisplacementMap");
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
    await Promise.race([
      Promise.all([document.fonts.ready, portrait.decode()]).then(() => true),
      new Promise((resolve) => { assetTimeout = setTimeout(() => resolve(false), config.assetWaitMs); })
    ]);
    if (!onHome() || document.hidden || reduced.matches) {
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
    const room = motionBezier(clamp((ms - config.room.startMs) / config.room.durationMs), config.room.ease);
    const photo = sample("portrait");
    const color = sample("color");
    root.style.setProperty("--portrait-reveal", photo);
    root.style.setProperty("--portrait-color", color);
    root.style.setProperty("--portrait-exposure", config.grayExposure + (1 - config.grayExposure) * room);
    root.style.setProperty("--room-reveal", room);
    root.style.setProperty("--masthead-reveal", sample("brand"));

    const nameExit = sample("nameExit");
    const distortion = Math.max(1 - sample("firstName"), nameExit);
    const em = parseFloat(getComputedStyle(name).fontSize);
    displacement.setAttribute("scale", String(em * distortion));
    inkSpread.setAttribute("radius", String(em * distortion * .08));
    inkBlur.setAttribute("stdDeviation", String(em * distortion * .025));
    for (const [key, ink] of Object.entries(inks)) {
      const entry = sample(key);
      const remaining = 1 - entry;
      const exit = ink.parentElement === name ? nameExit : 0;
      const liquid = ink.parentElement === name || ink.classList.contains("title-word");
      ink.style.setProperty("--ink-opacity", (liquid ? Math.min(1, entry * 5) : entry) * (1-exit));
      const clip = remaining + exit;
      ink.style.setProperty("--ink-clip", liquid || clip === 0 ? "none" : `inset(-.1em -.12em calc(${clip * 100}% - .1em) -.12em)`);
      ink.style.setProperty("--ink-shift", (remaining - exit) * config.inkLiftEm + "em");
      ink.style.setProperty("--ink-scale", liquid
        ? `1 ${Math.max(.12, entry * (1-exit))}`
        : 1 - (1 - config.inkScale) * remaining);
    }
    const arrowProgress = sample("arrow");
    arrow.style.setProperty("--intro-stroke", 1 - motionBezier(arrowProgress, config.arrowEase));
    arrow.style.setProperty("--intro-arrow-visibility", arrowProgress > 0 ? 1 : 0);
    surface?.draw(photo, 1 - (1 - color) * (1 - room), (localFrame - config.tracks.portrait[0] + 1) / config.fps);
  }

  const blank = "rgb(" + Array(3).fill(config.whiteField).join(" ") + ")";
  root.style.setProperty("--intro-field", blank);
  surface = createIntroSurface(canvas, config, portrait);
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
    if (ms === end) finish();
    else frame = requestAnimationFrame(tickIntro);
  }

  frame = requestAnimationFrame(tickIntro);
}

playHeroIntro();
