'use strict';
// Phase 2 gate: analytical capacity ≈ DES throughput; all KPIs with formula→substitution→result→meaning.
global.window = global;
var fsNode = require('fs'), path = require('path');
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
  'src/30-analytics/capacity.js',
  'src/30-analytics/oee.js',
  'src/30-analytics/rty.js',
  'src/30-analytics/cost.js',
  'src/30-analytics/compare.js',
];
srcFiles.forEach(function(f){ eval(fsNode.readFileSync(path.join(root,f),'utf8')); });

var skus      = FS.loadSampleSKUs();
var totalQty  = skus.reduce(function(t,s){ return t+s.weeklyQty; }, 0);
var tPer      = FS.SIM_PERIOD;
var lotSize   = 50;

function hr()  { console.log('─'.repeat(72)); }
function hr2() { console.log('='.repeat(72)); }
function f(n,d){ return isFinite(n) ? (+n).toFixed(d!==undefined?d:2) : '∞'; }
function kpi(label, formula, sub, result, meaning) {
  console.log('  ' + label);
  console.log('    Formula      : ' + formula);
  console.log('    Substitution : ' + sub);
  console.log('    Result       : ' + result);
  console.log('    Meaning      : ' + meaning);
  console.log('');
}

hr2(); console.log('Phase 2 Analytics — formula → substitution → result → meaning');
hr2(); console.log('');

// ══════════════════════════════════════════════════════════════════════════════
// 1. CAPACITY ANALYSIS
// ══════════════════════════════════════════════════════════════════════════════
var cap = FS.computeCapacity(skus, FS.STATIONS, { tPeriod: tPer, lotSize: lotSize });

console.log('1. CAPACITY (analytical, lot_size=' + lotSize + ', no changeover figures also shown)');
hr();

kpi('Takt time',
  'Takt = Net available time / Demand  [min/piece]',
  'Takt = ' + tPer + ' min / ' + cap.demand + ' pieces',
  f(cap.takt, 2) + ' min/piece',
  'Line must complete one piece every ' + f(cap.takt,2) + ' min to meet weekly demand. ' +
  (cap.taktMet ? 'Bottleneck eff CT (' + f(cap.bn.effCT,2) + ' min) < takt → demand CAN be met.' :
                 'Bottleneck eff CT (' + f(cap.bn.effCT,2) + ' min) > takt → demand NOT met with current capacity.')
);

kpi('Line balance %',
  'Balance% = Σ(effCT_j) / (n_active × max_effCT) × 100',
  'Balance% = ' + f(cap.active.reduce(function(t,s){return t+s.effCT;},0),2) +
  ' / (' + cap.active.length + ' × ' + f(Math.max.apply(null,cap.active.map(function(s){return s.effCT;})),2) + ') × 100',
  f(cap.balance, 1) + '%',
  'Idle capacity stranded behind ' + (cap.bn ? cap.bn.name : '?') + '. ' +
  f(cap.balanceLoss, 1) + '% loss = uneven distribution of work across stations.'
);

kpi('Throughput ceiling (lot_size=' + lotSize + ', with changeover)',
  'lineCap = min_j(servers_j × avail_j × tPeriod / ctMean_j) × (totalQty / visitQty_j)',
  'Bottleneck ' + (cap.bn ? cap.bn.name : '?') + ': ' + (cap.bn ? cap.bn.servers : '?') +
  ' × ' + f(cap.bn ? cap.bn.avail_co : 0, 3) + ' × ' + tPer + ' / ' + f(cap.bn ? cap.bn.ctMean : 0, 2),
  f(cap.lineCapPeriod, 0) + ' pcs/week  (' + f(cap.lineCapHr, 1) + ' pcs/hr)',
  'Maximum weekly output before bottleneck saturates. Current demand (' + totalQty +
  ') is ' + f(totalQty/cap.lineCapPeriod*100, 1) + '% of ceiling → ' +
  f(cap.headroom, 1) + '% headroom.'
);

