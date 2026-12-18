// RESISTANCE MVP-0 · Cell-Shade-Shader (Three.js, GLSL)
// Skalen-invariant: Silhouetten von Bazille bis Sternenschiff bekommen denselben
// Look – flache, quantisierte Cel-Baender, harter Specular-Step, kuehler Rim-Step
// und eine Inverted-Hull-Outline, deren Dicke in Bildschirm-Pixeln konstant bleibt.
import * as THREE from 'three';

export const CELL_SHADE_VERSION = '0.1.0';

export const cellShadeVertexShader = /* glsl */ `
  varying vec3 vNormalView;
  varying vec3 vViewPos;
  #include <common>
  #include <skinning_pars_vertex>
  void main() {
    #include <beginnormal_vertex>
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #include <begin_vertex>
    #include <skinning_vertex>
    vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);
    vNormalView = normalize(normalMatrix * objectNormal);
    vViewPos = mvPosition.xyz;
    gl_Position = projectionMatrix * mvPosition;
  }
`;

export const cellShadeFragmentShader = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uShadowTint;
  uniform vec3 uKeyDir;      // View-Space, Richtung ZUM Licht
  uniform vec3 uRimDir;      // View-Space, Richtung ZUM Rim-Licht
  uniform vec3 uRimColor;
  uniform float uBands;      // Anzahl der Cel-Stufen (>= 2)
  uniform float uSpecStep;   // Schwelle fuer harten Glanzpunkt
  uniform float uSpecSize;   // Groesse des Glanzpunkts
  uniform float uRimStep;    // Schwelle fuer harten Rim
  uniform float uOpacity;
  varying vec3 vNormalView;
  varying vec3 vViewPos;

  // Harte Quantisierung: N diffuse Baender ohne weichen Verlauf.
  float quantize(float x, float bands) {
    float b = max(bands, 2.0);
    return floor(clamp(x, 0.0, 0.9999) * b) / (b - 1.0);
  }

  void main() {
    vec3 N = normalize(vNormalView);
    if (!gl_FrontFacing) N = -N;
    vec3 V = normalize(-vViewPos);
    vec3 L = normalize(uKeyDir);

    float ndl = dot(N, L) * 0.5 + 0.5;          // Half-Lambert, damit Schatten lesbar bleiben
    float lit = quantize(ndl, uBands);

    // Schattenseite leicht in den Schattenton kippen (flach, nicht verlaufend).
    vec3 base = mix(uColor * uShadowTint, uColor, lit);

    // Harter Specular-Step (Glanzpunkt als klare Flaeche).
    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), uSpecSize);
    float specMask = step(uSpecStep, spec) * step(0.5, lit);
    base = mix(base, vec3(1.0), specMask * 0.85);

    // Kuehler Rim-Step an der Silhouette.
    vec3 R = normalize(uRimDir);
    float rim = (1.0 - max(dot(N, V), 0.0)) * max(dot(N, R), 0.0);
    float rimMask = step(uRimStep, rim);
    base = mix(base, uRimColor, rimMask * 0.8);

    gl_FragColor = vec4(base, uOpacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export const outlineVertexShader = /* glsl */ `
  uniform float uOutlinePx;     // Dicke in CSS-Pixeln
  uniform vec2 uResolution;     // Zeichenflaeche in CSS-Pixeln
  #include <common>
  #include <skinning_pars_vertex>
  void main() {
    #include <beginnormal_vertex>
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #include <begin_vertex>
    #include <skinning_vertex>
    vec4 clip = projectionMatrix * modelViewMatrix * vec4(transformed, 1.0);
    vec3 nView = normalize(normalMatrix * objectNormal);
    vec2 nClip = normalize((projectionMatrix * vec4(nView, 0.0)).xy + vec2(1e-6));
    // Offset in NDC so skalieren, dass die Linie auf dem Bildschirm uOutlinePx breit ist,
    // unabhaengig von Objektgroesse und Entfernung -> skalen-invariante Silhouette.
    vec2 offset = nClip * (uOutlinePx * 2.0 / uResolution) * clip.w;
    clip.xy += offset;
    gl_Position = clip;
  }
`;

export const outlineFragmentShader = /* glsl */ `
  uniform vec3 uInkColor;
  void main() { gl_FragColor = vec4(uInkColor, 1.0); }
`;

const DEFAULT_RESOLUTION = new THREE.Vector2(1280, 720);

/**
 * Erzeugt ein Cell-Shade-Material.
 * @param {object} opts
 * @param {THREE.ColorRepresentation} [opts.color]
 * @param {THREE.ColorRepresentation} [opts.shadowTint]
 * @param {THREE.Vector3} [opts.keyDir] View-Space Richtung zum Key-Licht
 * @param {THREE.Vector3} [opts.rimDir] View-Space Richtung zum Rim-Licht
 * @param {number} [opts.bands]
 */
export function createCellShadeMaterial(opts = {}) {
  const mat = new THREE.ShaderMaterial({
    name: 'resistance-cellshade',
    uniforms: {
      uColor: { value: new THREE.Color(opts.color ?? 0xffffff) },
      uShadowTint: { value: new THREE.Color(opts.shadowTint ?? 0x8a7fb0) },
      uKeyDir: { value: (opts.keyDir ?? new THREE.Vector3(0.5, 0.8, 0.6)).clone().normalize() },
      uRimDir: { value: (opts.rimDir ?? new THREE.Vector3(-0.7, 0.3, -0.5)).clone().normalize() },
      uRimColor: { value: new THREE.Color(opts.rimColor ?? 0x9fd8ff) },
      uBands: { value: opts.bands ?? 3 },
      uSpecStep: { value: opts.specStep ?? 0.55 },
      uSpecSize: { value: opts.specSize ?? 24 },
      uRimStep: { value: opts.rimStep ?? 0.28 },
      uOpacity: { value: opts.opacity ?? 1 },
    },
    vertexShader: cellShadeVertexShader,
    fragmentShader: cellShadeFragmentShader,
    transparent: (opts.opacity ?? 1) < 1,
    side: opts.side ?? THREE.FrontSide,
  });
  // Damit three.js Skinning-Chunks fuer VRM/SkinnedMesh aktiviert.
  mat.skinning = !!opts.skinning;
  return mat;
}

/** Erzeugt das Outline-Material (Inverted Hull, BackSide). */
export function createOutlineMaterial(opts = {}) {
  return new THREE.ShaderMaterial({
    name: 'resistance-ink-outline',
    uniforms: {
      uOutlinePx: { value: opts.thicknessPx ?? 2.5 },
      uResolution: { value: (opts.resolution ?? DEFAULT_RESOLUTION).clone() },
      uInkColor: { value: new THREE.Color(opts.inkColor ?? 0x0b0710) },
    },
    vertexShader: outlineVertexShader,
    fragmentShader: outlineFragmentShader,
    side: THREE.BackSide,
    skinning: !!opts.skinning,
  });
}

/**
 * Haengt einem Mesh eine harte Ink-Outline als Kind an (Inverted Hull).
 * Gibt das Outline-Mesh zurueck.
 */
export function addInkOutline(mesh, opts = {}) {
  const skinned = !!mesh.isSkinnedMesh;
  const outlineMat = createOutlineMaterial({ ...opts, skinning: skinned });
  let outline;
  if (skinned) {
    outline = new THREE.SkinnedMesh(mesh.geometry, outlineMat);
    outline.bind(mesh.skeleton, mesh.bindMatrix);
  } else {
    outline = new THREE.Mesh(mesh.geometry, outlineMat);
  }
  outline.name = (mesh.name || 'mesh') + '__ink';
  outline.renderOrder = (mesh.renderOrder || 0) - 1;
  outline.userData.isInkOutline = true;
  mesh.add(outline);
  return outline;
}

/** Aktualisiert die Aufloesung aller Outline-Materialien (bei Resize aufrufen). */
export function updateOutlineResolution(root, width, height) {
  root.traverse((o) => {
    if (o.userData && o.userData.isInkOutline && o.material?.uniforms?.uResolution) {
      o.material.uniforms.uResolution.value.set(width, height);
    }
  });
}

/**
 * Uebertraegt Welt-Lichtrichtungen in den View-Space der Kamera.
 * So bleiben Key- und Rim-Licht fest zur Kamera, egal wie gross das Objekt ist.
 */
export function syncLightsToCamera(materials, camera, keyWorldDir, rimWorldDir) {
  const viewRot = new THREE.Matrix3().getNormalMatrix(camera.matrixWorldInverse);
  const k = keyWorldDir.clone().normalize().applyMatrix3(viewRot).normalize();
  const r = rimWorldDir.clone().normalize().applyMatrix3(viewRot).normalize();
  for (const m of materials) {
    if (m?.uniforms?.uKeyDir) m.uniforms.uKeyDir.value.copy(k);
    if (m?.uniforms?.uRimDir) m.uniforms.uRimDir.value.copy(r);
  }
}
