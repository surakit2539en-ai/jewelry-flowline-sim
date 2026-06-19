'use strict';
// Headless Node runner for Phase 1 gate check.
// Sets global.window = global so that window.FS assignments work identically
// to the browser environment. No npm dependencies required.

global.window = global;
var fsNode = require('fs');
var path   = require('path');
var root   = __dirname;

var srcFiles = [
  'src/00-core/namespace.js',
  'src/00-core/random.js',
  'src/00-core/pqueue.js',
  'src/00-core/clock.js',
  'src/10-model/processes.js',
  'src/10-model/skus.js',
  'src/10-model/layout.js',
  'src/20-engine/entity.js',
  'src/20-engine/resource.js',
  'src/20-engine/engine.js',
  'src/20-engine/replications.js',
];

srcFiles.forEach(function(f) {
  eval(fsNode.readFileSync(path.join(root, f), 'utf8'));  // eslint-disable-line no-eval
});

// ── CLI args ────────────────────────────────────────────────────────────────
var args = process.argv.slice(2);
var seed = 42, reps = 20;
for (var i = 0; i < args.length; i++) {
  if (args[i] === '--seed' && args[i+1]) seed = parseInt(args[i+1], 10);
  if (args[i] === '--reps' && args[i+1]) reps = parseInt(args[i+1], 10);
}

// ── load sample data ────────────────────────────────────────────────────────
var skus = FS.loadSampleSKUs();

console.log('SKUs loaded: ' + skus.length);
console.log('─'.repeat(72));
var totalQty = 0;
skus.forEach(function(s) {
  totalQty += s.weeklyQty;
  var route = s.cts
    .map(function(c, idx) { return c > 0 ? FS.STATIONS[idx].name : null; })
    .filter(Boolean)
    .join(' → ');
  var ctSum = s.cts.reduce(function(t, c) { return t + c; }, 0).toFixed(1);
  console.log('  ' + s.id + ' (' + s.type + ')\t qty=' + s.weeklyQty +
              '\t CT_sum=' + ctSum + ' min\t ' + route);
});
console.log('  Total weekly qty: ' + totalQty + ' pieces');
console.log('');

// ── run replications ─────────────────────────────────────────────────────────
var cfg = { seed: seed, reps: reps, tSim: FS.SIM_PERIOD, dist: 'triangular' };
console.log('Running ' + reps + ' replications  |  seed base=' + seed +
            '  |  tSim=' + cfg.tSim + ' min (5 × ' + FS.SHIFT_MIN + ')');
console.log('');

var t0  = Date.now();
var agg = FS.runReplications(skus, cfg);
var ms  = Date.now() - t0;

// ── helper formatters ────────────────────────────────────────────────────────
function f(n, d) { return (+n).toFixed(d !== undefined ? d : 2); }

// ── results ──────────────────────────────────────────────────────────────────
console.log('='.repeat(72));
console.log('Phase 1 Gate: Little\'s Law');
console.log('='.repeat(72));
console.log('Replications : ' + agg.reps + '  |  Seed base: ' + seed +
            '  |  Period: ' + cfg.tSim + ' min  |  Wall: ' + ms + ' ms');
console.log('');
console.log('Throughput   :  mean=' + f(agg.throughput.mean) + ' pcs/min' +
            '  (' + f(agg.throughput.mean * 60, 1) + ' pcs/hr)' +
            '  |  P50=' + f(agg.throughput.p50) + '  P90=' + f(agg.throughput.p90));
console.log('             :  ~' + Math.round(agg.throughput.mean * cfg.tSim) +
            ' pcs/week completed (of ' + totalQty + ' released)');
console.log('');
console.log('Lead time    :  mean=' + f(agg.leadTime.mean,1) + ' min' +
            '  |  P50=' + f(agg.leadTime.p50,1) + '  P90=' + f(agg.leadTime.p90,1));
console.log('');
console.log('WIP (mean)   :  ' + f(agg.wip.mean) + ' entities' +
            '  |  P50=' + f(agg.wip.p50) + '  P90=' + f(agg.wip.p90));
console.log('');

// ── Little's Law verification ─────────────────────────────────────────────────
var tp   = agg.throughput.mean;   // pcs/min
var lt   = agg.leadTime.mean;     // min
var wip  = agg.wip.mean;          // entities
var rhs  = tp * lt;
var ratio = wip / rhs;
var pass  = ratio >= 0.85 && ratio <= 1.15;

console.log('Little\'s Law:');
console.log('  Formula      :  WIP = Throughput_per_min × LT_mean_min');
console.log('  Substitution :  ' + f(wip) + '  =?=  ' + f(tp) + ' × ' + f(lt,1) + '  =  ' + f(rhs));
console.log('  Ratio        :  ' + f(ratio * 100, 1) + '%  (target: 85–115%)');
console.log('  Result       :  ' + (pass ? 'PASS ✓' : 'FAIL ✗'));
console.log('');

// ── per-station utilisation (rep 1 only — illustrative) ──────────────────────
var r1 = FS.runEngine(skus, Object.assign({}, cfg, { seed: seed }));
console.log('Station utilisation (rep 1, seed=' + seed + ')');
console.log('─'.repeat(72));
r1.stations.forEach(function(st) {
  var totalBusy = st.servers.reduce(function(t, sv) { return t + sv.busyTime; }, 0);
  var totalCap  = st.servers.length * cfg.tSim;
  var util      = totalBusy / totalCap * 100;
  var coPct     = totalBusy > 0
    ? st.servers.reduce(function(t,sv){return t+sv.changeoverTime;},0) / totalBusy * 100
    : 0;
  var flag      = util > 85 ? ' ← bottleneck candidate' : '';
  console.log('  ' + st.name.padEnd(12) +
              '  c=' + st.servers.length +
              '  util=' + f(util,1) + '%' +
              '  co_loss=' + f(coPct,1) + '% of busy' +
              '  completions=' + st.completions +
              flag);
});
console.log('');
console.log('  Incomplete at tSim: ' + (r1.allEntities.length - r1.completedEntities.length) +
            ' / ' + r1.allEntities.length + ' entities');

// ── reproducibility check ─────────────────────────────────────────────────────
var r1a = FS.runEngine(skus, Object.assign({}, cfg, { seed: 999 }));
var r1b = FS.runEngine(skus, Object.assign({}, cfg, { seed: 999 }));
var repro = r1a.completedEntities.length === r1b.completedEntities.length &&
            Math.abs((FS.computeRepKPIs(r1a).ltMean) - (FS.computeRepKPIs(r1b).ltMean)) < 1e-9;
console.log('Reproducibility check (seed=999, run twice): ' + (repro ? 'PASS ✓' : 'FAIL ✗'));
