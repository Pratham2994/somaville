import * as THREE from 'three';

export const MAX_OPENINGS = 8;

// Where the head turns on the neck, in body units.
export const NECK = new THREE.Vector3(0, 13.9, 0.75);

export const uniforms = {
  uFrom: { value: Array.from({ length: MAX_OPENINGS }, () => new THREE.Vector3()) },
  uTo: { value: Array.from({ length: MAX_OPENINGS }, () => new THREE.Vector3()) },
  uRadius: { value: new Array<number>(MAX_OPENINGS).fill(0) },
  uLip: { value: new THREE.Color(0xe5c5aa) },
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
  // Where he is in the stride, in radians, and how much of the jog shows, 0 to 1.
  uRun: { value: new THREE.Vector2() },
};

const vertexHead = /* glsl */ `
#include <common>
varying vec3 vBody;
uniform float uBreath;
uniform vec4 uPose;
uniform vec2 uRun;
// One hinge across the body. A negative angle swings what hangs below it forward.
mat3 hinge(float t) {
  float c = cos(t);
  float s = sin(t);
  return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c);
}
// A jog on the spot: the knee of one leg folds while the other stands straight under him, and
// the arms swing against them. Both hinges turn about the same axis, so only their height counts.
// The knee bends between the window in the thigh and the one in the calf, because a cut that is
// stretched across a fold tears into a smear.
// The arm has to be told from the body beside it, and the gap between the two runs in as it
// climbs. Half an arm swinging and half of it standing still tears the arm open, and the same
// line drawn a finger's width too far in takes the edge of a thigh or a foot with it.
vec2 jogAngles(vec3 p) {
  float side = p.x < 0.0 ? -1.0 : 1.0;
  float ph = uRun.x + (side > 0.0 ? 0.0 : PI);
  float up = max(0.0, sin(ph));
  up *= up * (3.0 - 2.0 * up);
  float gap = mix(1.95, 1.53, smoothstep(8.5, 10.4, p.y));
  // Below the armpit there is daylight between the arm and the body, so the line can be a sharp
  // one. Above it they are one piece of skin, and only a wide, soft blend keeps the chest whole.
  float soft = 0.04 + 0.5 * smoothstep(10.6, 12.0, p.y);
  float arm = smoothstep(gap - soft, gap + soft, abs(p.x)) * smoothstep(0.3, 1.0, p.y) * smoothstep(14.1, 13.2, p.y);
  return vec2(1.1 * up * uRun.y * smoothstep(4.45, 3.55, p.y), -0.5 * sin(ph) * uRun.y * arm);
}
vec3 jog(vec3 p) {
  vec2 a = jogAngles(p);
  vec3 knee = vec3(0.0, 4.0, 0.25);
  vec3 shoulder = vec3(0.0, 13.3, 0.6);
  p = knee + hinge(a.x) * (p - knee);
  return shoulder + hinge(a.y) * (p - shoulder);
}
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
  return uRun.y > 0.0 ? jog(p) : p;
}`;

