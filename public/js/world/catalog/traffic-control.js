// Who goes first where streets meet: traffic lights, traffic police, signs, or nothing. Data and pure functions only; which junction
// gets what is worked out in ../parts/traffic-control.js.
//
// The rules follow practice (sources in the README): lights are for busy crossings, not for every one; the MUTCD asks for a minimum of
// traffic on both roads. In rich countries nearly all lights work, in poorer ones many are dark and officers direct by hand, often
// even beside working lights. Germany puts lights on the near side of a crossing, North America on the far side, over the lanes.

// label, what the driver does, icon colour (only what is worth an icon), how the approaches are painted: line (stop line), give (dashed), or none
export const CONTROLS = {
  signals: { label: 'Traffic lights', rule: 'Wait for green.', icon: '#3b7d4f', paint: 'line' },
  assisted: { label: 'Traffic lights with police', rule: 'The officer overrules the lights.', icon: '#33548f', paint: 'line' },
  dead: { label: 'Traffic lights out of order', rule: 'Nobody has priority: go slowly and give way.', icon: '#77736b', paint: 'line' },
  flashing: { label: 'Traffic lights flashing amber', rule: 'Out of order: the signs apply, drive with care.', icon: '#c98a1b', paint: 'line' },
  deadpolice: { label: 'Police at dark traffic lights', rule: 'The lights are out. Follow the officer.', icon: '#33548f', paint: 'line' },
  police: { label: 'Traffic police', rule: 'No lights here. Follow the officer.', icon: '#33548f', paint: 'line' },
  allstop: { label: 'All-way stop', rule: 'Everybody stops; first come, first served.', icon: '', paint: 'line' },
  stop: { label: 'Stop signs on the smaller road', rule: 'Traffic on the bigger road has priority.', icon: '', paint: 'line' },
  give: { label: 'Give-way signs on the smaller road', rule: 'Traffic on the bigger road has priority.', icon: '', paint: 'give' },
  none: { label: 'No signs or lights', rule: 'Slow down and look; traffic from the right goes first.', icon: '', paint: '' },
};
export const HAS_LIGHTS = new Set(['signals', 'assisted', 'dead', 'flashing', 'deadpolice']), HAS_POLICE = new Set(['assisted', 'deadpolice', 'police']);
export const RED = 0, AMBER = 1, GREEN = 2, DARK = 3;      // the shapes of every signal prop

// how the lights of a country look: near / far = the post before / behind the crossing, over = lights on an arm for roads with two lanes or more, sign = what the
// smaller road of an unlit crossing gets, all = share of equal crossings where everybody stops
export const SIGNAL_STYLE = {
  american: { near: 'trafficlight', far: 'signalmast', over: 'far', sign: 'stop', all: 0.6, label: 'on arms over the far side' },
  german: { near: 'trafficlight', far: '', over: 'near', sign: 'give', all: 0, label: 'on the near side' },
  british: { near: 'trafficlight', far: 'trafficlight', over: '', sign: 'give', all: 0, label: 'on posts at both sides' },
  japanese: { near: '', far: 'signalflat', over: 'far', sign: 'stop', all: 0.05, label: 'lying, on arms over the far side' },
  chinese: { near: '', far: 'signalflat', over: 'far', sign: 'give', all: 0, label: 'lying, on arms over the far side' },
  southasian: { near: 'signalstriped', far: 'signalstriped', over: '', sign: 'none', all: 0, label: 'on striped posts' },
};

