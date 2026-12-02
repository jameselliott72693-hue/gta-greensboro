import { pointOnRoad } from './roads.js';

function spot(id, t, side = 0) {
  const p = pointOnRoad(id, t, side);
  return { x: p.x, z: p.z, yaw: p.yaw };
}

export function buildMissions() {
  return [
    {
      id: 'hopper',
      title: 'Hopper Run',
      blurb: 'Pick up the gameday crate at Hopper Field and drop it off at UNCG.',
      reward: 600,
      time: 90,
      heat: 0,
      start: spot('selm', 0.26, -10),
      startRadius: 6.5,
      stages: [
        { ...spot('stadium', 0.62, 0), r: 8, label: 'Pick up the crate on Stadium Drive' },
        { ...spot('spring', 0.39, 0), r: 9, label: 'Drop the crate at UNC Greensboro' },
      ],
    },
    {
      id: 'pizza',
      title: 'Friendly Delivery',
      blurb: 'Grab an order at Friendly Center and run it down to Market Street.',
      reward: 500,
      time: 110,
      heat: 0,
      start: spot('fcdrive', 0.28, 9),
      startRadius: 7,
      stages: [
        { ...spot('fcdrive', 0.62, 0), r: 8, label: 'Pick up the order at Friendly Center' },
        { ...spot('market', 0.86, 0), r: 8, label: 'Deliver to Market Street' },
      ],
    },
    {
      id: 'parts',
      title: 'Four Seasons Parts',
      blurb: 'Haul auto parts from Four Seasons Town Centre to the NC A&T shop.',
      reward: 750,
      time: 120,
      heat: 0,
      start: spot('fsblvd', 0.58, 0),
      startRadius: 8,
      stages: [
        { ...spot('koury', 0.45, 0), r: 9, label: 'Pick up the parts at Four Seasons' },
        { ...spot('benbow', 0.52, 0), r: 9, label: 'Drop the parts at NC A&T' },
      ],
    },
    {
      id: 'getaway',
      title: 'South Elm Heat',
      blurb: 'The score is hot. Reach Bur-Mil Park before Greensboro PD boxes you in.',
      reward: 2000,
      time: 75,
      heat: 2,
      start: spot('stadium', 0.28, -8),
      startRadius: 8,
      stages: [
        { ...spot('battleground', 0.9, 0), r: 13, label: 'Make the drop at Bur-Mil Park' },
      ],
    },
    {
      id: 'rally',
      title: 'Urban Loop Rally',
      blurb: 'Beat the clock around I-40 and the Urban Loop. A coupe helps.',
      reward: 1500,
      time: 100,
      heat: 0,
      start: spot('i40', 0.2, 0),
      startRadius: 12,
      stages: [
        { ...spot('i40', 0.62, 0), r: 16, label: 'Checkpoint — I-40 east of downtown' },
        { ...spot('i85', 0.5, 0), r: 16, label: 'Checkpoint — I-85 north' },
        { ...spot('i840', 0.55, 0), r: 16, label: 'Checkpoint — I-840' },
        { ...spot('i73', 0.55, 0), r: 16, label: 'Checkpoint — I-73' },
        { ...spot('i40', 0.22, 0), r: 16, label: 'Finish on I-40' },
      ],
    },
  ];
}

export class MissionDirector {
  constructor() {
    this.list = buildMissions();
    this.active = null;
    this.cooldowns = new Map();
  }

  cooldownLeft(id) {
    return Math.max(0, this.cooldowns.get(id) || 0);
  }

  nearbyStart(x, z) {
    if (this.active) return null;
    let best = null;
    let bestD = Infinity;
    for (const mission of this.list) {
      if (this.cooldownLeft(mission.id) > 0) continue;
      const d = Math.hypot(x - mission.start.x, z - mission.start.z);
      if (d < mission.startRadius && d < bestD) {
        best = mission;
        bestD = d;
      }
    }
    return best;
  }

  tryStart(x, z) {
    const mission = this.nearbyStart(x, z);
    if (!mission) return null;
    this.active = {
      id: mission.id,
      title: mission.title,
      blurb: mission.blurb,
      reward: mission.reward,
      heat: mission.heat,
      timeLeft: mission.time,
      time: mission.time,
      stage: 0,
      stages: mission.stages,
    };
    return this.active;
  }

  fail(reason) {
    if (!this.active) return null;
    const mission = this.active;
    this.active = null;
    this.cooldowns.set(mission.id, 4);
    return { type: 'fail', mission, reason };
  }

  update(dt, x, z) {
    const events = [];
    for (const [id, left] of this.cooldowns) {
      const next = left - dt;
      if (next <= 0) this.cooldowns.delete(id);
      else this.cooldowns.set(id, next);
    }
    if (!this.active) return events;
    const mission = this.active;
    mission.timeLeft -= dt;
    if (mission.timeLeft <= 0) {
      events.push(this.fail('Time ran out'));
      return events;
    }
    const stage = mission.stages[mission.stage];
    if (Math.hypot(x - stage.x, z - stage.z) <= stage.r) {
      mission.stage += 1;
      if (mission.stage >= mission.stages.length) {
        events.push({ type: 'complete', mission });
        this.cooldowns.set(mission.id, 8);
        this.active = null;
      } else {
        events.push({ type: 'advance', mission, stage: mission.stages[mission.stage] });
      }
    }
    return events;
  }

  objective() {
    if (!this.active) return null;
    return this.active.stages[this.active.stage];
  }
}
