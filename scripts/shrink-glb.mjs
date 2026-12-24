// Rewrites a GLB in place with 16-bit positions, 8-bit shade and the smallest indices. Needs no dependency.
// node scripts/shrink-glb.mjs public/body.glb
import { readFileSync, writeFileSync } from 'node:fs';

const file = process.argv[2];
const input = readFileSync(file);
const jsonSize = input.readUInt32LE(12);
const gltf = JSON.parse(input.subarray(20, 20 + jsonSize).toString());
const bin = input.subarray(20 + jsonSize + 8);

const TYPES = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const WIDTH = { SCALAR: 1, VEC3: 3, VEC4: 4 };
function read(index) {
  const a = gltf.accessors[index];
  const view = gltf.bufferViews[a.bufferView];
  const Type = TYPES[a.componentType];
  const n = a.count * WIDTH[a.type];
  const start = bin.byteOffset + (view.byteOffset ?? 0) + (a.byteOffset ?? 0);
  return { data: new Type(bin.buffer.slice(start, start + n * Type.BYTES_PER_ELEMENT)), width: WIDTH[a.type], count: a.count };
}

const chunks = [];
let size = 0;
const bufferViews = [];
const accessors = [];
function add(data, accessor, stride) {
  const bytes = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  const padded = Buffer.concat([bytes, Buffer.alloc((4 - (bytes.length % 4)) % 4)]);
  bufferViews.push({ buffer: 0, byteOffset: size, byteLength: bytes.length, ...(stride && { byteStride: stride }) });
  chunks.push(padded);
  size += padded.length;
  return accessors.push({ bufferView: bufferViews.length - 1, ...accessor }) - 1;
}

for (const node of gltf.nodes) {
  if (node.mesh === undefined) continue;
  if (node.translation || node.rotation || node.scale) throw new Error(`${node.name} already has a transform`);
  const mesh = gltf.meshes[node.mesh];
  if (mesh.primitives.length !== 1) throw new Error(`${node.name} has ${mesh.primitives.length} primitives`);
  const [part] = mesh.primitives;
  const { data, count } = read(part.attributes.POSITION);
  const { min, max } = gltf.accessors[part.attributes.POSITION];
  const middle = min.map((v, i) => (v + max[i]) / 2);
  const half = Math.max(...min.map((v, i) => (max[i] - v) / 2));
  // Four values for each point, because a vertex attribute must start on a multiple of 4 bytes.
  const position = new Int16Array(count * 4);
  for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) position[i * 4 + k] = Math.round(((data[i * 3 + k] - middle[k]) / half) * 32767);
  const quantized = (v, k) => Math.round(((v - middle[k]) / half) * 32767);
  const attributes = {
    POSITION: add(position, { componentType: 5122, normalized: true, count, type: 'VEC3', min: min.map(quantized), max: max.map(quantized) }, 8),
  };
  const shade = read(part.attributes.COLOR_0);
  const scale = { Uint16Array: 65535, Uint8Array: 255, Float32Array: 1 }[shade.data.constructor.name];
  const grey = new Uint8Array(count * 4).fill(255);
  for (let i = 0; i < count; i++) grey.fill(Math.round((shade.data[i * shade.width] / scale) * 255), i * 4, i * 4 + 3);
  attributes.COLOR_0 = add(grey, { componentType: 5121, normalized: true, count, type: 'VEC4' });
  const indices = read(part.indices);
  const small = count < 65536 ? Uint16Array.from(indices.data) : Uint32Array.from(indices.data);
  part.indices = add(small, { componentType: count < 65536 ? 5123 : 5125, count: indices.count, type: 'SCALAR' });
  part.attributes = attributes;
  node.translation = middle;
  node.scale = [half, half, half];
}

Object.assign(gltf, { bufferViews, accessors, buffers: [{ byteLength: size }], extensionsUsed: ['KHR_mesh_quantization'], extensionsRequired: ['KHR_mesh_quantization'] });
let json = Buffer.from(JSON.stringify(gltf));
json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, ' ')]);
const head = Buffer.alloc(20);
head.write('glTF', 0);
head.writeUInt32LE(2, 4);
head.writeUInt32LE(28 + json.length + size, 8);
head.writeUInt32LE(json.length, 12);
head.write('JSON', 16);
const binHead = Buffer.alloc(8);
binHead.writeUInt32LE(size, 0);
binHead.write('BIN\0', 4);
writeFileSync(file, Buffer.concat([head, json, binHead, ...chunks]));
console.log(`${file}: ${input.length} -> ${28 + json.length + size} bytes`);
