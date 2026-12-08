import { ROADS } from './roads.js';
import { angDiff } from './util.js';

/**
 * Road graph for the GPS.
 * Nodes are crossings and road ends. Edges follow centerlines, plus a short
 * bridge where two road ends were drawn a few meters apart.
 * A* runs from the nearest point on that graph to the player to the nearest
 * point to the mission target.
 */

const CLUSTER = 3.5;
const ON_ROAD = 4.6;
const BRIDGE = 36;

function projectSeg(px, pz, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const l2 = dx * dx + dz * dz || 1;
  const raw = ((px - ax) * dx + (pz - az) * dz) / l2;
  const t = Math.max(0, Math.min(1, raw));
  const x = ax + dx * t;
  const z = az + dz * t;
  return { t, raw, x, z, dist: Math.hypot(px - x, pz - z), len: Math.sqrt(l2) };
}

function segmentsCross(a, b) {
  const dax = a.bx - a.ax;
  const daz = a.bz - a.az;
  const dbx = b.bx - b.ax;
  const dbz = b.bz - b.az;
  const den = dax * dbz - daz * dbx;
  if (Math.abs(den) < 1e-6) return null;
  const ox = b.ax - a.ax;
  const oz = b.az - a.az;
  const ta = (ox * dbz - oz * dbx) / den;
  const tb = (ox * daz - oz * dax) / den;
  if (ta < -0.001 || ta > 1.001 || tb < -0.001 || tb > 1.001) return null;
  return { x: a.ax + dax * ta, z: a.az + daz * ta };
}

function clusterSeeds(seeds) {
  const nodes = [];
  for (const p of seeds) {
    let found = false;
    for (const node of nodes) {
      if (Math.hypot(node.x - p.x, node.z - p.z) <= CLUSTER) {
        found = true;
        break;
      }
    }
    if (!found) nodes.push({ x: p.x, z: p.z });
  }
  return nodes;
}

function assemble(seeds, links) {
  const nodes = clusterSeeds(seeds);
  const adj = nodes.map(() => []);
  const stops = new Map();

  function addEdge(a, b, road) {
    if (a === b) return;
    const len = Math.hypot(nodes[a].x - nodes[b].x, nodes[a].z - nodes[b].z);
    if (len < 0.35) return;
    const push = (from, to) => {
      const list = adj[from];
      const existing = list.find((edge) => edge.to === to);
      if (existing) {
        if (len < existing.len - 0.01) {
          existing.len = len;
          existing.road = road;
        }
        return;
      }
      list.push({ to, len, road });
    };
    push(a, b);
    push(b, a);
  }

  for (const road of ROADS) {
    const on = [];
    for (let i = 0; i < nodes.length; i++) {
      const hit = projectSeg(nodes[i].x, nodes[i].z, road.ax, road.az, road.bx, road.bz);
      if (hit.dist <= ON_ROAD && hit.raw >= -0.03 && hit.raw <= 1.03) {
        on.push({ id: i, t: hit.t });
      }
    }
    on.sort((a, b) => a.t - b.t);
    const uniq = [];
    for (const stop of on) {
      if (uniq.length && uniq[uniq.length - 1].id === stop.id) continue;
      uniq.push(stop);
    }
    stops.set(road.id, uniq);
    for (let i = 1; i < uniq.length; i++) addEdge(uniq[i - 1].id, uniq[i].id, road.name);
  }

  const bridges = [];
  for (const link of links) {
    const a = nearestNode(link.endX, link.endZ, nodes);
    const b = nearestNode(link.x, link.z, nodes);
    const before = adj[a].some((edge) => edge.to === b);
    addEdge(a, b, link.road);
    if (!before && a !== b) {
      bridges.push({
        span: Math.hypot(nodes[a].x - nodes[b].x, nodes[a].z - nodes[b].z),
        from: link.from,
        to: link.to,
      });
    }
  }

  return { nodes, adj, stops, bridges, components: countComponents(adj) };
}

function countComponents(adj) {
  const seen = new Set();
  let count = 0;
  for (let i = 0; i < adj.length; i++) {
    if (seen.has(i)) continue;
    count += 1;
    const stack = [i];
    seen.add(i);
    while (stack.length) {
      const id = stack.pop();
      for (const edge of adj[id]) {
        if (seen.has(edge.to)) continue;
        seen.add(edge.to);
        stack.push(edge.to);
      }
    }
  }
  return count;
}

function componentIds(adj) {
  const comp = new Array(adj.length).fill(-1);
  let count = 0;
  for (let i = 0; i < adj.length; i++) {
    if (comp[i] !== -1) continue;
    const stack = [i];
    comp[i] = count;
    while (stack.length) {
      const id = stack.pop();
      for (const edge of adj[id]) {
        if (comp[edge.to] !== -1) continue;
        comp[edge.to] = count;
        stack.push(edge.to);
      }
    }
    count += 1;
  }
  return comp;
}

