// ---------- Static game data ----------
// Colors are [hue, saturation, lightness]
const ELEMENTS = {
  fire:   { name: 'Fire',   icon: '🔥', glow: '#ff6a00', body: [8, 78, 34],   belly: [34, 88, 55],  wing: [2, 70, 26],   horn: [25, 15, 16], eye: 42,  stat: { str: 1.1, spd: 1.0, agi: 0.9, pow: 1.35, vit: 0.95 } },
  ice:    { name: 'Ice',    icon: '❄️', glow: '#9fe8ff', body: [200, 42, 68], belly: [195, 35, 90], wing: [205, 55, 58], horn: [210, 25, 92], eye: 190, stat: { str: 1.0, spd: 1.0, agi: 1.2, pow: 1.2, vit: 1.05 } },
  storm:  { name: 'Storm',  icon: '⚡', glow: '#b48cff', body: [245, 42, 30], belly: [220, 35, 60], wing: [262, 48, 33], horn: [240, 15, 80], eye: 200, stat: { str: 1.0, spd: 1.35, agi: 1.15, pow: 1.15, vit: 0.9 } },
  earth:  { name: 'Earth',  icon: '🪨', glow: '#ffb347', body: [30, 38, 30],  belly: [40, 35, 55],  wing: [25, 38, 26],  horn: [35, 20, 66], eye: 35,  stat: { str: 1.3, spd: 0.8, agi: 0.85, pow: 1.0, vit: 1.4 } },
  water:  { name: 'Water',  icon: '🌊', glow: '#3ff0e0', body: [188, 60, 30], belly: [175, 40, 66], wing: [196, 60, 38], horn: [180, 20, 85], eye: 170, stat: { str: 1.0, spd: 1.1, agi: 1.15, pow: 1.1, vit: 1.1 } },
  shadow: { name: 'Shadow', icon: '🌑', glow: '#d040ff', body: [270, 22, 14], belly: [282, 22, 30], wing: [285, 32, 17], horn: [270, 10, 8],  eye: 300, stat: { str: 1.1, spd: 1.15, agi: 1.25, pow: 1.2, vit: 0.9 } },
  light:  { name: 'Light',  icon: '☀️', glow: '#fff2a0', body: [44, 55, 70],  belly: [48, 70, 88],  wing: [40, 80, 62],  horn: [45, 55, 52], eye: 50,  stat: { str: 1.0, spd: 1.15, agi: 1.0, pow: 1.25, vit: 1.15 } },
  nature: { name: 'Nature', icon: '🌿', glow: '#9dff4a', body: [110, 42, 28], belly: [75, 45, 55],  wing: [130, 40, 30], horn: [30, 30, 30], eye: 80,  stat: { str: 1.15, spd: 0.95, agi: 1.05, pow: 1.0, vit: 1.3 } },
};
const ELEMENT_KEYS = Object.keys(ELEMENTS);

// Element advantages (breath attacks)
// Breath damage multiplier: MATCHUP[attacking element][defending element] (missing = 1x).
// Deliberately lopsided: elements resist their own breath, Earth grounds lightning,
// Light scorches Shadow harder than Shadow hurts Light, Ice hits many elements hard but melts against Fire,
// and Shadow is steady but rarely spectacular.
const MATCHUP = {
  fire:   { nature: 1.5, ice: 1.5, fire: 0.5, water: 0.6, earth: 0.7 },
  water:  { fire: 1.5, earth: 1.4, light: 1.2, water: 0.5, nature: 0.6 },
  earth:  { storm: 1.5, fire: 1.3, nature: 0.7, earth: 0.6 },
  storm:  { water: 1.6, shadow: 1.3, earth: 0.3, storm: 0.6 },
  ice:    { nature: 1.5, storm: 1.4, earth: 1.2, light: 1.2, fire: 0.5, ice: 0.5 },
  nature: { water: 1.5, earth: 1.4, fire: 0.6, ice: 0.7, nature: 0.6, shadow: 0.8 },
  shadow: { light: 1.5, nature: 1.2, shadow: 0.4, ice: 0.8 },
  light:  { shadow: 1.6, light: 0.4, storm: 0.8, fire: 0.7, nature: 0.7, earth: 0.8 },
};
const matchup = (atk, def) => (MATCHUP[atk] && MATCHUP[atk][def]) || 1;

