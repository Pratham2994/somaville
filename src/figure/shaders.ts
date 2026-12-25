import * as THREE from 'three';

export const MAX_OPENINGS = 8;

// Where the head turns on the neck, in body units.
export const NECK = new THREE.Vector3(0, 13.9, 0.75);

export const uniforms = {
  uFrom: { value: Array.from({ length: MAX_OPENINGS }, () => new THREE.Vector3()) },
  uTo: { value: Array.from({ length: MAX_OPENINGS }, () => new THREE.Vector3()) },
  uRadius: { value: new Array<number>(MAX_OPENINGS).fill(0) },
  uLip: { value: new THREE.Color(0xefd3c0) },
  uBack: { value: 1 },
  // Blood in the skin and muscles, heat, and a wet patch on the shorts, 0 to 1.
  uBlush: { value: 0 },
  uFever: { value: 0 },
  uStain: { value: 0 },
  uBreath: { value: 0 },
  uBeat: { value: 0 },
  uTime: { value: 0 },
  // What runs through the gut: how much, and its colour. uGone lets the gut dissolve.
  uWet: { value: 0 },
  uDye: { value: new THREE.Color() },
  uGone: { value: 0 },
  // Nod forward, turn to the left, both in radians. Knees together 0 to 1. Shiver in body units.
  uPose: { value: new THREE.Vector4() },
};

const vertexHead = /* glsl */ `
#include <common>
varying vec3 vBody;
uniform float uBreath;
uniform vec4 uPose;
mat3 headTurn(float k) {
  float a = uPose.x * k;
  float b = uPose.y * k;
  mat3 nod = mat3(1.0, 0.0, 0.0, 0.0, cos(a), sin(a), 0.0, -sin(a), cos(a));
  mat3 turn = mat3(cos(b), 0.0, -sin(b), 0.0, 1.0, 0.0, sin(b), 0.0, cos(b));
  return turn * nod;
}
float neck(float y) { return smoothstep(13.5, 14.35, y); }
vec3 pose(vec3 p) {
  vec3 pivot = vec3(${NECK.x.toFixed(2)}, ${NECK.y.toFixed(2)}, ${NECK.z.toFixed(2)});
  float k = neck(p.y);
  if (k > 0.0) p = pivot + headTurn(k) * (p - pivot);
  // Knees press together. The hands hang beside the hips and must stay.
  float knee = exp(-pow((p.y - 4.2) / 1.9, 2.0)) * step(abs(p.x), 1.75) * uPose.z;
  p.x -= sign(p.x) * 0.24 * knee * smoothstep(0.0, 0.5, abs(p.x));
  p.z += 0.22 * knee;
  p.x += uPose.w * (0.4 + 0.6 * smoothstep(2.0, 14.0, p.y));
  return p;
}`;

const cutting = /* glsl */ `
uniform vec3 uFrom[${MAX_OPENINGS}];
uniform vec3 uTo[${MAX_OPENINGS}];
uniform float uRadius[${MAX_OPENINGS}];
uniform float uBack;
uniform vec3 uLip;
// dir points out of the nearest opening, across the body. The lip needs it to know
// which way its wall turns, and so which side of the cut the lamp can reach.
float toOpening(vec3 p, out vec2 dir) {
  float best = 1e3;
  dir = vec2(0.0, 1.0);
  for (int i = 0; i < ${MAX_OPENINGS}; i++) {
    if (uRadius[i] <= 0.0) continue;
    vec3 pa = p - uFrom[i];
    vec3 ba = uTo[i] - uFrom[i];
    float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-5), 0.0, 1.0);
    // Depth does not count, so the cut keeps its outline on a curved belly. Only the front is cut.
    vec2 d = (pa - ba * h).xy;
    float far = length(d) - uRadius[i];
    if (far < best) {
      best = far;
      dir = d / max(length(d), 1e-4);
    }
  }
  return best;
}
float toOpening(vec3 p) {
  vec2 dir;
  return toOpening(p, dir);
}
// The arms hang further back than the chest.
float skinCut(vec3 p, out vec2 dir) {
  dir = vec2(0.0, 1.0);
  return p.z > (abs(p.x) > 1.5 ? uBack - 0.5 : uBack) ? toOpening(p, dir) : 1e3;
}
float skinCut(vec3 p) {
  vec2 dir;
  return skinCut(p, dir);
}`;

