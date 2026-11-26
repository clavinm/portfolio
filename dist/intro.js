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
    uniform sampler2D uOpening;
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

      // Natural turbulence
      float tide = noise(uv * vec2(6.0, 4.0) + vec2(phase * .65, -phase * .28));
      float fine = noise(uv * vec2(22.0, 16.0) + vec2(-phase * 1.1, phase * .8));
      float flow = noise(uv * vec2(12.0, 8.5) + vec2(phase * 3.4, -phase * 1.8));
      float grain = hash(floor(uv * min(uResolution, vec2(1440.0, 900.0))) + floor(phase * 35.0));

      // 1. Shimmering Sand / Particle Field (outlines seated figure in center-right)
      vec2 figCenter = vec2(.60, .50);
      vec2 figDist = (uv - figCenter) * vec2(1.8, 1.0);
      float distBody = length(figDist);
      vec2 headDist = (uv - vec2(.60, .28)) * vec2(2.4, 1.8);
      float distHead = length(headDist);
      float bodyMask = smoothstep(.44, .06, distBody) + smoothstep(.16, .02, distHead) * .7;
      float figureField = bodyMask + tide * .15 + fine * .1;

      // Particle density grows during phase 0.12 -> 0.70, then dissolves as full photo emerges
      float particleGate = smoothstep(.12, .38, phase) * (1.0 - smoothstep(.62, .88, phase));
      float isParticle = step(.74, grain) * smoothstep(.16, .52, figureField);
      float particleAlpha = isParticle * particleGate * .75;
      vec3 particleColor = vec3(.90, .95, .98);

      // Dark background veil that clears as the photo warms up
      float darkVeil = (1.0 - smoothstep(.60, .92, phase)) * .97;

      // 2. Single-line Opening Name ("Clavin Moras")
      // Forms from liquid mercury ripple into sharp text on the left, holds steady, then melts away
      float openMelt = (1.0 - smoothstep(.14, .30, phase)) * smoothstep(.01, .09, phase);
      vec2 openDistort = vec2((tide - .5) * .042 + sin(uv.y * 48.0 + phase * 18.0) * .022,
                              (flow - .5) * .055 + sin(uv.x * 32.0 - phase * 14.0) * .018) * openMelt;
      float openSample = texture2D(uOpening, uv + openDistort).a;
      float openIn = smoothstep(.03, .22, phase + (fine - .5) * .08);
      float openOut = 1.0 - smoothstep(.54, .72, phase);
      float openAlpha = openSample * openIn * openOut;
      vec3 openColor = mix(vec3(.97, .99, 1.0), vec3(.60, .94, .90), openMelt * .75);

      // 3. Final Two-line Hero Title ("Clavin Moras.")
      // Emerges from liquid amber ripple and settles to exact DOM alignment
      float titleMelt = (1.0 - smoothstep(.72, .86, phase)) * smoothstep(.55, .70, phase);
      vec2 titleDistort = vec2((tide - .5) * .038 + sin(uv.y * 40.0 + phase * 15.0) * .020,
                               (flow - .5) * .050 + sin(uv.x * 28.0 - phase * 12.0) * .016) * titleMelt;
      float titleSample = texture2D(uTitle, uv + titleDistort).a;
      float titleIn = smoothstep(.56, .80, phase + (fine - .5) * .08);
      float titleGlint = texture2D(uTitle, uv + titleDistort + vec2(.002, -.002) * titleMelt).a * titleMelt * .55;
      float handoff = 1.0 - smoothstep(.90, .995, phase);
      float titleAlpha = (titleSample + titleGlint) * titleIn * handoff;
      vec3 titleColor = mix(vec3(.94, .81, .41), vec3(.98, .89, .52), titleMelt * .85);

      // Composite typography and particle field
      float textAlpha = max(openAlpha, titleAlpha);
      vec3 textColor = (titleAlpha > openAlpha) ? titleColor : openColor;

      float totalAlpha = max(textAlpha, max(particleAlpha, darkVeil * (1.0 - textAlpha)));
      vec3 finalColor = textColor * textAlpha + particleColor * particleAlpha * (1.0 - textAlpha);
      finalColor += vec3(.022, .033, .042) * darkVeil * (1.0 - textAlpha);

      gl_FragColor = vec4(finalColor, totalAlpha);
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
  const fontSize = parseFloat(style.fontSize);
  const leftPos = words[0].getBoundingClientRect().left - left;
  const baseline = (word) => word.querySelector(".title-baseline").getBoundingClientRect().bottom - top;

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

  // 1. Render uOpening: Single-line opening name on the left ("Clavin Moras")
  // Matching Piven Ilya in starting.mov: left-aligned, baseline around 44% height
  const openingSize = Math.max(34, Math.min(64, width * 0.046));
  ink.font = `600 ${openingSize}px ${style.fontFamily}`;
  if ("letterSpacing" in ink) ink.letterSpacing = `${openingSize * -0.03}px`;
  const openBaseY = height * 0.44;
  const openBaseX = Math.max(48, width * 0.075);
  ink.fillText("Clavin Moras", openBaseX, openBaseY);
  const openingTexture = upload(0, "uOpening");

  // 2. Render uTitle: Final split title in its exact DOM layout ("Mobile & Web" on left, "Developer" on right)
  ink.clearRect(0, 0, width, height);
  for (const word of words) {
    const wStyle = getComputedStyle(word);
    ink.font = `${wStyle.fontWeight} ${wStyle.fontSize} ${wStyle.fontFamily}`;
    if ("letterSpacing" in ink) ink.letterSpacing = wStyle.letterSpacing;
    const wRect = word.getBoundingClientRect();
    const wBase = word.querySelector(".title-baseline")?.getBoundingClientRect().bottom - top || (wRect.bottom - top);
    ink.fillText(word.textContent.trim(), wRect.left - left, wBase);
  }
  const titleTexture = upload(1, "uTitle");

  return {
    draw(progress) {
      gl.uniform1f(progressUniform, progress);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
    dispose() {
      gl.deleteTexture(openingTexture);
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
  skip.hidden = true;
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
    const cameraVal = String(1 + .065 * (1 - easeBetween(.25, .90, progress)));
    const colorVal = String(easeBetween(.45, .88, progress));
    const titleVal = String(easeBetween(.90, .995, progress));
    const detailsVal = String(easeBetween(.75, .96, progress));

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