// Species by (sorted) element pair
const SPECIES = {
  'fire|fire': ['Inferno Drake', 'common'], 'ice|ice': ['Frostwing', 'common'], 'storm|storm': ['Thunderclaw', 'common'],
  'earth|earth': ['Stonehide', 'common'], 'water|water': ['Tidecaller', 'common'], 'shadow|shadow': ['Nightshade', 'rare'],
  'light|light': ['Sunscale', 'rare'], 'nature|nature': ['Thornback', 'common'],
  'fire|ice': ['Steam Wyrm', 'rare'], 'fire|storm': ['Plasma Dragon', 'rare'], 'earth|fire': ['Magma Dragon', 'rare'],
  'fire|water': ['Geyser Dragon', 'rare'], 'fire|shadow': ['Hellfire Dragon', 'epic'], 'fire|light': ['Solar Dragon', 'epic'],
  'fire|nature': ['Ashbloom Dragon', 'rare'], 'ice|storm': ['Blizzard Dragon', 'rare'], 'earth|ice': ['Glacier Dragon', 'rare'],
  'ice|water': ['Arctic Serpent', 'rare'], 'ice|shadow': ['Wraith Dragon', 'epic'], 'ice|light': ['Prism Dragon', 'epic'],
  'ice|nature': ['Frostfern Dragon', 'rare'], 'earth|storm': ['Quake Dragon', 'rare'], 'storm|water': ['Tempest Dragon', 'rare'],
  'shadow|storm': ['Voidstorm Dragon', 'epic'], 'light|storm': ['Aurora Dragon', 'epic'], 'nature|storm': ['Gale Dragon', 'rare'],
  'earth|water': ['Mire Dragon', 'rare'], 'earth|shadow': ['Crypt Dragon', 'rare'], 'earth|light': ['Crystal Dragon', 'epic'],
  'earth|nature': ['Forest Titan', 'rare'], 'shadow|water': ['Abyssal Dragon', 'epic'], 'light|water': ['Pearl Dragon', 'rare'],
  'nature|water': ['Coral Dragon', 'rare'], 'light|shadow': ['Eclipse Dragon', 'legendary'], 'nature|shadow': ['Venom Dragon', 'rare'],
  'light|nature': ['Bloom Dragon', 'rare'],
};
const RARITY = {
  common:    { name: 'Common',    color: '#b8c4cc', mult: 1.0,  hatch: 40,  sell: 150 },
  rare:      { name: 'Rare',      color: '#4fb3ff', mult: 1.12, hatch: 80,  sell: 400 },
  epic:      { name: 'Epic',      color: '#c86bff', mult: 1.25, hatch: 140, sell: 1000 },
  legendary: { name: 'Legendary', color: '#ffb52e', mult: 1.4,  hatch: 220, sell: 2500 },
};
const RARITY_ORDER = ['common', 'rare', 'epic', 'legendary'];

const STAGES = {
  egg:       { name: 'Egg' },
  hatchling: { name: 'Hatchling', size: 0.52, head: 1.5,  wing: 0.55, horn: 0.35, neck: 0.65, tail: 0.7,  spikes: 0.35, mult: 0.4, maxLevel: 5 },
  juvenile:  { name: 'Juvenile',  size: 0.76, head: 1.18, wing: 0.82, horn: 0.7,  neck: 0.88, tail: 0.88, spikes: 0.75, mult: 0.7, maxLevel: 12 },
  adult:     { name: 'Adult',     size: 1.0,  head: 1.0,  wing: 1.0,  horn: 1.0,  neck: 1.0,  tail: 1.0,  spikes: 1.0,  mult: 1.0, maxLevel: 40 },
};

const STATS = {
  str: { name: 'Strength', icon: '💪', color: '#ff6b5b' },
  spd: { name: 'Speed',    icon: '💨', color: '#5bd0ff' },
  agi: { name: 'Agility',  icon: '🌀', color: '#8dff7a' },
  pow: { name: 'Breath',   icon: '🔥', color: '#ffb340' },
  vit: { name: 'Vitality', icon: '❤️', color: '#ff7ac8' },
};