// Everything that is seen through a cut needs this, the figure's own parts and the drink alike,
// so it stands on its own: the openings, and the light that reaches a point behind them.
export const INSIDE_LIGHT = /* glsl */ `
uniform vec3 uFrom[${MAX_OPENINGS}];
uniform vec3 uTo[${MAX_OPENINGS}];
uniform float uRadius[${MAX_OPENINGS}];
// dir points out of the nearest opening, across the body. The lip needs it to know
// which way its wall turns, and so which side of the cut the lamp can reach.
float toOpening(vec3 p, out vec2 dir, out float wide) {
  float best = 1e3;
  dir = vec2(0.0, 1.0);
  wide = 1.0;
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
      wide = uRadius[i];
    }
  }
  // No knife cuts a true oval. Without this the opening reads as a shape laid over him.
  return best + 0.03 * sin(p.y * 7.3 + p.x * 3.1) * cos(p.x * 9.7 - p.y * 2.3);
}
float toOpening(vec3 p) {
  vec2 dir;
  float wide;
  return toOpening(p, dir, wide);
}
// Everything inside is lit through the cut and almost nothing else. A point deep in the body,
// or one that lies near the rim, sees less of the room through the opening, so it takes less
// light. Every lamp in the studio stands in front of him, so this, and not a cast shadow,
// is what tells the eye how deep a thing lies.
float roomLight(vec3 p) {
  // Roughly where his front lies here: the belly stands furthest forward, the arms and the
  // legs sit back from it. Depth into the body is measured from there, so a cut in a thin
  // limb does not read as deep as one in the belly.
  float front = 1.9 - 0.16 * p.x * p.x - 0.8 * smoothstep(8.5, 7.0, p.y);
  float deep = clamp((front - p.z) / 1.7, 0.0, 1.0);
  // How far inside the opening it lies, across the body, measured against the opening's own
  // width: the deeper it is, the further in it has to be before the rim stops shading it.
  // A small hole, like the one in his skull, lets in less than the belly but over a shorter
  // run, so against a fixed run its whole floor stayed in the rim's shade.
  vec2 dir;
  float wide;
  float far = toOpening(p, dir, wide);
  float open = smoothstep(0.0, wide * (0.25 + 1.0 * deep), -far);
  return (0.36 + 0.64 * open) * (1.0 - 0.62 * deep);
}`;

const cutting = /* glsl */ `
${INSIDE_LIGHT}
uniform float uBack;
uniform vec3 uLip;
// The arms hang further back than the chest.
float skinCut(vec3 p, out vec2 dir) {
  dir = vec2(0.0, 1.0);
  float wide;
  return p.z > (abs(p.x) > 1.5 ? uBack - 0.5 : uBack) ? toOpening(p, dir, wide) : 1e3;
}
float skinCut(vec3 p) {
  vec2 dir;
  return skinCut(p, dir);
}
// How fast the cut distance changes as you walk along the skin. Where the skin slopes away,
// at the shoulder, the same band of body covers much more of it, and the edge of the cut
// would read as a line painted on instead of an edge with a thickness.
float lipSlope(vec2 edge, vec3 n) {
  return sqrt(max(1.0 - pow(dot(vec3(edge, 0.0), normalize(n)), 2.0), 0.05));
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
${cutting}
// A shallow swell for the organs with a big smooth face. Three sines carry it: nothing here is
// ever seen close enough to read as a pattern, and a noise texture would cost a fetch a pixel.
vec3 ripple(vec3 p, float f) {
  return vec3(sin(p.y * f + 1.7) * cos(p.z * f * 0.83), sin(p.z * f) * cos(p.x * f * 1.13), sin(p.x * f + 0.4) * cos(p.y * f * 0.91));
}`;

// Where the key lamp stands, flattened across the body. Only the sides of a cut that face
// this way can catch it.
const LAMP = 'vec2(-0.26, 0.97)';

// A cut edge is not a drawn line. It has layers: skin, then the pale fat under it, then the
// dark red of the wall going into the body. The side of the cut that turns from the lamp
// keeps less of all three.
const lip = /* glsl */ `
    float band = cut / lipSlope(edge, vNormal);
    float face = 0.5 + 0.5 * dot(-edge, ${LAMP});
    vec3 lipTone = mix(vec3(0.3, 0.1, 0.085) * (0.6 + 0.8 * face), uLip * (0.72 + 0.38 * face), smoothstep(0.004, 0.022, band));
    diffuseColor.rgb = mix(lipTone, diffuseColor.rgb, smoothstep(0.016, 0.05, band));`;