/** Join authored gaps, such as High Point Road stopping short of Four Seasons. */
function gapLinks(graph) {
  const comp = componentIds(graph.adj);
  const candidates = [];
  for (const road of ROADS) {
    const own = graph.stops.get(road.id);
    if (!own || !own.length) continue;
    const ownComp = comp[own[0].id];
    for (const end of [[road.ax, road.az], [road.bx, road.bz]]) {
      for (const other of ROADS) {
        if (other.id === road.id) continue;
        const stops = graph.stops.get(other.id);
        if (!stops || !stops.length) continue;
        if (comp[stops[0].id] === ownComp) continue;
        const hit = projectSeg(end[0], end[1], other.ax, other.az, other.bx, other.bz);
        if (hit.dist < 1 || hit.dist > BRIDGE) continue;
        if (hit.raw < -0.02 || hit.raw > 1.02) continue;
        candidates.push({
          dist: hit.dist,
          x: hit.x,
          z: hit.z,
          endX: end[0],
          endZ: end[1],
          from: road.id,
          to: other.id,
          road: other.name,
          ownComp,
          otherComp: comp[stops[0].id],
        });
      }
    }
  }
  candidates.sort((a, b) => a.dist - b.dist);
  const parent = new Map();
  const find = (id) => {
    if (!parent.has(id)) parent.set(id, id);
    if (parent.get(id) !== id) parent.set(id, find(parent.get(id)));
    return parent.get(id);
  };
  const union = (a, b) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(ra, rb);
  };
  const accepted = [];
  for (const link of candidates) {
    if (find(link.ownComp) === find(link.otherComp)) continue;
    union(link.ownComp, link.otherComp);
    accepted.push(link);
  }
  return accepted;
}

function buildGraph() {
  const seeds = [];
  for (let i = 0; i < ROADS.length; i++) {
    for (let j = i + 1; j < ROADS.length; j++) {
      const hit = segmentsCross(ROADS[i], ROADS[j]);
      if (hit) seeds.push(hit);
    }
  }
  for (const road of ROADS) {
    seeds.push({ x: road.ax, z: road.az });
    seeds.push({ x: road.bx, z: road.bz });
  }
  const draft = assemble(seeds, []);
  const links = gapLinks(draft);
  const extras = links.map((link) => ({ x: link.x, z: link.z }));
  return assemble(seeds.concat(extras), links);
}

function nearestNode(x, z, nodes) {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < nodes.length; i++) {
    const d = Math.hypot(nodes[i].x - x, nodes[i].z - z);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

const GRAPH = buildGraph();

export function graphInfo() {
  let edges = 0;
  for (const list of GRAPH.adj) edges += list.length;
  return {
    nodes: GRAPH.nodes.length,
    edges: edges / 2,
    components: GRAPH.components,
    bridges: GRAPH.bridges.map((bridge) => ({ ...bridge })),
  };
}

export function closestNodeId(x, z) {
  return nearestNode(x, z, GRAPH.nodes);
}

function locate(x, z) {
  let best = null;
  for (const road of ROADS) {
    const hit = projectSeg(x, z, road.ax, road.az, road.bx, road.bz);
    if (!best || hit.dist < best.dist) best = { ...hit, road };
  }
  return best;
}

function astar(startId, goalId, goalX, goalZ, extra, position) {
  const gScore = new Map([[startId, 0]]);
  const came = new Map();
  const open = [startId];
  const closed = new Set();
  const heuristic = (id) => {
    const p = position(id);
    return Math.hypot(p.x - goalX, p.z - goalZ);
  };
  const score = new Map([[startId, heuristic(startId)]]);

  while (open.length) {
    let pick = 0;
    for (let i = 1; i < open.length; i++) {
      if ((score.get(open[i]) ?? Infinity) < (score.get(open[pick]) ?? Infinity)) pick = i;
    }
    const current = open.splice(pick, 1)[0];
    if (current === goalId) {
      const ids = [goalId];
      let walk = goalId;
      while (walk !== startId) {
        const step = came.get(walk);
        if (!step) return null;
        walk = step.from;
        ids.push(walk);
      }
      ids.reverse();
      return { ids, came, length: gScore.get(goalId) };
    }
    if (closed.has(current)) continue;
    closed.add(current);
    const neighbors = current >= 0 ? GRAPH.adj[current] : [];
    const more = extra.get(current);
    const list = more ? neighbors.concat(more) : neighbors;
    for (const edge of list) {
      const next = gScore.get(current) + edge.len;
      if (next >= (gScore.get(edge.to) ?? Infinity)) continue;
      gScore.set(edge.to, next);
      came.set(edge.to, { from: current, road: edge.road });
      score.set(edge.to, next + heuristic(edge.to));
      open.push(edge.to);
    }
  }
  return null;
}

function linkOut(extra, from, to, len, road) {
  if (len < 0.05) len = 0.05;
  const list = extra.get(from) || [];
  list.push({ to, len, road });
  extra.set(from, list);
}

function attach(extra, id, loc, towardGoal) {
  const stops = GRAPH.stops.get(loc.road.id) || [];
  let prev = null;
  let next = null;
  for (const stop of stops) {
    if (stop.t <= loc.t + 0.0008) prev = stop;
    if (next == null && stop.t >= loc.t - 0.0008) next = stop;
  }
  const join = (stop) => {
    if (!stop) return;
    const node = GRAPH.nodes[stop.id];
    const len = Math.hypot(node.x - loc.x, node.z - loc.z);
    if (towardGoal) linkOut(extra, stop.id, id, len, loc.road.name);
    else linkOut(extra, id, stop.id, len, loc.road.name);
  };
  join(prev);
  if (next && (!prev || next.id !== prev.id)) join(next);
}

export function planRoute(ax, az, bx, bz) {
  const start = locate(ax, az);
  const goal = locate(bx, bz);
  const straight = Math.hypot(bx - ax, bz - az);
  const fallback = {
    points: [
      { x: ax, z: az, road: '' },
      { x: bx, z: bz, road: '' },
    ],
    length: straight,
  };
  if (!start || !goal) return fallback;

  const startId = -1;
  const goalId = -2;
  const extra = new Map();
  attach(extra, startId, start, false);
  attach(extra, goalId, goal, true);
  if (start.road.id === goal.road.id) {
    linkOut(extra, startId, goalId, Math.abs(start.t - goal.t) * start.len, start.road.name);
  }

  const position = (id) => {
    if (id === startId) return start;
    if (id === goalId) return goal;
    return GRAPH.nodes[id];
  };
  const found = astar(startId, goalId, goal.x, goal.z, extra, position);
  if (!found) return fallback;

  const points = [{ x: ax, z: az, road: '' }];
  for (let i = 0; i < found.ids.length; i++) {
    const id = found.ids[i];
    const at = position(id);
    const road = i === 0 ? (start.road.name) : (found.came.get(id)?.road || '');
    const last = points[points.length - 1];
    if (Math.hypot(last.x - at.x, last.z - at.z) < 0.4) {
      if (road) last.road = last.road || road;
      continue;
    }
    points.push({ x: at.x, z: at.z, road });
  }
  const tail = points[points.length - 1];
  if (Math.hypot(tail.x - bx, tail.z - bz) >= 0.4) {
    points.push({ x: bx, z: bz, road: goal.road.name });
  }
  let length = 0;
  for (let i = 1; i < points.length; i++) {
    length += Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z);
  }
  return { points, length };
}