// how much traffic a road carries, 0–4, from its cross-section
export function roadFlow(sec) {
  const n = sec.A.filter(b => b.t === 'lane' || b.t === 'bus').length;
  return n >= 3 ? 4 : n === 2 ? (sec.centre === 'median' ? 3 : 2.5) : sec.key === 'highstreet' ? 2 : sec.key === 'main2' ? 1.6 : 1;
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// how badly a crossing of roads with flows a and b wants lights, 0–1. tier 0 (a small town) to 3 (a city of a million)
export function signalNeed(a, b, arms, tier, old) {
  const f = (Math.min(a, b) * 0.6 + Math.max(a, b) * 0.4) * (arms < 4 ? 0.85 : 1) * [0.35, 0.65, 0.9, 1.1][tier] * (old ? 0.75 : 1);
  return clamp((f - 0.9) / 1.6, 0, 0.97);
}
// what a crossing gets. P = { a, b (flows), arms, tier, old, money 0–1, style }, u = four numbers 0–1
export function chooseControl(P, u) {
  const need = signalNeed(P.a, P.b, P.arms, P.tier, P.old), poor = 1 - P.money;
  if (u[0] < need) {
    const busy = need > 0.5;
    if (u[1] < clamp(0.3 + P.money * 1.2, 0, 1)) {      // lights were built
      if (u[2] < clamp(0.3 + P.money * 1.15, 0, 0.985)) return busy && u[3] < poor * poor * poor ? 'assisted' : 'signals';
      return u[3] < (busy ? 0.25 + 0.5 * poor : 0.15) ? 'deadpolice' : P.money > 0.5 ? 'flashing' : 'dead';
    }
    if (u[2] < (busy ? 0.8 : 0.35)) return 'police';
  }
  if (u[1] < poor * 0.6) return 'none';
  return P.a === P.b && u[2] < P.style.all ? 'allstop' : P.style.sign !== 'none' ? P.style.sign : P.money > 0.4 ? 'give' : 'none';
}

// the signal props, each in the four shapes red, amber, green, dark
const LENS = [['#ff3b2e', '#4a1f1c'], ['#ffb52e', '#4d4118'], ['#35e07a', '#1d3a26']], on = (k, i) => LENS[i][k === i ? 0 : 1];
const upright = (x, y, k, z = 0.12) => `b ${x} ${z} .34 .22 ${y} ${y + 0.95} black;` + [0, 1, 2].map(i => `w ${x} ${(y + 0.78 - i * 0.29).toFixed(2)} ${z + 0.12} .11 .08 ${on(k, i)}`).join(';');
const flat = (x, y, k) => `b ${x} .12 1.15 .22 ${y} ${y + 0.4} black;` + [0, 1, 2].map(i => `w ${(x + 0.36 - i * 0.36).toFixed(2)} ${y + 0.2} .24 .14 .08 ${on(k, i)}`).join(';');
const NAMES = ['red', 'amber', 'green', 'out of order'], shapes = (key, label, f) => NAMES.map((n, k) => (k ? `+|${n}|` : `${key}|${label}|o||`) + f(k)).join('\n');
const mast = (len, heads, head) => k => `c 0 0 .13 0 6.3 steel .09;l 0 6 0 ${-len} 6.2 0 .12 steel;c 0 0 .25 0 .2 conc;b 0 .14 .16 .1 1 1.25 yellow;` + heads.map(x => head(-x, 5.35, k)).join(';');
const STRIPES = [0, 1, 2, 3].map(i => `c 0 0 .075 ${(0.2 + i * 0.5).toFixed(1)} ${(0.45 + i * 0.5).toFixed(2)} yellow`).join(';');
export const SIGNAL_SHAPES = shapes('trafficlight', 'Traffic light', k => `c 0 0 .07 0 3.3 iron;${upright(0, 2.3, k)};b 0 .1 .14 .08 1 1.22 yellow`);
export const CONTROL_PROPS = [
  '# Traffic control',
  shapes('signalmast', 'Traffic lights on an arm', mast(5, [2.6, 4.7], upright)),
  shapes('signalmastlong', 'Traffic lights on a long arm', mast(6.8, [2.6, 4.6, 6.6], upright)),
  shapes('signalflat', 'Lying traffic light on an arm', mast(4.6, [3.9], flat)),
  shapes('signalflatlong', 'Lying traffic lights on a long arm', mast(6.3, [3.1, 5.7], flat)),
  shapes('signalstriped', 'Traffic light on a striped post', k => `c 0 0 .07 0 3.3 black;${STRIPES};${upright(0, 2.3, k)};b 0 .16 .5 .03 2.2 3.35 black`),
  // for people on foot: red, (amber = red), green, dark
  shapes('signalwalk', 'Pedestrian light', k => `c 0 0 .05 0 2.7 iron;b 0 .1 .28 .18 2.1 2.7 black;w 0 2.55 .2 .1 .06 ${LENS[0][k < 2 ? 0 : 1]};w 0 2.26 .2 .1 .06 ${LENS[2][k === 2 ? 0 : 1]};b 0 .09 .13 .09 1 1.2 yellow`),
  'giveway|Give-way sign|o||c 0 0 .035 0 2.4 steel;l -.36 2.5 .05 .36 2.5 .05 .09 red;l -.36 2.5 .05 0 1.9 .05 .09 red;l .36 2.5 .05 0 1.9 .05 .09 red;b 0 .04 .4 .02 2.25 2.46 white;b 0 .04 .2 .02 2.08 2.25 white',
  'allstop|All-way stop sign|o||c 0 0 .035 0 2.6 steel;w 0 2.4 .05 .38 .03 red;b 0 .07 .5 .01 2.34 2.46 white;b 0 .05 .5 .03 1.78 1.96 red;b 0 .07 .4 .01 1.84 1.9 white',
  'prioritysign|Priority road sign|o||c 0 0 .035 0 2.5 steel;l 0 1.85 .04 0 2.45 .04 .03 white .42;b 0 .06 .26 .02 2.02 2.28 yellow',
  'trafficcop|Traffic officer|o|skin|b -.1 0 .16 .2 0 .85 #26304a;b .1 0 .16 .2 0 .85 #26304a;b 0 0 .42 .25 .85 1.45 white;b 0 0 .43 .26 1.05 1.2 #d8e04a;s 0 1.63 0 .13 A .16;c 0 0 .16 1.72 1.84 white;l -.26 1.38 0 -.95 1.42 0 .1 white;l .26 1.38 0 .95 1.42 0 .1 white',
  '+|waving on|b -.1 0 .16 .2 0 .85 #26304a;b .1 0 .16 .2 0 .85 #26304a;b 0 0 .42 .25 .85 1.45 white;b 0 0 .43 .26 1.05 1.2 #d8e04a;s 0 1.63 0 .13 A .16;c 0 0 .16 1.72 1.84 white;l -.26 1.38 0 -.95 1.42 0 .1 white;l .26 1.38 0 .35 1.95 .2 .1 white',
  'policestand|Traffic officer on a stand|o|skin|c 0 0 .8 0 .45 white;c 0 0 .81 .15 .3 red;b -.1 0 .16 .2 .45 1.3 #26304a;b .1 0 .16 .2 .45 1.3 #26304a;b 0 0 .42 .25 1.3 1.9 white;s 0 2.08 0 .13 A .16;c 0 0 .16 2.17 2.29 white;l -.26 1.83 0 -.95 1.87 0 .1 white;l .26 1.83 0 .95 1.87 0 .1 white',
  '+|under a parasol|c 0 0 .8 0 .45 white;c 0 0 .81 .15 .3 blue;c 0 -.45 .03 .45 3 steel;c 0 -.3 1.2 2.8 3.2 blue 0;b -.1 0 .16 .2 .45 1.3 #26304a;b .1 0 .16 .2 .45 1.3 #26304a;b 0 0 .42 .25 1.3 1.9 white;s 0 2.08 0 .13 A .16;c 0 0 .16 2.17 2.29 white;l -.26 1.83 0 -.95 1.87 0 .1 white;l .26 1.83 0 .35 2.4 .2 .1 white',
  'policebooth|Traffic police booth|o||b 0 0 1.5 1.5 0 1.1 white;b 0 0 1.52 1.52 .4 .65 blue;b 0 0 1.4 1.4 1.1 2.1 glass;b 0 0 1.9 1.9 2.1 2.25 blue;c .6 .6 .02 2.25 3 steel',
].join('\n');
