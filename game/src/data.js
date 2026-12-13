// Lanternfall Tactics — data: classes, terrain, missions, boons.
// Everything here is plain data; the engine in game.js interprets it.

export const W = 12, H = 9;

export const TERRAIN = {
  '.': { name: 'Embergrass', cost: 1, evade: 0,  desc: 'Open ground.' },
  'F': { name: 'Lanternwood', cost: 2, evade: 25, desc: '+25 evade. Costs 2 to enter.' },
  'H': { name: 'Skyhill',     cost: 2, evade: 10, desc: 'High ground: +10 hit, +1 range for bows. Costs 2.' },
  'W': { name: 'Cloudsea',    cost: 99, evade: 0, desc: 'Impassable.' },
  'R': { name: 'Old Ruins',   cost: 1, evade: 15, desc: '+15 evade among broken pillars.' },
  'S': { name: 'Lantern Shrine', cost: 1, evade: 10, desc: 'Hold it at the end of your turn to capture.' },
  'B': { name: 'Rope Bridge', cost: 1, evade: 0,  desc: 'A swaying bridge over the cloudsea.' },
};

// kind drives the silhouette drawn in art.js; ability is interpreted in game.js.
export const CLASSES = {
  blade:  { label: 'Lantern Blade', hp: 36, move: 5, minR: 1, maxR: 1, dmg: 12, hit: 90, crit: 10,
            ability: { name: 'Whirlwind', cd: 3, kind: 'aoeSelf', dmg: 9, desc: 'Hit every adjacent enemy for 9 and stun one turn (60%).' } },
  bow:    { label: 'Sky Archer', hp: 25, move: 5, minR: 2, maxR: 3, dmg: 10, hit: 88, crit: 15,
            ability: { name: 'Lantern Volley', cd: 3, kind: 'aoeTile', range: 4, radius: 1, dmg: 8, desc: 'Rain arrows on a tile and its neighbours for 8.' } },
  mage:   { label: 'Ember Mage', hp: 23, move: 4, minR: 1, maxR: 2, dmg: 13, hit: 85, crit: 10,
            ability: { name: 'Ember Nova', cd: 3, kind: 'aoeTile', range: 3, radius: 1, dmg: 10, burn: true, desc: 'Blast a 3x3 area for 10 and set enemies burning.' } },
  healer: { label: 'Dawn Mender', hp: 27, move: 5, minR: 1, maxR: 2, dmg: 7, hit: 90, crit: 5,
            ability: { name: 'Mending Light', cd: 2, kind: 'heal', range: 3, heal: 16, desc: 'Heal an ally for 16 and grant a 6-point shield.' } },
  rogue:  { label: 'Gloam Rogue', hp: 28, move: 7, minR: 1, maxR: 1, dmg: 10, hit: 92, crit: 30,
            ability: { name: 'Shadow Strike', cd: 3, kind: 'dashStrike', range: 4, dmg: 14, desc: 'Dash to an enemy within 4 and strike for 14, poisoning them.' } },
  brute:  { label: 'Ash Brute', hp: 38, move: 4, minR: 1, maxR: 1, dmg: 12, hit: 82, crit: 10,
            ability: { name: 'Cinder Slam', cd: 3, kind: 'aoeSelf', dmg: 8, desc: 'Slam all adjacent foes.' } },
  archer: { label: 'Gloam Archer', hp: 24, move: 5, minR: 2, maxR: 3, dmg: 9, hit: 86, crit: 10,
            ability: { name: 'Volley', cd: 3, kind: 'aoeTile', range: 4, radius: 1, dmg: 6, desc: 'Arrows over an area.' } },
  cultist:{ label: 'Ember Cultist', hp: 24, move: 4, minR: 1, maxR: 2, dmg: 11, hit: 84, crit: 10,
            ability: { name: 'Cinder Burst', cd: 3, kind: 'aoeTile', range: 3, radius: 1, dmg: 7, burn: true, desc: 'Burning blast.' } },
  wolf:   { label: 'Cloud Wolf', hp: 26, move: 7, minR: 1, maxR: 1, dmg: 9, hit: 90, crit: 15,
            ability: { name: 'Pounce', cd: 3, kind: 'dashStrike', range: 3, dmg: 12, desc: 'Leap and bite.' } },
  acolyte:{ label: 'Gloam Acolyte', hp: 25, move: 5, minR: 1, maxR: 2, dmg: 7, hit: 88, crit: 5,
            ability: { name: 'Dark Mend', cd: 2, kind: 'heal', range: 3, heal: 14, desc: 'Heal an ally.' } },
  warden: { label: 'The Ash Warden', hp: 64, move: 4, minR: 1, maxR: 2, dmg: 15, hit: 86, crit: 15, boss: true,
            ability: { name: 'Pyre Nova', cd: 3, kind: 'aoeTile', range: 3, radius: 1, dmg: 12, burn: true, desc: 'A ring of ash-fire.' } },
};

