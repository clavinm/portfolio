function createIntroSurface(canvas, title, heroBounds) {
  const gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: false });
  if (!gl) return null;

  const vertexSource = `
    attribute vec2 aPosition;
    varying vec2 vUv;
    void main() {
      vUv = vec2(aPosition.x * .5 + .5, .5 - aPosition.y * .5);
      gl_Position = vec4(aPosition, 0.0, 1.0);
    }
  `;
  const fragmentSource = `
    precision mediump float;
    uniform sampler2D uTitle;
    uniform vec2 uResolution;
    uniform float uProgress;
    varying vec2 vUv;

    float hash(vec2 point) {
      vec3 value = fract(vec3(point.xyx) * .1031);
      value += dot(value, value.yzx + 33.33);
      return fract((value.x + value.y) * value.z);
    }

    float noise(vec2 point) {
      vec2 cell = floor(point);
      vec2 part = fract(point);
      vec2 blend = part * part * (3.0 - 2.0 * part);
      return mix(mix(hash(cell), hash(cell + vec2(1.0, 0.0)), blend.x),
                 mix(hash(cell + vec2(0.0, 1.0)), hash(cell + 1.0), blend.x), blend.y);
    }

    void main() {
      float phase = uProgress;
      vec2 uv = vUv;
      float tide = noise(uv * vec2(6.0, 4.0) + vec2(phase * .64, -phase * .26));
      float fine = noise(uv * vec2(22.0, 16.0) + vec2(-phase, phase * .8));
      float grain = hash(floor(uv * min(uResolution, vec2(1400.0, 1000.0))));
      vec2 origin = (uv - vec2(.32, .48)) * vec2(1.0, .75);
      float field = length(origin) * .68 + tide * .22 + fine * .09;
      float front = mix(-.08, .94, smoothstep(.05, .88, phase));
      float developing = smoothstep(front - .14, front + .18, field + (grain - .5) * .22);
      float rim = (1.0 - smoothstep(.0, .16, abs(field - front))) * smoothstep(.1, .7, phase);
      float veilAlpha = developing * (1.0 - smoothstep(.82, .98, phase));
      vec3 slate = vec3(.037, .064, .079) + vec3(.018, .036, .042) * tide;
      slate += vec3(.075, .19, .19) * rim * smoothstep(.48, .99, grain) * .56;

      float flow = noise(uv * vec2(11.0, 8.0) + vec2(phase * 3.7, -phase * 1.9));
      float melt = (1.0 - smoothstep(.4, .88, phase)) * smoothstep(.04, .32, phase);
      vec2 distortion = vec2((tide - .5) * .05 + sin(uv.y * 55.0 + phase * 16.0) * .028,
                             (flow - .5) * .08 + sin(uv.x * 34.0 - phase * 14.0) * .026);
      vec2 landing = uv + distortion * melt - vec2((1.0 - smoothstep(.25, .82, phase)) * .016, 0.0);

      float titleAlphaMap = texture2D(uTitle, landing).a * smoothstep(.05, .72, phase + (fine - .5) * .08);
      float handoff = 1.0 - smoothstep(.86, .995, phase);
      float watery = melt;
      float glint = texture2D(uTitle, landing + vec2(.002, -.002) * watery).a * watery * smoothstep(.16, .72, phase) * .55;
      float titleAlpha = (titleAlphaMap + glint) * handoff;
      vec3 inkColor = mix(vec3(.96, .98, .97), vec3(.45, .91, .84), watery * .85);
      float alpha = titleAlpha + veilAlpha * (1.0 - titleAlpha);
      vec3 color = (inkColor * titleAlpha + slate * veilAlpha * (1.0 - titleAlpha)) / max(alpha, .001);
      gl_FragColor = vec4(color, alpha);
    }
  `;

  function compile(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
    gl.deleteShader(shader);
    return null;
  }

  const vertex = compile(gl.VERTEX_SHADER, vertexSource);
  const fragment = compile(gl.FRAGMENT_SHADER, fragmentSource);
  if (!vertex || !fragment) return null;
  const program = gl.createProgram();
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }

  const { width, height, left, top } = heroBounds;
  const scale = Math.min(window.devicePixelRatio || 1, 1.25, 1920 / width, 1200 / height);
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.useProgram(program);
  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, "aPosition");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  gl.uniform2f(gl.getUniformLocation(program, "uResolution"), canvas.width, canvas.height);
  const progressUniform = gl.getUniformLocation(program, "uProgress");

  const mask = document.createElement("canvas");
  mask.width = canvas.width;
  mask.height = canvas.height;
  const ink = mask.getContext("2d");
  if (!ink) return null;
  ink.scale(scale, scale);
  ink.fillStyle = "white";
  ink.textBaseline = "alphabetic";
  const words = [...title.querySelectorAll(".title-word")];
  const style = getComputedStyle(title);
  ink.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  if ("letterSpacing" in ink) ink.letterSpacing = style.letterSpacing;
  const baseline = (word) => word.querySelector(".title-baseline").getBoundingClientRect().bottom - top;
  for (const word of words) {
    const wordLeft = word.getBoundingClientRect().left - left;
    const wordBase = baseline(word);
    ink.fillText(word.textContent.trim(), wordLeft, wordBase);
  }

  function upload(unit, uniform) {
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, mask);
    gl.uniform1i(gl.getUniformLocation(program, uniform), unit);
    return texture;
  }

  const titleTexture = upload(0, "uTitle");

  return {
    draw(progress) {
      gl.uniform1f(progressUniform, progress);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
    dispose() {
      gl.deleteTexture(titleTexture);
      gl.deleteBuffer(quad);
      gl.deleteProgram(program);
    }
  };
}

