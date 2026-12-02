import { pointOnRoad } from './roads.js';

/** Gameplay anchors, derived from the road graph so they stay on the map. */
export const places = {
  player: () => pointOnRoad('selm', 0.18, -9),
  hero: () => pointOnRoad('selm', 0.3, -6.3),
  hospital: () => pointOnRoad('summit', 0.62, 0),
  garage: () => pointOnRoad('eugene', 0.558, 0),
  policeCar: () => pointOnRoad('eugene', 0.3, -4.2),
  rallyCar: () => pointOnRoad('gatecity', 0.22, -4.4),
};