const HORN_TYPES = ['Swept', 'Ram Curl', 'Crown', 'Rhino', 'Antlers', 'Bull'];
const PATTERNS = ['None', 'Tiger Stripes', 'Spots', 'Dark Saddle', 'Glowing Veins'];

const RES = {
  gold:    { name: 'Gold',     icon: COIN.html },
  food:    { name: 'Food',     icon: '🍖' },
  wood:    { name: 'Wood',     icon: '🪵' },
  stone:   { name: 'Stone',    icon: '🪨' },
  crystal: { name: 'Crystals', icon: '💎' },
};

// Buildings. size = footprint in tiles. prod = resource per minute per level.
const BUILDINGS = {
  lodge:    { name: "Keeper's Lodge", icon: '🏠', size: 2, max: 1, unlock: 1, cost: { gold: 0 }, desc: 'Your home. Its level caps how far other buildings can be upgraded.' },
  farm:     { name: 'Livestock Farm', icon: '🐑', size: 2, max: 6, unlock: 1, cost: { gold: 100, wood: 40 }, prod: { food: 30 }, desc: 'Raises sheep and boar to feed hungry dragons.' },
  lumber:   { name: 'Lumber Camp',    icon: '🪓', size: 2, max: 4, unlock: 1, cost: { gold: 80 }, prod: { wood: 14 }, desc: 'Woodcutters harvest timber for construction.' },
  quarry:   { name: 'Stone Quarry',   icon: '⛏️', size: 2, max: 4, unlock: 1, cost: { gold: 120, wood: 60 }, prod: { stone: 11 }, desc: 'Cuts stone from the island bedrock.' },
  goldmine: { name: 'Gold Mine',      icon: COIN.html, size: 2, max: 4, unlock: 2, cost: { wood: 120, stone: 80 }, prod: { gold: 26 }, desc: 'Digs gold from deep veins under the island.' },
  crystal:  { name: 'Crystal Mine',   icon: '💎', size: 2, max: 2, unlock: 5, cost: { gold: 1500, stone: 400, wood: 200 }, prod: { crystal: 2 }, desc: 'Extracts rare magical crystals used to empower dragons.' },
  roost:    { name: 'Dragon Roost',   icon: '🪺', size: 2, max: 8, unlock: 1, cost: { gold: 300, stone: 150, wood: 100 }, desc: 'Each roost houses (1 + level) dragons.' },
  hatchery: { name: 'Hatchery',       icon: '🥚', size: 2, max: 1, unlock: 1, cost: { gold: 200, wood: 100 }, desc: 'Warm volcanic sands incubate eggs. One egg slot per level.' },
  breeding: { name: 'Breeding Cave',  icon: '💞', size: 2, max: 1, unlock: 3, cost: { gold: 800, stone: 300, wood: 150 }, desc: 'Pair two adult dragons to produce a new egg.' },
  training: { name: 'Training Grounds', icon: '🏋️', size: 2, max: 2, unlock: 2, cost: { gold: 400, wood: 200 }, desc: 'Train dragons to raise their stats. One training slot per level.' },
  tower:    { name: 'Lookout Tower',  icon: '🗼', size: 1, max: 1, unlock: 2, cost: { gold: 300, wood: 150, stone: 100 }, desc: 'Allows more expeditions at once (1 + level).' },
  arena:    { name: 'Battle Arena',   icon: '⚔️', size: 3, max: 1, unlock: 4, cost: { gold: 1000, stone: 400, wood: 200 }, desc: 'Battle rival keepers. Higher levels raise prize money.' },
  altar:    { name: 'Ritual Altar',   icon: '✨', size: 2, max: 1, unlock: 4, cost: { gold: 1200, stone: 300, crystal: 20 }, desc: 'Design and summon dragons of your own creation.' },
  torch:    { name: 'Brazier',        icon: '🔥', size: 1, max: 20, unlock: 1, cost: { gold: 50, wood: 10 }, beauty: 1, desc: 'Decoration. Island beauty keeps dragons happier.' },
  garden:   { name: 'Flower Grove',   icon: '🌸', size: 1, max: 20, unlock: 1, cost: { gold: 150, wood: 30 }, beauty: 2, desc: 'Decoration. Island beauty keeps dragons happier.' },
  statue:   { name: 'Dragon Statue',  icon: '🗿', size: 1, max: 10, unlock: 3, cost: { gold: 400, stone: 120 }, beauty: 4, desc: 'Decoration. Island beauty keeps dragons happier.' },
};
const BUILD_ORDER = ['farm', 'lumber', 'quarry', 'goldmine', 'roost', 'hatchery', 'training', 'tower', 'breeding', 'arena', 'altar', 'crystal', 'torch', 'garden', 'statue'];
const MAX_BUILDING_LEVEL = 10;