kpi('Throughput ceiling (no changeover)',
  'lineCap_no_co = min_j(servers_j × tPeriod / ctMean_j) × (totalQty / visitQty_j)',
  'Bottleneck ' + (cap.bn ? cap.bn.name : '?') + ': ceiling at 100% CT util',
  f(cap.lineCapNoCO, 0) + ' pcs/week  (' + f(cap.lineCapNoCO/(tPer/60),1) + ' pcs/hr)',
  'Upper bound without changeover loss. Comparing to DES (no changeover) below.'
);

console.log('  Per-station detail:');
console.log('  ' + 'Station'.padEnd(12) + ' c  ctMean(min) effCT  visitQty  utilCT%  utilCO%  avail%  BN');
hr();
cap.stStats.forEach(function(s) {
  if (!s.visitQty) return;
  console.log('  ' + s.name.padEnd(12) +
    ' ' + String(s.servers).padStart(1) +
    '  ' + f(s.ctMean,2).padStart(10) +
    '  ' + f(s.effCT,2).padStart(5) +
    '  ' + String(s.visitQty).padStart(8) +
    '  ' + f(s.utilPureCT*100,1).padStart(7) +
    '  ' + f(s.utilWithCO*100,1).padStart(7) +
    '  ' + f(s.avail_co*100,1).padStart(6) +
    (s.isBottleneck ? '  ← BOTTLENECK' : '')
  );
});
console.log('');

// ══════════════════════════════════════════════════════════════════════════════
// 2. OEE
// ══════════════════════════════════════════════════════════════════════════════
var oeeList = FS.computeOEE(cap, FS.STATIONS);
console.log('2. OEE (analytical, lot_size=' + lotSize + ')');
hr();
console.log('  Formula  : OEE = Availability × Performance × Quality');
console.log('  Note     : v1 — Availability from changeover loss only; Performance=1 (no speed model)');
console.log('             Quality per station = 1 − defect_rate (Inspection = 2%)');
console.log('');
console.log('  ' + 'Station'.padEnd(12) + '  Avail%  Perf%  Qual%   OEE%  CO_loss%');
hr();
oeeList.forEach(function(o) {
  console.log('  ' + o.name.padEnd(12) +
    '  ' + f(o.A*100,1).padStart(6) +
    '  ' + f(o.P*100,1).padStart(5) +
    '  ' + f(o.Q*100,1).padStart(5) +
    '  ' + f(o.oee*100,1).padStart(6) +
    '  ' + f(o.coLossPct,1).padStart(7));
});
console.log('');

// ══════════════════════════════════════════════════════════════════════════════
// 3. RTY
// ══════════════════════════════════════════════════════════════════════════════
var rty = FS.computeRTY(FS.STATIONS, skus);
console.log('3. RTY — Rolled Throughput Yield');
hr();
kpi('RTY (all 7 stations)',
  'RTY = Π (1 − defect_rate_i)  over all stations',
  'RTY = ' + FS.STATIONS.map(function(s){
    return '(1−' + f(s.defectRate,2) + ')';
  }).join(' × '),
  f(rty.overall * 100, 2) + '%',
  'Probability a piece passes every step first time. ' +
  f(rty.defectPct, 2) + '% hidden factory — ' +
  'pieces that fail Inspection must be reworked or scrapped.'
);
console.log('  RTY by type:');
FS.PRODUCT_TYPES.forEach(function(t) {
  if (rty.byType[t] !== undefined)
    console.log('    ' + t.padEnd(10) + ': ' + f(rty.byType[t]*100,2) + '%');
});
console.log('');