// The gut dissolves grain by grain, to show what lies behind it.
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
  // The skin has thickness, so a ring of its inside wall stays inside the opening. It lies at
  // the rim, where roomLight is at its lowest, and that is what gives the cut a dark edge.
  cavity: /* glsl */ `
    vec2 edge;
    if (skinCut(vBody, edge) < -0.06 * lipSlope(edge, vNormal)) discard;`,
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
    if (!gl_FrontFacing) diffuseColor.rgb = vec3(0.36, 0.1, 0.075);
    // Blood lies unevenly under the capsule, so the face is never one flat red.
    diffuseColor.rgb *= 0.90 + 0.16 * ripple(vBody, 6.0).y;`,
  lungs: /* glsl */ `
    float mottle = ripple(vBody, 19.0).x;
    diffuseColor.rgb *= 0.93 + 0.12 * mottle;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.44, 0.27, 0.3), 0.14 * smoothstep(-0.2, 0.9, mottle));`,
  plain: '',
} as const;

// Light sliding over an even curve is what makes an organ read as blown plastic. These two carry
// the widest faces in the cut, so their light is broken before it is ever laid on.
const BUMP: Partial<Record<keyof typeof CODE, string>> = {
  liver: '0.17 * ripple(vBody, 6.0) + 0.075 * ripple(vBody, 21.0)',
  lungs: '0.09 * ripple(vBody, 11.0) + 0.04 * ripple(vBody, 25.0)',
};

// Gives a standard material the shared pose, and its own colour rules. A part whose vertices are
// not in body units, because its mesh carries it into place instead, must be left out of the pose:
// it would read its own small numbers as a spot down by the ankles and ride the leg away.
export function dress(mat: THREE.Material, code: keyof typeof CODE, still = false, posed = true) {
  // three.js shares a program between materials whose patch has the same source text, and these all do.
  mat.customProgramCacheKey = () => (posed ? code : `${code} loose`);
  const outside = code === 'skin' || code === 'shorts';
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, still && { uBlush: { value: 0 }, uFever: { value: 0 } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', vertexHead)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        ${posed ? `objectNormal = headTurn(neck(position.y)) * objectNormal;
        if (uRun.y > 0.0) objectNormal = hinge(dot(jogAngles(position), vec2(1.0))) * objectNormal;` : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vBody = position;
        ${code === 'skin' || code === 'cavity' ? `// The chest rises with the breath.
        transformed.z += 0.075 * uBreath * exp(-pow((position.y - 12.3) / 1.1, 2.0)) * smoothstep(1.9, 1.3, abs(position.x)) * step(0.9, position.z);` : ''}
        ${posed ? 'transformed = pose(transformed);' : ''}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', fragmentHead)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${CODE[code]}`);
    if (BUMP[code]) {
      shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n        normal = normalize(normal + (viewMatrix * vec4(${BUMP[code]}, 0.0)).xyz);`);
    }
    // Inside the body the light that falls on a thing is cut down where the body hides it.
    // It goes on the lit colour, not on the paint, so a deep organ loses its shine with it.
    // Skin and cloth that come through the cut and still lie across an opening can only be the
    // far wall of the body, seen through the hole, so they take the same cut light. The front
    // half is never one of those, and it covers most of the screen, so it never pays for the test.
    // Organs lie packed against each other. Where one turns away from you it is up against
    // its neighbour, and that edge is the only thing that tells two of them apart.
    const room = outside
      ? 'float room = vBody.z > uBack ? 1.0 : mix(1.0, roomLight(vBody), smoothstep(0.06, -0.06, toOpening(vBody)));'
      : 'float room = roomLight(vBody) * (1.0 - 0.5 * pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 3.0));';
    shader.fragmentShader = shader.fragmentShader.replace('#include <aomap_fragment>', `${room}
        reflectedLight.directDiffuse *= room;
        reflectedLight.directSpecular *= room;
        reflectedLight.indirectDiffuse *= room;
        reflectedLight.indirectSpecular *= room;`);
  };
}

// The shadow must follow the pose too.
export function shadowOf(): THREE.MeshDepthMaterial {
  const mat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  mat.customProgramCacheKey = () => 'shadow';
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', vertexHead).replace('#include <begin_vertex>', '#include <begin_vertex>\nvBody = position;\ntransformed = pose(transformed);');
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