const REGIONS = [
  { id: 'wilds',   name: 'Verdant Wilds',      el: 'nature', lvl: 1, dur: 30,  power: 0,   loot: { food: [60, 120], wood: [40, 90] },     egg: 0.30, desc: 'Ancient forests where mossy Thornbacks nest.' },
  { id: 'canyon',  name: 'Stoneheart Canyons', el: 'earth',  lvl: 1, dur: 45,  power: 0,   loot: { stone: [50, 110], gold: [40, 90] },    egg: 0.28, desc: 'Red canyons echoing with rockslides.' },
  { id: 'peaks',   name: 'Ember Peaks',        el: 'fire',   lvl: 2, dur: 60,  power: 60,  loot: { gold: [90, 180], stone: [40, 80] },    egg: 0.26, desc: 'Volcanoes where Inferno Drakes bathe in lava.' },
  { id: 'coast',   name: 'Abyssal Coast',      el: 'water',  lvl: 3, dur: 75,  power: 90,  loot: { food: [120, 220], crystal: [1, 3] },   egg: 0.25, desc: 'Black-sand shores and roaring tides.' },
  { id: 'glacier', name: 'Frostfang Glacier',  el: 'ice',    lvl: 4, dur: 90,  power: 130, loot: { crystal: [2, 5], gold: [100, 200] },   egg: 0.24, desc: 'Endless blue ice and howling wind.' },
  { id: 'spires',  name: 'Thunder Spires',     el: 'storm',  lvl: 5, dur: 120, power: 180, loot: { gold: [180, 320], crystal: [2, 6] },   egg: 0.22, desc: 'Needle-like peaks lashed by eternal storms.' },
  { id: 'fen',     name: 'Shadowfen Marsh',    el: 'shadow', lvl: 7, dur: 150, power: 250, loot: { crystal: [4, 9], wood: [100, 200] },   egg: 0.20, desc: 'A drowned forest where light goes to die.' },
  { id: 'sunspire',name: 'Sunspire Heights',   el: 'light',  lvl: 8, dur: 180, power: 320, loot: { gold: [300, 520], crystal: [5, 10] },  egg: 0.18, desc: 'Golden cliffs above the clouds, home of radiant dragons.' },
];

const TRAININGS = {
  str: { name: 'Boulder Hauling', desc: 'Drag huge boulders across the beach.', helps: 'Harder 🗡️ Claw Strikes and Guard counter-attacks. Powers 💥 Fury if it is your best attack stat. Claws ignore elements, so they shine against rivals that resist your breath.' },
  spd: { name: 'Sky Sprints',     desc: 'Race the wind around the island.',    helps: 'Act first each round, and a chance to strike twice with 🗡️ Claw when you are faster than your rival.' },
  agi: { name: 'Canyon Weaving',  desc: 'Dodge between narrow rock pillars.',  helps: 'Dodge more claws and breath attacks (better when your Agility beats the rival\'s).' },
  pow: { name: 'Breath Focus',    desc: 'Scorch targets with focused breath.', helps: 'Stronger elemental breath attacks and Guard counters. Powers 💥 Fury if it is your best attack stat. Best when your element is strong against the rival.' },
  vit: { name: 'Endurance Trial', desc: 'Weather storms and crashing surf.',   helps: '+6 max HP per point, and you take less damage from every hit. Helps every dragon survive longer.' },
};

const ARENA_TIERS = [
  { id: 'bronze',   name: 'Bronze League',   lvl: [1, 4],   reward: { gold: 150, crystal: 1 },  keeperLvl: 1 },
  { id: 'silver',   name: 'Silver League',   lvl: [5, 10],  reward: { gold: 400, crystal: 3 },  keeperLvl: 3 },
  { id: 'gold',     name: 'Gold League',     lvl: [11, 18], reward: { gold: 900, crystal: 6 },  keeperLvl: 6 },
  { id: 'champion', name: 'Champion League', lvl: [19, 28], reward: { gold: 2000, crystal: 12 }, keeperLvl: 9 },
  { id: 'legend',   name: 'Legend League',   lvl: [30, 40], reward: { gold: 5000, crystal: 25 }, keeperLvl: 12 },
];

