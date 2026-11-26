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
    uniform float uOpeningTravel;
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
      vec2 origin = (uv - vec2(.66, .45)) * vec2(1.0, .75);
      float field = length(origin) * .68 + tide * .22 + fine * .09;
      float front = mix(-.05, .82, smoothstep(.26, .89, phase));
      float developing = smoothstep(front - .1, front + .16, field + (grain - .5) * .22);
      float rim = (1.0 - smoothstep(.0, .155, abs(field - front))) * smoothstep(.25, .6, phase);
      float veilAlpha = developing * (1.0 - smoothstep(.84, .96, phase));
      vec3 slate = vec3(.037, .064, .079) + vec3(.018, .036, .042) * tide;
      slate += vec3(.075, .19, .19) * rim * smoothstep(.48, .99, grain) * .56;

      float sweep = smoothstep(.22, .58, phase);
      float firstMelt = sweep * (1.0 - smoothstep(.52, .67, phase));
      float finalMelt = smoothstep(.49, .61, phase) * (1.0 - smoothstep(.66, .90, phase));
      float flow = noise(uv * vec2(11.0, 8.0) + vec2(phase * 3.7, -phase * 1.9));
      vec2 distortion = vec2((tide - .5) * .06 + sin(uv.y * 55.0 + phase * 16.0) * .033,
                             (flow - .5) * .09 + sin(uv.x * 34.0 - phase * 14.0) * .031);
      vec2 compact = uv + vec2(sweep * uOpeningTravel, 0.0) + distortion * firstMelt;
      float opening = texture2D(uOpening, compact).a * smoothstep(.02, .16, phase);
      opening *= 1.0 - smoothstep(.42, .64, phase + (flow - .5) * .12);

      float arrival = smoothstep(.5, .86, phase);
      vec2 landing = uv + distortion * finalMelt - vec2((1.0 - arrival) * .023, (1.0 - arrival) * .038);
      float title = texture2D(uTitle, landing).a * smoothstep(.52, .77, phase + (fine - .5) * .072);
      float handoff = 1.0 - smoothstep(.9, .995, phase);
      float titleAlpha = max(opening, title) * handoff;
      float watery = max(firstMelt, finalMelt);
      float glint = texture2D(uTitle, landing + vec2(.002, -.002) * watery).a * watery * arrival * .48;
      titleAlpha = max(titleAlpha, glint * handoff);
      vec3 inkColor = mix(vec3(.95, .97, .96), vec3(.45, .91, .84), watery * .83);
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
  const fontSize = parseFloat(style.fontSize);
  const x = words[0].getBoundingClientRect().left - left;
  const baseline = (word) => word.querySelector(".title-baseline").getBoundingClientRect().bottom - top;
  const name = words.map((word) => word.textContent.trim()).join(" ");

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

  const openingSize = Math.max(29, Math.min(66, width * .112, fontSize * .54));
  ink.textAlign = "center";
  ink.font = `${style.fontWeight} ${openingSize}px ${style.fontFamily}`;
  if ("letterSpacing" in ink) ink.letterSpacing = `${openingSize * -.058}px`;
  const openingName = name.replace(/\.$/, "");
  ink.fillText(openingName, width / 2, height * .49);
  const openingOffset = Math.max(0, width / 2 - (x + ink.measureText(openingName).width / 2));
  gl.uniform1f(gl.getUniformLocation(program, "uOpeningTravel"), openingOffset / width * .65);
  const openingTexture = upload(0, "uOpening");

  ink.clearRect(0, 0, width, height);
  ink.textAlign = "start";
  ink.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  if ("letterSpacing" in ink) ink.letterSpacing = style.letterSpacing;
  for (const word of words) ink.fillText(word.textContent, word.getBoundingClientRect().left - left, baseline(word));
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
    const cameraVal = String(1 + .075 * (1 - easeBetween(.27, .91, progress)));
    const colorVal = String(easeBetween(.27, .87, progress));
    hero.style.setProperty("--intro-progress", String(progress));
    hero.style.setProperty("--intro-color", colorVal);
    hero.style.setProperty("--intro-camera", cameraVal);
    hero.style.setProperty("--intro-title", String(easeBetween(.9, .995, progress)));
    hero.style.setProperty("--intro-details", String(easeBetween(.73, .97, progress)));
    document.documentElement.style.setProperty("--intro-camera", cameraVal);
    document.documentElement.style.setProperty("--intro-color", colorVal);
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