const fragmentHead = /* glsl */ `
#include <common>
varying vec3 vBody;
uniform float uBlush;
uniform float uFever;
uniform float uStain;
uniform float uBeat;
uniform float uTime;
uniform float uWet;
uniform vec3 uDye;
uniform float uGone;
${cutting}`;

// Where the key lamp stands, flattened across the body. Only the sides of a cut that face
// this way can catch it.
const LAMP = 'vec2(-0.26, 0.97)';

// A cut edge is not a drawn line. The skin rolls over a rim and the wall under it turns into
// the body, so the lit side keeps the pale rim and the far side falls to raw flesh.
const lip = /* glsl */ `
    vec3 lipTone = mix(vec3(0.21, 0.072, 0.058), uLip, 0.5 + 0.5 * dot(-edge, ${LAMP}));
    diffuseColor.rgb = mix(lipTone, diffuseColor.rgb, smoothstep(0.012, 0.055, cut));`;

// A dissolving gut: the same grains must go from the shadow too, or it casts what is not there.
const dissolve = /* glsl */ `if (fract(sin(dot(floor(vBody * 38.0), vec3(12.99, 78.23, 37.72))) * 43758.5) < uGone) discard;`;

export const CODE = {
  skin: /* glsl */ `
    vec2 edge;
    float cut = skinCut(vBody, edge);
    if (cut < 0.0) discard;
    // Thighs, calves and upper arms.
    float limb = smoothstep(7.6, 6.2, vBody.y) * smoothstep(0.2, 1.4, vBody.y) + smoothstep(1.5, 1.9, abs(vBody.x)) * smoothstep(9.6, 10.6, vBody.y);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.07, 0.07), clamp(uBlush * limb, 0.0, 1.0) * 0.42);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.16, 0.08), uFever * (0.2 + 0.24 * smoothstep(13.6, 15.0, vBody.y)));
    vec3 side = vec3(abs(vBody.x), vBody.yz);
    float cheek = exp(-pow(length((side - vec3(0.42, 14.95, 1.55)) * vec3(1.0, 1.0, 0.7)) / 0.26, 2.0));
    float nose = exp(-pow(length(side - vec3(0.0, 14.98, 1.95)) / 0.17, 2.0));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.1, 0.09), min(0.75, cheek * (0.12 + 0.5 * uBlush + 0.6 * uFever) + nose * 0.6 * uFever));
${lip}`,
  // The skin has thickness. A ring of its inside wall stays inside the opening and turns away
  // from every lamp, so the organs sit behind a dark edge instead of on a pale one.
  // Deeper in, the far wall of the cavity falls off to almost nothing.
  cavity: /* glsl */ `
    float cut = skinCut(vBody);
    if (cut < -0.075) discard;
    diffuseColor.rgb *= (0.34 + 0.66 * smoothstep(-1.2, 1.3, vBody.z)) * (1.0 - 0.72 * smoothstep(0.0, -0.075, cut));`,
  shorts: /* glsl */ `
    vec2 edge;
    float cut = skinCut(vBody, edge);
    if (cut < 0.0) discard;
    float wet = smoothstep(0.0, 0.25, uStain * 1.7 - length((vBody.xy - vec2(0.0, 7.2)) * vec2(1.0, 0.75)) + 0.06 * sin(vBody.x * 9.0) * sin(vBody.y * 7.0));
    diffuseColor.rgb *= mix(vec3(1.0), vec3(0.93, 0.83, 0.5), wet * step(uBack - 0.6, vBody.z));
${lip}`,
  // Each time the heart beats, a wave of brighter blood runs out along the vessels.
  arteries: /* glsl */ `
    if (abs(vBody.x) > 1.27 && vBody.y > 8.0) discard;
    diffuseColor.rgb *= 0.85 + 1.1 * exp(-9.0 * fract(uBeat - 0.14 * distance(vBody, vec3(0.2, 12.4, 1.2))));`,
  veins: /* glsl */ `if (abs(vBody.x) > 1.27 && vBody.y > 8.0) discard;`,
  // Fibres run along the limb and fill with blood. The muscles lie so close to the skin that they would poke out, so they only show inside a cut of their own.
  muscles: /* glsl */ `
    if (toOpening(vBody) > 0.0 || (abs(vBody.x) < 1.4 && vBody.y > 6.9)) discard;
    float fibre = sin(vBody.x * 130.0 + 6.0 * sin(vBody.y * 1.7)) * sin(vBody.z * 110.0 + 5.0 * sin(vBody.y * 2.1));
    diffuseColor.rgb *= 0.92 + 0.1 * fibre;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.6, 0.02, 0.02), 0.55 * uBlush * (0.6 + 0.4 * exp(-5.0 * fract(uBeat - 0.1 * abs(vBody.y - 12.4)))));`,
  smallgut: /* glsl */ `
    ${dissolve}
    float wave = 0.5 + 0.5 * sin(vBody.y * 7.0 + vBody.x * 5.0 * sin(vBody.y * 9.0) + uTime * 1.6);
    float reach = smoothstep(10.7 - 2.7 * uWet - 0.5, 10.7 - 2.7 * uWet + 0.3, vBody.y);
    // The gut takes the colour of what runs through it, but it never goes black: a dark drink only tints the wall.
    vec3 tint = max(mix(diffuseColor.rgb, uDye, 0.7), diffuseColor.rgb * 0.5);
    diffuseColor.rgb = mix(diffuseColor.rgb, tint, min(1.0, uWet * 3.0) * reach * (0.45 + 0.55 * wave));`,
  largegut: dissolve,
  // Glassy walls: thin where you look straight through, solid at the edge.
  glass: /* glsl */ `
    float edge = 1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition)));
    diffuseColor.a = mix(0.16, 0.92, pow(edge, 1.7));`,
  // The left end of the liver lies over the stomach. It is cut off, like in a teaching model, so the liquid stays in sight.
  liver: /* glsl */ `
    if (vBody.x + 0.25 * (vBody.y - 11.0) - 0.02 > 0.0) discard;
    if (!gl_FrontFacing) diffuseColor.rgb = vec3(0.36, 0.1, 0.075);`,
  plain: '',
} as const;