const RIVAL_NAMES = ['Brann the Bold', 'Lady Sereth', 'Old Morwyn', 'Kael Ironhand', 'Ysolde Ashveil', 'Torvik Stormborn', 'Mira Duskwhisper', 'Garrick Flint', 'Elowen Brightmoor', 'The Hooded Rider'];

const QUESTS = [
  { id: 'feed',      text: 'Feed your dragon',                  check: (s) => s.stats.fed >= 1,          reward: { gold: 150 } },
  { id: 'collect',   text: 'Collect food from your Farm',       check: (s) => s.stats.collected >= 1,    reward: { wood: 80 } },
  { id: 'clear',     text: 'Clear a tree or rock on your island', check: (s) => s.stats.cleared >= 1,    reward: { gold: 100 } },
  { id: 'lumber',    text: 'Build a Lumber Camp',               check: (s) => countB(s, 'lumber') >= 1,  reward: { gold: 200 } },
  { id: 'explore',   text: 'Send an expedition to search for dragons', check: (s) => s.stats.expeditions >= 1, reward: { food: 200 } },
  { id: 'hatch',     text: 'Hatch an egg',                      check: (s) => s.stats.hatched >= 1,      reward: { gold: 300 } },
  { id: 'quarry',    text: 'Build a Stone Quarry',              check: (s) => countB(s, 'quarry') >= 1,  reward: { gold: 200, wood: 100 } },
  { id: 'trainb',    text: 'Build Training Grounds',            check: (s) => countB(s, 'training') >= 1, reward: { food: 300 } },
  { id: 'train',     text: 'Train a dragon',                    check: (s) => s.stats.trained >= 1,      reward: { gold: 300 } },
  { id: 'adult',     text: 'Raise a dragon to adulthood',       check: (s) => s.dragons.some((d) => d.stage === 'adult'), reward: { crystal: 10 } },
  { id: 'roost2',    text: 'Build a second Dragon Roost',       check: (s) => countB(s, 'roost') >= 2,   reward: { gold: 400 } },
  { id: 'arenab',    text: 'Build the Battle Arena',            check: (s) => countB(s, 'arena') >= 1,   reward: { crystal: 10 } },
  { id: 'win',       text: 'Win an arena battle',               check: (s) => s.stats.wins >= 1,         reward: { gold: 500 } },
  { id: 'cave',      text: 'Build a Breeding Cave',             check: (s) => countB(s, 'breeding') >= 1, reward: { food: 500 } },
  { id: 'breed',     text: 'Breed two dragons',                 check: (s) => s.stats.bred >= 1,         reward: { crystal: 15 } },
  { id: 'expand',    text: 'Expand your island',                check: (s) => s.stats.expanded >= 1,     reward: { gold: 800 } },
  { id: 'altar',     text: 'Build the Ritual Altar',            check: (s) => countB(s, 'altar') >= 1,   reward: { crystal: 20 } },
  { id: 'design',    text: 'Summon a dragon of your own design', check: (s) => s.stats.designed >= 1,    reward: { gold: 1500 } },
  { id: 'five',      text: 'Own 5 dragons',                     check: (s) => s.dragons.length >= 5,     reward: { crystal: 25 } },
  { id: 'epic',      text: 'Own an Epic or Legendary dragon',   check: (s) => s.dragons.some((d) => ['epic', 'legendary'].includes(Genetics.rarity(d.genes))), reward: { crystal: 30 } },
  { id: 'lvl10',     text: 'Reach Keeper level 10',             check: (s) => s.keeper.level >= 10,      reward: { gold: 5000, crystal: 50 } },
  { id: 'legend',    text: 'Breed or find a Legendary dragon',  check: (s) => s.dragons.some((d) => Genetics.rarity(d.genes) === 'legendary'), reward: { crystal: 100 } },
];
function countB(s, type) { return s.island.buildings.filter((b) => b.type === type).length; }