export function followRoute(points, x, z) {
  if (!points || points.length < 2) {
    return { draw: [], remain: 0, dist: Infinity, hint: '' };
  }
  let best = Infinity;
  let bestI = 0;
  let bx = points[0].x;
  let bz = points[0].z;
  for (let i = 0; i < points.length - 1; i++) {
    const hit = projectSeg(x, z, points[i].x, points[i].z, points[i + 1].x, points[i + 1].z);
    if (hit.dist < best) {
      best = hit.dist;
      bestI = i;
      bx = hit.x;
      bz = hit.z;
    }
  }
  const draw = [{ x, z, road: '' }];
  const headRoad = points[bestI + 1].road || points[bestI].road || '';
  draw.push({ x: bx, z: bz, road: headRoad });
  for (let i = bestI + 1; i < points.length; i++) draw.push(points[i]);
  const compact = [];
  for (const point of draw) {
    const last = compact[compact.length - 1];
    if (last && Math.hypot(last.x - point.x, last.z - point.z) < 0.35) continue;
    compact.push(point);
  }
  let remain = 0;
  for (let i = 1; i < compact.length; i++) {
    remain += Math.hypot(compact[i].x - compact[i - 1].x, compact[i].z - compact[i - 1].z);
  }
  return { draw: compact, remain, dist: best, hint: turnHint(compact, remain) };
}

export function pointAlong(points, distance) {
  if (!points || points.length < 2) return null;
  let left = distance;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const span = Math.hypot(b.x - a.x, b.z - a.z);
    if (span < 0.001) continue;
    if (left <= span) {
      const t = left / span;
      return {
        x: a.x + (b.x - a.x) * t,
        z: a.z + (b.z - a.z) * t,
        yaw: Math.atan2(b.x - a.x, b.z - a.z),
      };
    }
    left -= span;
  }
  return null;
}

function turnHint(points, remain) {
  if (remain < 28) return 'Destination ahead';
  let traveled = 0;
  const current = points[1]?.road || '';
  for (let i = 1; i < points.length - 1; i++) {
    const a = points[i - 1];
    const b = points[i];
    const c = points[i + 1];
    traveled += Math.hypot(b.x - a.x, b.z - a.z);
    if (traveled < 12) continue;
    const turn = angDiff(
      Math.atan2(b.x - a.x, b.z - a.z),
      Math.atan2(c.x - b.x, c.z - b.z),
    );
    if (Math.abs(turn) < 0.42) continue;
    const dir = turn > 0 ? 'right' : 'left';
    const street = c.road || b.road || 'the road';
    return `Turn ${dir} onto ${street} · ${Math.round(traveled)} m`;
  }
  return current ? `Continue on ${current}` : '';
}
