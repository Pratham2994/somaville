import * as THREE from 'three';
import type { OrganFactory } from '../api.ts';
import { glassMaterial } from '../glass.ts';
import { PALETTE, SPOTS } from '../layout.ts';
import { paint, solid } from './gut.ts';
import { liquid } from './stomach.ts';

const R = 0.42;
const CAPACITY = 600;
const FIRST_URGE = 150;
const HARD_TO_HOLD = 300;

export const create: OrganFactory = () => {
  const group = new THREE.Group();
  const body = new THREE.Group();
  body.position.set(...SPOTS.bladder.pos);
  group.add(body);

  const levelY = (ml: number) => (Math.min(1, ml / CAPACITY) * 2 - 1) * (R - 0.05);
  const glass = glassMaterial(PALETTE.tint.bladder, { rim: 1, base: 0.06, power: 2 });
  const tank = new THREE.Mesh(new THREE.SphereGeometry(R, 40, 28), glass);
  tank.renderOrder = 4;
  const water = liquid(new THREE.SphereGeometry(R - 0.035, 40, 28), 0.006);

  const hoop = (y: number, color: number) =>
    paint(new THREE.TorusGeometry(Math.sqrt(R * R - y * y) + 0.012, 0.009, 6, 48).rotateX(Math.PI / 2).translate(0, y, 0), color);
  const legs = Array.from({ length: 6 }, (_, i) => {
    const a = (i / 6) * Math.PI * 2;
    return paint(new THREE.CylinderGeometry(0.014, 0.014, 0.3, 5).translate(Math.cos(a) * 0.3, -0.42, Math.sin(a) * 0.3), 0x9a8748);
  });
  const frame = solid([
    hoop(levelY(FIRST_URGE), 0xfff0b0),
    hoop(levelY(HARD_TO_HOLD), 0xff8a4a),
    ...legs,
    paint(new THREE.TorusGeometry(0.31, 0.02, 6, 36).rotateX(Math.PI / 2).translate(0, -0.55, 0), 0x9a8748),
    paint(new THREE.CylinderGeometry(0.05, 0.07, 0.2, 10).translate(0, -0.47, 0), 0xe9d27a),
  ]);

  const alarmMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false });
  const alarm = new THREE.Mesh(new THREE.TorusGeometry(R + 0.13, 0.022, 8, 64), alarmMat);
  alarm.renderOrder = 5;
  body.add(frame, water, tank, alarm);

  const pale = new THREE.Color(1.3, 1.15, 0.5);
  const amber = new THREE.Color(1.15, 0.42, 0.04);
  const calm = new THREE.Color(1.3, 0.5, 0.06);
  const urgent = new THREE.Color(2.2, 0.16, 0.06);
  return {
    group,
    pickables: [tank],
    update(v, time) {
      const u = water.material.uniforms;
      u.uTime.value = time;
      u.uLevel.value = SPOTS.bladder.pos[1] + levelY(v.bladder);
      u.uColor.value.lerpColors(pale, amber, v.urineDark);

      alarm.visible = v.bladder > HARD_TO_HOLD;
      if (alarm.visible) {
        const urge = Math.min(1, (v.bladder - HARD_TO_HOLD) / (CAPACITY - HARD_TO_HOLD));
        const beat = 0.5 + 0.5 * Math.sin(time * (3 + 2 * urge));
        alarmMat.color.lerpColors(calm, urgent, urge);
        alarmMat.opacity = 0.25 + 0.75 * beat;
        alarm.scale.setScalar(1 + 0.08 * beat);
      }
    },
    setSelected(on) {
      glass.uniforms.uPulse.value = on ? 0.3 : 0;
    },
  };
};
