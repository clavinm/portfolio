function createProjectSurface(canvas, onStatus) {
  const gl = canvas.getContext("webgl", { alpha: true, antialias: true });
  if (!gl) return null;

  const vertexSource = `
    attribute vec2 aUv;
    uniform vec2 uViewport;
    uniform vec2 uSize;
    uniform float uCenter;
    uniform float uBend;
    varying vec2 vUv;
    varying float vEdge;

    void main() {
      float horizontal = (uCenter + (aUv.x - .5) * uSize.x) * 2.0 / uViewport.x;
      float edge = smoothstep(.18, 1.12, abs(horizontal));
      float flare = 1.0 + uBend * edge * edge;
      float x = horizontal + sign(horizontal) * .034 * edge * uBend / .58;
      float y = (.5 - aUv.y) * 2.0 * uSize.y * flare / uViewport.y;
      gl_Position = vec4(x, y, 0.0, 1.0);
      vUv = aUv;
      vEdge = edge;
    }
  `;
  const fragmentSource = `
    precision mediump float;
    uniform sampler2D uImage;
    uniform float uSpeed;
    varying vec2 vUv;
    varying float vEdge;

    void main() {
      float warp = vEdge * vEdge * .007;
      vec2 uv = vUv + vec2((vUv.y - .5) * uSpeed * warp, (vUv.y - .5) * warp);
      vec3 color = texture2D(uImage, uv).rgb;
      float reflection = .055 * pow(vEdge, 3.0) * (1.0 - vUv.y);
      color = color * (1.0 - .21 * vEdge) + reflection * vec3(.61, .94, 1.0);
      float side = min(vUv.x, 1.0 - vUv.x);
      color += vec3(.26, .69, .72) * .3 * vEdge * (1.0 - smoothstep(.0, .011, side));
      gl_FragColor = vec4(color, 1.0);
    }
  `;

  function shader(type, source) {
    const compiled = gl.createShader(type);
    gl.shaderSource(compiled, source);
    gl.compileShader(compiled);
    return gl.getShaderParameter(compiled, gl.COMPILE_STATUS) ? compiled : null;
  }

  const vertex = shader(gl.VERTEX_SHADER, vertexSource);
  const fragment = shader(gl.FRAGMENT_SHADER, fragmentSource);
  if (!vertex || !fragment) return null;

  const program = gl.createProgram();
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  gl.useProgram(program);

  // Each pair of vertices forms one column of the continuous ribbon surface.
  const subdivisions = 36;
  const vertices = [];
  for (let column = 0; column <= subdivisions; column += 1) {
    const u = column / subdivisions;
    vertices.push(u, 0, u, 1);
  }
  const geometry = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, geometry);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW);
  const uv = gl.getAttribLocation(program, "aUv");
  gl.enableVertexAttribArray(uv);
  gl.vertexAttribPointer(uv, 2, gl.FLOAT, false, 0, 0);

  const viewport = gl.getUniformLocation(program, "uViewport");
  const size = gl.getUniformLocation(program, "uSize");
  const center = gl.getUniformLocation(program, "uCenter");
  const bend = gl.getUniformLocation(program, "uBend");
  const speed = gl.getUniformLocation(program, "uSpeed");
  gl.uniform1i(gl.getUniformLocation(program, "uImage"), 0);
  gl.clearColor(0, 0, 0, 0);

  const textures = new Map();
  let ready = false;
  function loadTexture([id, source]) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => {
        try {
          const texture = gl.createTexture();
          gl.bindTexture(gl.TEXTURE_2D, texture);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
          gl.generateMipmap(gl.TEXTURE_2D);
          textures.set(id, texture);
          resolve();
        } catch (error) {
          reject(error);
        }
      };
      image.onerror = reject;
      image.src = source;
    });
  }

  Promise.all(Object.entries(projectTextureImages).map(loadTexture)).then(() => {
    ready = !gl.isContextLost();
    onStatus(ready);
  }, () => onStatus(false));

  canvas.addEventListener("webglcontextlost", () => {
    ready = false;
    onStatus(false);
  });

  return {
    draw(panels, width, height, cardWidth, movement) {
      if (!ready || !width || !height) return;
      const scale = Math.min(window.devicePixelRatio || 1, 2);
      const pixelWidth = Math.round(width * scale);
      const pixelHeight = Math.round(height * scale);
      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
      }
      gl.viewport(0, 0, pixelWidth, pixelHeight);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(viewport, width, height);
      gl.uniform2f(size, cardWidth, cardWidth * .6);
      gl.uniform1f(bend, width <= 760 ? .24 : .58);
      gl.uniform1f(speed, Math.max(-1, Math.min(1, movement * 4)));
      for (const { id, x } of panels) {
        if (Math.abs(x) > (width + cardWidth) / 2 + 20) continue;
        const texture = textures.get(id);
        if (!texture) continue;
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.uniform1f(center, x);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, vertices.length / 2);
      }
    }
  };
}
