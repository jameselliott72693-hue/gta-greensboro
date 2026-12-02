import { I40_Z } from './roads.js';

function rect(x, z, x0, z0, x1, z1) {
  return x >= x0 && x <= x1 && z >= z0 && z <= z1;
}

const LAKE = { x: 28, z: 342, r: 56 };

export function sampleDistrict(x, z) {
  const dLake = Math.hypot(x - LAKE.x, z - LAKE.z);
  if (dLake < LAKE.r) return { id: 'lake', name: 'Lake Brandt', kind: 'water' };
  if (Math.abs(z - I40_Z) < 16 && Math.abs(x) < 370) return { id: 'i40', name: 'I-40', kind: 'highway' };
  if (Math.abs(x - 304) < 16 && z > -236 && z < 248) return { id: 'i85', name: 'I-85', kind: 'highway' };
  if (Math.abs(z - 228) < 15 && x > -260 && x < 340) return { id: 'i840', name: 'I-840', kind: 'highway' };
  if (Math.abs(x + 304) < 15 && z > -236 && z < 210) return { id: 'i73', name: 'I-73', kind: 'highway' };
  if (dLake < LAKE.r + 24) return { id: 'lakeshore', name: 'Lake Brandt', kind: 'park' };
  if (rect(x, z, -200, 250, -15, 345)) return { id: 'burmil', name: 'Bur-Mil Park', kind: 'park' };
  if (rect(x, z, -285, 108, -135, 188)) return { id: 'friendly', name: 'Friendly Center', kind: 'commercial' };
  if (rect(x, z, -310, -320, -140, -242)) return { id: 'fourseasons', name: 'Four Seasons', kind: 'commercial' };
  if (rect(x, z, -275, -125, -142, 12)) return { id: 'uncg', name: 'UNCG', kind: 'campus' };
  if (rect(x, z, 150, -8, 275, 130)) return { id: 'ncatt', name: 'NC A&T', kind: 'campus' };
  if (rect(x, z, 10, -200, 100, -128)) return { id: 'stadium', name: 'Hopper Field', kind: 'stadium' };
  if (rect(x, z, -100, -202, 15, -158)) return { id: 'coliseum', name: 'Greensboro Coliseum', kind: 'civic' };
  if (rect(x, z, 100, 78, 175, 160)) return { id: 'cone', name: 'Cone Hospital', kind: 'civic' };
  if (rect(x, z, -115, -100, -52, -18)) return { id: 'lindley', name: 'Lindley Park', kind: 'houses' };
  if (rect(x, z, -155, -78, 155, 82)) return { id: 'downtown', name: 'Downtown Greensboro', kind: 'downtown' };
  if (rect(x, z, -160, -205, 120, -78)) return { id: 'southelm', name: 'South Elm', kind: 'midrise' };
  if (rect(x, z, -130, 82, 70, 168)) return { id: 'fisher', name: 'Fisher Park', kind: 'houses' };
  if (rect(x, z, 15, 158, 170, 210)) return { id: 'irving', name: 'Irving Park', kind: 'houses' };

  if (z > 175) return { id: 'north', name: 'North Greensboro', kind: 'houses' };
  if (x > 100) return { id: 'east', name: 'East Greensboro', kind: 'houses' };
  if (x < -100) return { id: 'west', name: 'West Greensboro', kind: 'houses' };
  return { id: 'city', name: 'Greensboro', kind: 'houses' };
}

/** Footprints kept clear for hand-built landmarks. */
export function reserved(x, z) {
  if (Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r + 22) return true;
  if (rect(x, z, -198, 248, -18, 340)) return true;
  if (rect(x, z, -268, 116, -148, 180)) return true;
  if (rect(x, z, -285, -310, -150, -246)) return true;
  if (rect(x, z, -206, -82, -138, -14)) return true;
  if (rect(x, z, 168, 16, 248, 100)) return true;
  if (rect(x, z, 24, -196, 88, -154)) return true;
  if (rect(x, z, -78, -200, 8, -164)) return true;
  if (rect(x, z, 96, 74, 180, 162)) return true;
  if (rect(x, z, 8, 6, 34, 30)) return true;
  if (rect(x, z, -36, -30, -10, -2)) return true;
  if (rect(x, z, -152, -32, -128, -2)) return true;
  if (rect(x, z, -152, -96, -128, -64)) return true;
  return false;
}

export const LAKE_CENTER = LAKE;

export const SKIP_BUILDING_KINDS = new Set(['water', 'park', 'stadium', 'commercial', 'highway']);