// ══════════════════════════════════════════════════════════════════════════════
// 4. COST PER PIECE
// ══════════════════════════════════════════════════════════════════════════════
var cost = FS.computeCostPerPiece(skus, FS.STATIONS, { capResult: cap });
console.log('4. Cost per piece  (' + cost.note + ')');
hr();
kpi('Direct labor cost/pc',
  'Cost/pc = (touch_time_min / 60) × ' + cost.laborRateTHB + ' THB/hr',
  'Cost/pc = (' + f(cost.blendedTouchTimeMin,2) + ' min / 60) × ' + cost.laborRateTHB,
  f(cost.blendedCostTHB, 2) + ' THB/piece  (blended)',
  'Labor cost for one piece at the current type mix. Does NOT include overhead, material, or changeover idle time.'
);
console.log('  By product type:');
FS.PRODUCT_TYPES.forEach(function(t) {
  var d = cost.byType[t];
  if (d) console.log('    ' + t.padEnd(10) +
    ': touch=' + f(d.touchTimeMin,2) + ' min  cost=' + f(d.directLaborCost,2) + ' THB  ops=' + d.operators);
});
kpi('Shift labor cost',
  'Shift cost = operators × ' + cost.laborRateTHB + ' THB/hr × shift_hr',
  cost.totalOperators + ' ops × ' + cost.laborRateTHB + ' × ' + f(cost.shiftHr,2),
  f(cost.shiftCostTHB, 0) + ' THB/shift',
  'Total direct labor cost per shift. Divide by good output to get absorbed cost/pc.'
);

// ══════════════════════════════════════════════════════════════════════════════
// 5. MIXED vs DEDICATED COMPARE
// ══════════════════════════════════════════════════════════════════════════════
var ded  = FS.computeDedicatedLines(skus, FS.STATIONS, { tPeriod: tPer, lotSize: lotSize });
var cmp  = FS.compareScenarios(cap, cost, ded);
console.log('5. Mixed vs Dedicated');
hr();
console.log('  Dedicated lines (one per product type):');
console.log('  ' + 'Type'.padEnd(10) + '  qty  copies  util%  BN'.padEnd(14) +
            '  LT(min)  ops  cost/pc(THB)  CO_loss');
hr();
ded.lines.forEach(function(l) {
  console.log('  ' + l.type.padEnd(10) +
    '  ' + String(l.weeklyQty).padStart(3) +
    '  ' + String(l.copies).padStart(6) +
    '  ' + f(l.utilPerCopy*100,1).padStart(5) + '%' +
    '  ' + l.bnStation.padEnd(14) +
    '  ' + f(l.leadTimeMin,0).padStart(7) +
    '  ' + String(l.totalOps).padStart(3) +
    '  ' + f(l.costPerPc,2).padStart(12) +
    '  0%');
});
console.log('');
console.log('  Summary comparison:');
console.log('  ' + 'Metric'.padEnd(26) + '  Mixed       Dedicated');
hr();
var rows = [
  ['Lines / copies',        '1',                         String(cmp.dedicated.lines)],
  ['Operators',             String(cmp.mixed.operators), String(cmp.dedicated.operators)],
  ['Bottleneck station',    cmp.mixed.bnStation,         'per-type BN'],
  ['Bottleneck util %',     f(cmp.mixed.bnUtil,1)+'%',   f(cmp.dedicated.bnUtil,1)+'%'],
  ['Changeover loss %',     f(cmp.mixed.coLossPct,1)+'%','0%  (dedicated = 1 type)'],
  ['Est lead time (min)',   f(cmp.mixed.leadTimeMin,0),  f(cmp.dedicated.leadTimeMin,0)],
  ['Cost/pc THB (direct)',  f(cmp.mixed.costPerPc,2),    f(cmp.dedicated.costPerPc,2)],
];
rows.forEach(function(r){ console.log('  ' + r[0].padEnd(26) + '  ' + r[1].padEnd(11) + ' ' + r[2]); });
console.log('');
console.log('  Trade-off: mixed maximises utilisation and needs 1 line; dedicated eliminates');
console.log('  changeover but requires ' + cmp.dedicated.lines + ' line copies and ' +
  (cmp.dedicated.operators - cmp.mixed.operators >= 0 ? '+' : '') +
  (cmp.dedicated.operators - cmp.mixed.operators) + ' extra operators.');