// Gives a standard material the shared pose, and its own colour rules.
export function dress(mat: THREE.Material, code: keyof typeof CODE, still = false) {
  // three.js shares a program between materials whose patch has the same source text, and these all do.
  mat.customProgramCacheKey = () => code;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, still && { uBlush: { value: 0 }, uFever: { value: 0 } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', vertexHead)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = headTurn(neck(position.y)) * objectNormal;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vBody = position;
        ${code === 'skin' || code === 'cavity' ? `// The chest rises with the breath.
        transformed.z += 0.075 * uBreath * exp(-pow((position.y - 12.3) / 1.1, 2.0)) * smoothstep(1.9, 1.3, abs(position.x)) * step(0.9, position.z);` : ''}
        transformed = pose(transformed);`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', fragmentHead).replace('#include <color_fragment>', `#include <color_fragment>\n${CODE[code]}`);
  };
}

// What each part throws away, for the shadow pass. A shadow of a piece that was cut off
// would lie across the organs behind it.
const GONE: Partial<Record<keyof typeof CODE, string>> = {
  skin: 'if (skinCut(vBody) < 0.0) discard;',
  shorts: 'if (skinCut(vBody) < 0.0) discard;',
  cavity: 'if (skinCut(vBody) < -0.075) discard;',
  liver: 'if (vBody.x + 0.25 * (vBody.y - 11.0) - 0.02 > 0.0) discard;',
  muscles: 'if (toOpening(vBody) > 0.0 || (abs(vBody.x) < 1.4 && vBody.y > 6.9)) discard;',
  smallgut: dissolve,
  largegut: dissolve,
};

// The shadow must follow the pose too, and drop whatever the part drops.
export function shadowOf(code: keyof typeof CODE = 'plain'): THREE.MeshDepthMaterial {
  const mat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  mat.customProgramCacheKey = () => `shadow ${code}`;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', vertexHead).replace('#include <begin_vertex>', '#include <begin_vertex>\nvBody = position;\ntransformed = pose(transformed);');
    const gone = GONE[code];
    if (gone) {
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vBody;\nuniform float uGone;\n${cutting}`)
        .replace('void main() {', `void main() {\n${gone}`);
    }
  };
  return mat;
}

// Marks who owns a pixel in the end: 1 for the outside of the body, 0 for what you see through a cut.
export function mark(mat: THREE.Material, outside: boolean) {
  mat.stencilWrite = true;
  mat.stencilRef = outside ? 1 : 0;
  mat.stencilZPass = THREE.ReplaceStencilOp;
}

// Things that travel inside show through the organs, but never through the skin.
export function onlyInside(mat: THREE.Material) {
  mat.depthTest = false;
  mat.transparent = true;
  mat.stencilWrite = true;
  mat.stencilRef = 0;
  mat.stencilFunc = THREE.EqualStencilFunc;
}