export const SQUAD = [
  { name: 'Kael',  kind: 'blade',  color: '#e8b64c' },
  { name: 'Mira',  kind: 'bow',    color: '#57c785' },
  { name: 'Soren', kind: 'mage',   color: '#e0643c' },
  { name: 'Lian',  kind: 'healer', color: '#f2e3b3' },
  { name: 'Nia',   kind: 'rogue',  color: '#9a7bd8' },
];

export const MISSIONS = [
  {
    title: 'I · Shore of Embers', objective: 'Rout every Ashbound raider', kind: 'rout',
    intro: 'Raiders have doused the shore lanterns. Relight the way — with steel.',
    map: [
      '....FF...HH.',
      '.FF....F....',
      '....RR...F..',
      '..F.RR....W.',
      '.....BB.WW..',
      '.HH..BB..W..',
      '....F....FF.',
      '.F.....R....',
      '...HH...F...',
    ],
    squadAt: [[1, 7], [0, 5], [2, 8], [0, 8], [3, 7]],
    foes: [
      ['brute', 'Bramm', 8, 3], ['archer', 'Vex', 10, 1], ['wolf', 'Fang', 8, 6],
      ['cultist', 'Pyra', 9, 7], ['brute', 'Odo', 10, 5], ['archer', 'Slink', 6, 1],
      ['wolf', 'Rime', 6, 3],
    ],
  },
  {
    title: 'II · The Drowned Shrine', objective: 'Capture the shrine (hold it 2 turns) or rout the foe', kind: 'capture',
    intro: 'The shrine lantern still burns under the cloudsea mist. Stand in its light.',
    map: [
      '.FF..WW...F.',
      '....FWW..HH.',
      '.R...BB....F',
      '.....BBS.F..',
      '.HH..BB.....',
      '....F.WW.RR.',
      '.F...WW..R..',
      '....HH...FF.',
      '..F.....F...',
    ],
    squadAt: [[1, 4], [0, 2], [1, 6], [0, 6], [2, 3]],
    foes: [
      ['brute', 'Hald', 8, 4], ['archer', 'Vex', 10, 2], ['cultist', 'Pyra', 9, 6],
      ['acolyte', 'Mourn', 11, 5], ['wolf', 'Fang', 7, 1], ['brute', 'Odo', 9, 3],
      ['archer', 'Slink', 11, 7], ['wolf', 'Rime', 6, 7],
    ],
  },
  {
    title: 'III · The Ash Warden', objective: 'Defeat the Ash Warden', kind: 'boss',
    intro: 'At the last lantern waits the Warden, who snuffed a hundred lights. End it.',
    map: [
      'HH...RR...HH',
      '.F..R..R..F.',
      '....FFFF....',
      '.R........R.',
      '..F..SS..F..',
      '....FFFF....',
      '.HH......HH.',
      '...F.RR.F...',
      '....R..R....',
    ],
    squadAt: [[5, 8], [3, 7], [6, 8], [8, 7], [4, 6]],
    foes: [
      ['warden', 'Ash Warden', 5, 1], ['cultist', 'Pyra', 3, 2], ['cultist', 'Cinder', 8, 2],
      ['brute', 'Bramm', 4, 3], ['brute', 'Hald', 7, 3], ['archer', 'Vex', 2, 1],
      ['archer', 'Slink', 9, 1], ['acolyte', 'Mourn', 6, 0],
    ],
  },
];

export const BOONS = [
  { id: 'vitality', icon: '♥', name: 'Lantern Vitality', desc: 'Whole squad: +6 max HP and heal 12.' },
  { id: 'edge', icon: '⚔', name: 'Keened Edges', desc: 'Whole squad: +2 damage on every attack.' },
  { id: 'wind', icon: '➤', name: 'Skywind Boots', desc: 'Whole squad: +1 movement.' },
  { id: 'focus', icon: '✦', name: 'Ember Focus', desc: 'Abilities cool down 1 turn faster (min 1).' },
  { id: 'aegis', icon: '⛨', name: 'Dawn Aegis', desc: 'Start each mission with a 10-point shield.' },
  { id: 'luck', icon: '☀', name: 'First Light', desc: 'Whole squad: +10 hit and +8 crit.' },
];
