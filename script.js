import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js";
import QRCode from "https://cdn.jsdelivr.net/npm/qrcode@1.5.4/+esm";

// ============================================================================
// 1. AXON-STYLE GPU PARTICLE CLOUD + FLUID SPLAT SIMULATION
// ============================================================================
function initAxonBackground() {
  const canvas = document.getElementById("axon-canvas");
  if (!canvas) return null;

  const isMobile = window.innerWidth < 760 || window.matchMedia("(pointer: coarse)").matches;
  const PARTICLE_COUNT = isMobile ? 16384 : 131072;

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: "high-performance",
    alpha: false,
  });
  renderer.setClearColor(0x000000, 1);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(
    55,
    window.innerWidth / window.innerHeight,
    0.1,
    100
  );
  camera.position.set(0, 0, 5.4);

  const SIM_RES = 128;
  const rtOptions = {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    type: THREE.HalfFloatType,
    depthBuffer: false,
    stencilBuffer: false,
  };
  let fluidA = new THREE.WebGLRenderTarget(SIM_RES, SIM_RES, rtOptions);
  let fluidB = new THREE.WebGLRenderTarget(SIM_RES, SIM_RES, rtOptions);

  const orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quadGeo = new THREE.PlaneGeometry(2, 2);

  const splatMat = new THREE.ShaderMaterial({
    uniforms: {
      uTarget: { value: null },
      uPoint: { value: new THREE.Vector2(0.5, 0.5) },
      uForce: { value: new THREE.Vector2(0, 0) },
      uRadius: { value: 0.045 },
      uColorMix: { value: 0.0 },
      uEnergy: { value: 0.5 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec2 vUv;
      uniform sampler2D uTarget;
      uniform vec2 uPoint;
      uniform vec2 uForce;
      uniform float uRadius;
      uniform float uColorMix;
      uniform float uEnergy;

      void main() {
        vec4 base = texture2D(uTarget, vUv);
        vec2 diff = vUv - uPoint;
        float dist2 = dot(diff, diff);
        float splat = exp(-dist2 / max(uRadius * uRadius, 0.0001));

        vec2 vel = base.xy + uForce * splat;
        float whiteE = min(1.5, base.z + splat * uEnergy * (1.0 - uColorMix));
        float lavE   = min(1.5, base.w + splat * uEnergy * uColorMix);

        gl_FragColor = vec4(clamp(vel, -4.0, 4.0), whiteE, lavE);
      }
    `,
    depthTest: false,
    depthWrite: false,
  });

  const advectMat = new THREE.ShaderMaterial({
    uniforms: {
      uSource: { value: null },
      uTexel: { value: new THREE.Vector2(1 / SIM_RES, 1 / SIM_RES) },
      uDt: { value: 0.016 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec2 vUv;
      uniform sampler2D uSource;
      uniform vec2 uTexel;
      uniform float uDt;

      void main() {
        vec4 cur = texture2D(uSource, vUv);
        vec2 backUv = clamp(vUv - cur.xy * uDt * 0.22, 0.0, 1.0);
        vec4 adv = texture2D(uSource, backUv);

        vec4 n = texture2D(uSource, clamp(backUv + vec2(0.0, uTexel.y), 0.0, 1.0));
        vec4 s = texture2D(uSource, clamp(backUv - vec2(0.0, uTexel.y), 0.0, 1.0));
        vec4 e = texture2D(uSource, clamp(backUv + vec2(uTexel.x, 0.0), 0.0, 1.0));
        vec4 w = texture2D(uSource, clamp(backUv - vec2(uTexel.x, 0.0), 0.0, 1.0));
        vec4 diffused = mix(adv, (n + s + e + w) * 0.25, 0.14);

        diffused.xy *= 0.965;
        diffused.zw *= 0.955;
        gl_FragColor = diffused;
      }
    `,
    depthTest: false,
    depthWrite: false,
  });

  const simScene = new THREE.Scene();
  const simQuad = new THREE.Mesh(quadGeo, advectMat);
  simScene.add(simQuad);

  function applySplat(uvX, uvY, fx, fy, radius, colorMix, energy) {
    splatMat.uniforms.uTarget.value = fluidA.texture;
    splatMat.uniforms.uPoint.value.set(uvX, uvY);
    splatMat.uniforms.uForce.value.set(fx, fy);
    splatMat.uniforms.uRadius.value = radius;
    splatMat.uniforms.uColorMix.value = colorMix;
    splatMat.uniforms.uEnergy.value = energy;

    simQuad.material = splatMat;
    renderer.setRenderTarget(fluidB);
    renderer.render(simScene, orthoCam);
    renderer.setRenderTarget(null);

    const tmp = fluidA;
    fluidA = fluidB;
    fluidB = tmp;
  }

  const positions = new Float32Array(PARTICLE_COUNT * 3);
  const seeds = new Float32Array(PARTICLE_COUNT * 3);

  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const i3 = i * 3;
    const angle = Math.random() * Math.PI * 2;
    const radius = 1.45 + Math.pow(Math.random(), 0.72) * 2.45;
    const heightSpread = (Math.random() - 0.5) * 1.45 * (0.4 + 0.6 * (radius / 3.9));

    positions[i3] = Math.cos(angle) * radius * 1.18;
    positions[i3 + 1] = Math.sin(angle) * radius * 0.78 + heightSpread * 0.35;
    positions[i3 + 2] = heightSpread + (Math.random() - 0.5) * 0.9;

    seeds[i3] = Math.random();
    seeds[i3 + 1] = Math.random();
    seeds[i3 + 2] = Math.random() > 0.62 ? 1.0 : 0.0;
  }

  const particleGeo = new THREE.BufferGeometry();
  particleGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  particleGeo.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 3));

  const particleMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uFluid: { value: fluidA.texture },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aSeed;
      uniform float uTime;
      uniform sampler2D uFluid;
      uniform float uPixelRatio;

      varying float vAlpha;
      varying float vLavender;
      varying float vEnergy;

      void main() {
        vec3 pos = position;

        float angle = uTime * (0.04 + aSeed.x * 0.035);
        float c = cos(angle);
        float s = sin(angle);
        pos.xy = mat2(c, -s, s, c) * pos.xy;
        pos.z += sin(uTime * 0.7 + aSeed.y * 6.2831) * 0.14;

        vec4 clip = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
        vec2 screenUv = clamp((clip.xy / max(clip.w, 0.001)) * 0.5 + 0.5, 0.0, 1.0);
        vec4 fluid = texture2D(uFluid, screenUv);

        pos.xy += fluid.xy * (0.38 + aSeed.x * 0.35);
        pos.z += (fluid.z + fluid.w) * 0.25 * (aSeed.y - 0.5);

        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mvPosition;

        float centerDist = length(pos.xy * vec2(0.85, 1.25));
        float hollowFade = smoothstep(0.95, 1.75, centerDist);

        float energy = clamp(fluid.z + fluid.w, 0.0, 1.5);
        vAlpha = hollowFade * (0.28 + aSeed.y * 0.36 + energy * 0.35);
        vLavender = clamp(aSeed.z + fluid.w * 0.85 - fluid.z * 0.25, 0.0, 1.0);
        vEnergy = energy;

        float baseSize = (isinf(mvPosition.z) ? 1.0 : (5.5 / max(-mvPosition.z, 0.8))) * uPixelRatio;
        gl_PointSize = clamp(baseSize * (0.65 + aSeed.x * 0.65 + energy * 0.45), 1.0, 6.5);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying float vAlpha;
      varying float vLavender;
      varying float vEnergy;

      void main() {
        vec2 d = gl_PointCoord - vec2(0.5);
        float r = length(d);
        if (r > 0.5) discard;

        float glow = smoothstep(0.5, 0.05, r);
        vec3 whiteCol = vec3(0.95, 0.96, 1.0);
        vec3 lavCol = vec3(0.667, 0.533, 1.0);
        vec3 col = mix(whiteCol, lavCol, vLavender);
        col += vec3(0.15, 0.1, 0.25) * vEnergy;

        gl_FragColor = vec4(col, glow * vAlpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const points = new THREE.Points(particleGeo, particleMat);
  scene.add(points);

  let lastPointer = null;
  function handlePointerMove(clientX, clientY) {
    const uvX = clientX / window.innerWidth;
    const uvY = 1.0 - clientY / window.innerHeight;
    if (lastPointer) {
      const dx = (uvX - lastPointer.x) * 28.0;
      const dy = (uvY - lastPointer.y) * 28.0;
      if (Math.abs(dx) + Math.abs(dy) > 0.001) {
        applySplat(uvX, uvY, dx, dy, 0.05, 0.45, 0.55);
      }
    }
    lastPointer = { x: uvX, y: uvY };
  }

  window.addEventListener("mousemove", (e) => handlePointerMove(e.clientX, e.clientY), { passive: true });
  window.addEventListener(
    "touchmove",
    (e) => {
      if (e.touches[0]) handlePointerMove(e.touches[0].clientX, e.touches[0].clientY);
    },
    { passive: true }
  );

  window.addEventListener("resize", () => {
    const pr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(pr);
    renderer.setSize(window.innerWidth, window.innerHeight);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    particleMat.uniforms.uPixelRatio.value = pr;
  });

  let rafId = null;
  let lastTime = performance.now();
  let simTime = 0;

  function animate(now) {
    if (document.hidden) {
      rafId = null;
      return;
    }
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    simTime += dt;

    advectMat.uniforms.uSource.value = fluidA.texture;
    advectMat.uniforms.uDt.value = dt;
    simQuad.material = advectMat;
    renderer.setRenderTarget(fluidB);
    renderer.render(simScene, orthoCam);
    renderer.setRenderTarget(null);

    const tmp = fluidA;
    fluidA = fluidB;
    fluidB = tmp;

    particleMat.uniforms.uTime.value = simTime;
    particleMat.uniforms.uFluid.value = fluidA.texture;
    renderer.render(scene, camera);

    rafId = requestAnimationFrame(animate);
  }

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && rafId === null) {
      lastTime = performance.now();
      rafId = requestAnimationFrame(animate);
    }
  });

  rafId = requestAnimationFrame(animate);

  return {
    splatAtPanel(isLavender = false) {
      const panel = document.getElementById("qr-panel");
      let uvX = 0.5;
      let uvY = 0.5;
      if (panel) {
        const rect = panel.getBoundingClientRect();
        uvX = (rect.left + rect.width * 0.5) / window.innerWidth;
        uvY = 1.0 - (rect.top + rect.height * 0.5) / window.innerHeight;
      }
      const angle = Math.random() * Math.PI * 2;
      applySplat(
        uvX,
        uvY,
        Math.cos(angle) * 1.4,
        Math.sin(angle) * 1.4,
        0.075,
        isLavender ? 0.9 : 0.1,
        0.7
      );
    },
    celebrateBurst() {
      const panel = document.getElementById("qr-panel");
      let uvX = 0.5;
      let uvY = 0.5;
      if (panel) {
        const rect = panel.getBoundingClientRect();
        uvX = (rect.left + rect.width * 0.5) / window.innerWidth;
        uvY = 1.0 - (rect.top + rect.height * 0.5) / window.innerHeight;
      }
      for (let i = 0; i < 8; i++) {
        const angle = (i / 8) * Math.PI * 2;
        applySplat(
          uvX + Math.cos(angle) * 0.04,
          uvY + Math.sin(angle) * 0.04,
          Math.cos(angle) * 3.0,
          Math.sin(angle) * 3.0,
          0.11,
          i % 2 === 0 ? 0.9 : 0.1,
          1.25
        );
      }
    },
  };
}

