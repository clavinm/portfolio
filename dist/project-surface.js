function createProjectSurface(canvas, onStatus) {
  if (typeof PortfolioThree === "undefined" || !canvas.getContext("webgl2")) return null;
  const { Camera, GLSL3, Mesh, PlaneGeometry, RawShaderMaterial, Scene, TextureLoader, Vector2, WebGLRenderer } = PortfolioThree;
  let renderer;
  try {
    renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
  } catch {
    return null;
  }
  renderer.setClearColor(0, 0);

  // Apply the recorded screen-space lens to each card, including its alpha edges.
  // The oversize quad leaves room for the red and blue fringes outside the art.
  const vertexSource = `
    in vec2 uv;
    uniform vec2 uViewport, uSize;
    uniform float uCenter;
    out vec2 screenPoint;
    void main() {
      vec2 span = vec2(uSize.x + .029 * uViewport.x, uSize.y * 1.70);
      screenPoint = (uv - .5) * span + vec2(uCenter, 0.);
      gl_Position = vec4(2. * screenPoint / uViewport, 0., 1.);
    }`;
  const fragmentSource = `
    precision highp float;
    uniform sampler2D uImage;
    uniform vec2 uViewport, uSize;
    uniform float uCenter, uSpeed;
    in vec2 screenPoint;
    out vec4 fragColor;

    vec4 sampleCard(vec2 pos, float bias) {
      vec2 uv = (pos - vec2(uCenter, 0.)) / uSize;
      uv = vec2(.5 + uv.x, .5 - uv.y);
      vec4 pixel = texture(uImage, uv, bias);
      vec2 inside = step(vec2(0.), uv) * step(uv, vec2(1.));
      return pixel * inside.x * inside.y;
    }
    void main() {
      float radial = abs(screenPoint.x) * 2. / uViewport.x;
      // Keep the lens outside the playing video, even on narrow phones.
      float flatRadius = clamp(uSize.x / uViewport.x + .01, .7, .97);
      float edge = pow(clamp((radial - flatRadius) / (1. - flatRadius), 0., 1.), 3.);
      float flare = 1. + .65 * edge;
      float fringe = .029 * edge;
      float bias = edge * (3.1 + 1.8 * abs(uSpeed));
      vec2 p = vec2(screenPoint.x, screenPoint.y / flare);
      vec4 green = sampleCard(p, bias);
      vec4 red = sampleCard(p * vec2(1. - fringe * .5, 1. / (1. + fringe)), bias);
      vec4 blue = sampleCard(p * vec2(1. + fringe * .5, 1. / (1. - fringe)), bias);
      float alpha = max(green.a, max(red.a, blue.a));
      if (alpha == 0.) discard;
      fragColor = vec4(red.r, green.g, blue.b, alpha);
    }`;

  const scene = new Scene();
  const camera = new Camera();
  const geometry = new PlaneGeometry(1, 1);
  const loader = new TextureLoader();
  const meshes = new Map();
  const viewport = new Vector2();
  const size = new Vector2();
  const speed = { value: 0 };
  let ready = false;
  let pixelRatio;

  // Texture decoding can succeed even when the GPU rejects the program.
  renderer.debug.onShaderError = (gl, program, vertex, fragment) => {
    ready = false;
    onStatus(false);
    console.error("Gallery shader failed", gl.getProgramInfoLog(program),
      gl.getShaderInfoLog(vertex), gl.getShaderInfoLog(fragment));
  };

  async function loadTexture([id, source]) {
    const texture = await loader.loadAsync(source);
    texture.flipY = false;
    const material = new RawShaderMaterial({
      vertexShader: vertexSource, fragmentShader: fragmentSource, glslVersion: GLSL3,
      uniforms: {
        uViewport: { value: viewport }, uSize: { value: size }, uCenter: { value: 0 },
        uSpeed: speed, uImage: { value: texture }
      }
    });
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.visible = false;
    meshes.set(id, mesh);
    scene.add(mesh);
  }

  Promise.allSettled(Object.entries(projectTextureImages).map(loadTexture)).then(() => {
    ready = meshes.size > 0 && !renderer.getContext().isContextLost();
    onStatus(ready);
  });

  canvas.addEventListener("webglcontextlost", () => {
    ready = false;
    onStatus(false);
  });
  canvas.addEventListener("webglcontextrestored", () => {
    ready = meshes.size > 0;
    onStatus(ready);
  });

  return {
    hasTexture: id => meshes.has(id),
    draw(panels, width, height, cardWidth, cardHeight, movement) {
      if (!ready || !width || !height) return;
      const scale = Math.min(window.devicePixelRatio || 1, 2);
      if (pixelRatio !== scale || viewport.x !== width || viewport.y !== height) {
        pixelRatio = scale;
        viewport.set(width, height);
        renderer.setPixelRatio(scale);
        renderer.setSize(width, height, false);
      }

      size.set(cardWidth, cardHeight);
      speed.value = Math.tanh(movement);
      for (const mesh of meshes.values()) mesh.visible = false;
      for (const { id, x } of panels) {
        if (Math.abs(x) > (width + cardWidth) / 2 + 20) continue;
        const mesh = meshes.get(id);
        if (!mesh) continue;
        mesh.visible = true;
        mesh.material.uniforms.uCenter.value = x;
      }
      renderer.render(scene, camera);
    }
  };
}
