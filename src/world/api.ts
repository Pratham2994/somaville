import type * as THREE from 'three';
import type { Vitals } from '../sim/vitals.ts';
import type { OrganId } from './layout.ts';

export interface OrganView {
  group: THREE.Group;
  // Meshes that select this organ when clicked. The world tags them with the organ id.
  // userData.headStart, in body units, lets a small part win over what lies in front of it. Negative makes it lose.
  pickables: THREE.Object3D[];
  // Called every frame. time is real seconds, dt is real seconds since the last frame.
  update(v: Vitals, time: number, dt: number): void;
  // Optional: brighten the district while it is selected or hovered.
  setSelected?(on: boolean): void;
}

export type OrganFactory = () => OrganView;

export interface LabelAnchor {
  id: OrganId;
  x: number;
  y: number;
  visible: boolean;
}

export type Swallow = 'coffee' | 'water' | 'meal';

export interface World {
  update(v: Vitals, dt: number): void;
  select(id: OrganId | null): void;
  // Shows a mouthful going down. With follow, the camera goes with it until the player touches the view.
  swallow(kind: Swallow, follow: boolean): void;
  onPick(cb: (id: OrganId | null) => void): void;
  // The district under the mouse, or null.
  onHover(cb: (id: OrganId | null) => void): void;
  labelAnchors(): LabelAnchor[];
  resetView(): void;
  // For a fresh body: the home view, and nothing left on its way down.
  reset(): void;
  resize(): void;
}