// ============================================================================
// 2. QR CODE GENERATOR LOGIC
// ============================================================================
const qrInput = document.getElementById("qr-input");
const filenameInput = document.getElementById("filename-input");
const generateBtn = document.getElementById("generate-btn");
const downloadBtn = document.getElementById("download-btn");
const errorMsg = document.getElementById("error-msg");
const qrCanvas = document.getElementById("qr-canvas");
const qrStatus = document.getElementById("qr-status");

const axonSim = initAxonBackground();

async function renderQR(burst = false) {
  const text = qrInput.value.trim();
  if (!text) {
    errorMsg.textContent = "Please enter text or a link to encode.";
    errorMsg.classList.remove("hidden");
    axonSim?.splatAtPanel(true);
    return;
  }

  errorMsg.classList.add("hidden");

  try {
    await QRCode.toCanvas(qrCanvas, text, {
      width: 300,
      margin: 2,
      color: {
        dark: "#000000",
        light: "#ffffff",
      },
    });
    qrStatus.textContent = `ENCODED // ${text.length} CHARS`;
    if (burst) {
      axonSim?.celebrateBurst();
    }
  } catch (err) {
    errorMsg.textContent = "Could not generate QR code for that input.";
    errorMsg.classList.remove("hidden");
  }
}

qrInput.addEventListener("input", () => {
  axonSim?.splatAtPanel(false);
});

qrInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    renderQR(true);
  }
});

generateBtn.addEventListener("click", () => renderQR(true));

downloadBtn.addEventListener("click", () => {
  const text = qrInput.value.trim();
  if (!text) {
    errorMsg.textContent = "Generate a QR code before downloading.";
    errorMsg.classList.remove("hidden");
    return;
  }

  let file = filenameInput.value.trim() || "myqr";
  if (!file.toLowerCase().endsWith(".png")) {
    file += ".png";
  }

  const link = document.createElement("a");
  link.download = file;
  link.href = qrCanvas.toDataURL("image/png");
  link.click();
  axonSim?.celebrateBurst();
});

renderQR(false);
