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

  const vertexSource = `
    in vec2 uv;
    uniform vec2 uViewport;
    uniform vec2 uSize;
    uniform float uCenter;
    uniform float uBend;
    out vec2 vUv;
    out float vEdge;

    void main() {
      float horizontal = (uCenter + (uv.x - .5) * uSize.x) * 2.0 / uViewport.x;
      float edge = smoothstep(.18, 1.12, abs(horizontal));
      float flare = 1.0 + uBend * edge * edge;
      float x = horizontal + sign(horizontal) * .034 * edge * uBend / .58;
      float y = (uv.y - .5) * 2.0 * uSize.y * flare / uViewport.y;
      gl_Position = vec4(x, y, 0.0, 1.0);
      vUv = vec2(uv.x, 1.0 - uv.y);
      vEdge = edge;
    }
  `;
  const fragmentSource = `
    precision mediump float;
    uniform sampler2D uImage;
    uniform float uSpeed;
    in vec2 vUv;
    in float vEdge;
    out vec4 fragColor;

    void main() {
      float warp = vEdge * vEdge * .007;
      vec2 uv = vUv + vec2((vUv.y - .5) * uSpeed * warp, (vUv.y - .5) * warp);
      vec3 color = texture(uImage, uv).rgb;
      float reflection = .055 * pow(vEdge, 3.0) * (1.0 - vUv.y);
      color = color * (1.0 - .21 * vEdge) + reflection * vec3(.61, .94, 1.0);
      float side = min(vUv.x, 1.0 - vUv.x);
      color += vec3(.26, .69, .72) * .3 * vEdge * (1.0 - smoothstep(.0, .011, side));
      fragColor = vec4(color, 1.0);
    }
  `;

  const scene = new Scene();
  const camera = new Camera();
  const geometry = new PlaneGeometry(1, 1, 36, 1);
  const loader = new TextureLoader();
  const meshes = new Map();
  const viewport = new Vector2();
  const size = new Vector2();
  const bend = { value: 0 };
  const speed = { value: 0 };
  let ready = false;
  let pixelRatio;

  async function loadTexture([id, source]) {
    const texture = await loader.loadAsync(source);
    texture.flipY = false;
    const material = new RawShaderMaterial({
      vertexShader: vertexSource, fragmentShader: fragmentSource, glslVersion: GLSL3,
      uniforms: {
        uViewport: { value: viewport }, uSize: { value: size }, uCenter: { value: 0 },
        uBend: bend, uSpeed: speed, uImage: { value: texture }
      }
    });
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.visible = false;
    meshes.set(id, mesh);
    scene.add(mesh);
  }

  Promise.all(Object.entries(projectTextureImages).map(loadTexture)).then(() => {
    ready = !renderer.getContext().isContextLost();
    onStatus(ready);
  }, () => onStatus(false));

  canvas.addEventListener("webglcontextlost", () => {
    ready = false;
    onStatus(false);
  });
  canvas.addEventListener("webglcontextrestored", () => {
    ready = meshes.size === Object.keys(projectTextureImages).length;
    onStatus(ready);
  });

  return {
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
      bend.value = width <= 760 ? .24 : .58;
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