// ══════════════════════════════════════════════════════════════════════════════
// 6. GATE CHECK — analytical ceiling ≈ DES throughput (no changeover)
// ══════════════════════════════════════════════════════════════════════════════
console.log('');
hr2(); console.log('Phase 2 Gate: analytical capacity ≈ DES throughput (no changeover)'); hr2();
console.log('');

var desCfg = { seed: 42, reps: 20, tSim: tPer, dist: 'triangular', noChangeover: true };
var desAgg = FS.runReplications(skus, desCfg);

var desTP  = desAgg.throughput.mean;                    // pcs/min
var anaTP  = cap.lineCapNoCO / tPer;                    // pcs/min (no-changeover ceiling)
// For current demand (below ceiling), DES should produce ≈ demand/tPer × completion_rate
var demandTP = totalQty / tPer;
// Bottleneck util from DES vs analytical
var desR1    = FS.runEngine(skus, Object.assign({}, desCfg, { seed: 42 }));
var bnSt     = desR1.stations[cap.bn ? cap.bn.id : 2];
var bnBusy   = bnSt.servers.reduce(function(t,sv){return t+sv.busyTime;},0);
var bnCapSec = bnSt.servers.length * tPer;
var desUtil  = bnCapSec > 0 ? bnBusy / bnCapSec * 100 : 0;
var anaUtil  = cap.bn ? cap.bn.utilPureCT * 100 : 0;
var utilRatio= anaUtil > 0 ? desUtil / anaUtil : 0;
var utilPass = utilRatio >= 0.85 && utilRatio <= 1.15;

console.log('Analytical (no changeover):');
console.log('  Bottleneck       : ' + (cap.bn ? cap.bn.name : '?') + '  util=' + f(anaUtil,1) + '%  (pure CT load)');
console.log('  Throughput ceil  : ' + f(cap.lineCapNoCO,0) + ' pcs/week  (' + f(anaTP*60,2) + ' pcs/hr)');
console.log('  At current demand: ' + f(demandTP*60,2) + ' pcs/hr demanded (system stable: ρ<1)');
console.log('');
console.log('DES (no changeover, 20 reps, seed=42):');
console.log('  Throughput       : mean=' + f(desTP*60,2) + ' pcs/hr  P50=' + f(desAgg.throughput.p50*60,2) + '  P90=' + f(desAgg.throughput.p90*60,2));
console.log('  Lead time        : mean=' + f(desAgg.leadTime.mean,1) + ' min  P50=' + f(desAgg.leadTime.p50,1) + '  P90=' + f(desAgg.leadTime.p90,1));
console.log('  WIP (mean)       : ' + f(desAgg.wip.mean,2) + ' entities');
console.log('  Bottleneck util  : ' + f(desUtil,1) + '% (rep 1, station=' + bnSt.name + ')');
console.log('');
console.log('Gate check — bottleneck utilisation:');
console.log('  Formula      : DES_util / analytical_util should ≈ 1.0');
console.log('  Substitution : ' + f(desUtil,1) + '% / ' + f(anaUtil,1) + '% = ' + f(utilRatio,3));
console.log('  Ratio        : ' + f(utilRatio*100,1) + '%  (target 85–115%)');
console.log('  Result       : ' + (utilPass ? 'PASS ✓' : 'FAIL ✗'));
console.log('');

// Little's Law still holds without changeover
var r = desAgg;
var wip = r.wip.mean, tp = r.throughput.mean, lt = r.leadTime.mean;
var ll  = wip / (tp * lt);
var llPass = ll >= 0.85 && ll <= 1.15;
console.log('Little\'s Law (no changeover):');
console.log('  ' + f(wip,2) + ' =?= ' + f(tp,3) + ' × ' + f(lt,1) + ' = ' + f(tp*lt,2) +
  '  ratio=' + f(ll*100,1) + '%  ' + (llPass ? 'PASS ✓' : 'FAIL ✗'));