async function playHeroIntro() {
  const hero = document.querySelector(".hero-screen, .hero");
  if (!hero) return;
  const title = hero.querySelector("h1");
  const canvas = hero.querySelector(".intro-surface");
  const skip = hero.querySelector(".intro-skip");
  const portrait = hero.querySelector(".portrait img") || document.querySelector(".backdrop-portrait img");
  if (!title || !canvas || !portrait) return;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const atOpening = () => !location.hash || location.hash === "#top";
  if (reduced.matches || !atOpening() || window.scrollY > 8) return;

  const { fontGateMs, enterMs, titleMs } = portfolioMotion.intro;
  hero.dataset.intro = "waiting";
  document.documentElement.dataset.intro = "waiting";
  let gate;
  let ready;
  try {
    ready = await Promise.race([
      Promise.all([document.fonts.ready, portrait.decode()]).then(() => true),
      new Promise((resolve) => { gate = setTimeout(() => resolve(false), fontGateMs); })
    ]);
  } catch {
    delete hero.dataset.intro;
    delete document.documentElement.dataset.intro;
    return;
  } finally {
    clearTimeout(gate);
  }
  delete hero.dataset.intro;
  delete document.documentElement.dataset.intro;
  if (!ready || reduced.matches || !atOpening() || window.scrollY > 8 || document.hidden) return;

  const surface = createIntroSurface(canvas, title, hero.getBoundingClientRect());
  if (!surface) return;

  const duration = enterMs + titleMs;
  const events = new AbortController();
  const options = { signal: events.signal };
  const start = performance.now();
  let frame;
  let running = true;
  canvas.hidden = false;
  skip.hidden = false;
  hero.dataset.intro = "playing";
  document.documentElement.dataset.intro = "playing";

  function finish() {
    if (!running) return;
    running = false;
    cancelAnimationFrame(frame);
    events.abort();
    const restoreFocus = document.activeElement === skip;
    canvas.hidden = true;
    skip.hidden = true;
    delete hero.dataset.intro;
    delete document.documentElement.dataset.intro;
    for (const property of ["--intro-title", "--intro-details", "--intro-color", "--intro-progress", "--intro-camera"]) {
      hero.style.removeProperty(property);
      document.documentElement.style.removeProperty(property);
    }
    surface.dispose();
    if (restoreFocus) {
      title.tabIndex = -1;
      title.focus({ preventScroll: true });
    }
  }

  function easeBetween(from, to, progress) {
    const ratio = Math.max(0, Math.min(1, (progress - from) / (to - from)));
    return ratio * ratio * (3 - 2 * ratio);
  }

  function draw(now) {
    const progress = Math.min(1, (now - start) / duration);
    surface.draw(progress);
    const cameraVal = String(1 + .075 * (1 - easeBetween(.2, .88, progress)));
    const colorVal = String(easeBetween(.2, .88, progress));
    const titleVal = String(easeBetween(.85, .995, progress));
    const detailsVal = String(easeBetween(.72, .96, progress));

    hero.style.setProperty("--intro-progress", String(progress));
    hero.style.setProperty("--intro-color", colorVal);
    hero.style.setProperty("--intro-camera", cameraVal);
    hero.style.setProperty("--intro-title", titleVal);
    hero.style.setProperty("--intro-details", detailsVal);

    document.documentElement.style.setProperty("--intro-progress", String(progress));
    document.documentElement.style.setProperty("--intro-camera", cameraVal);
    document.documentElement.style.setProperty("--intro-color", colorVal);
    document.documentElement.style.setProperty("--intro-title", titleVal);
    document.documentElement.style.setProperty("--intro-details", detailsVal);

    if (progress === 1) finish();
    else frame = requestAnimationFrame(draw);
  }

  skip.addEventListener("click", finish, options);
  reduced.addEventListener("change", finish, options);
  canvas.addEventListener("webglcontextlost", finish, options);
  window.addEventListener("resize", finish, options);
  window.addEventListener("scroll", () => {
    if (window.scrollY > 8) finish();
  }, { ...options, passive: true });
  window.addEventListener("hashchange", finish, options);
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape") finish();
  }, options);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) finish();
  }, options);

  draw(start);
}

playHeroIntro();
