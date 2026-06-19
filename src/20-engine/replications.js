// Monte-Carlo wrapper: run N independent replications, aggregate mean/P50/P90.
//
// Little's Law check (smoke test):
//   WIP = Throughput_per_min × LT_mean_min   (should hold within sampling error)
//
// Formulas shown in print output per §12 working rules.

// ── statistics utilities ───────────────────────────────────────────────────

FS.mean = function(arr) {
  if (!arr.length) return 0;
  return arr.reduce(function(s, x) { return s + x; }, 0) / arr.length;
};

FS.percentile = function(arr, p) {
  if (!arr.length) return 0;
  var s = arr.slice().sort(function(a, b) { return a - b; });
  var idx = (p / 100) * (s.length - 1);
  var lo = Math.floor(idx), hi = Math.ceil(idx);
  if (lo === hi) return s[lo];
  return s[lo] + (s[hi] - s[lo]) * (idx - lo);
};

// ── per-replication KPIs ───────────────────────────────────────────────────

FS.computeRepKPIs = function(result) {
  var completed  = result.completedEntities;
  var all        = result.allEntities;
  var tSim       = result.tSim;

  // Throughput = completed pieces / simulated time
  var throughput = completed.length / tSim;   // pcs/min

  // Lead time — only completed entities (those still in-system have unknown exit)
  var leadTimes  = completed.map(function(e) { return e.exitTime - e.enterTime; });

  // Time-average WIP = Σ sojourn_time / tSim.
  // Includes in-progress entities; their sojourn is bounded to tSim.
  var totalSojourn = 0;
  all.forEach(function(e) {
    var exit = (e.exitTime >= 0) ? e.exitTime : tSim;
    totalSojourn += exit - e.enterTime;
  });
  var wip = totalSojourn / tSim;

  return {
    throughput:    throughput,
    throughputHr:  throughput * 60,
    completions:   completed.length,
    leadTimes:     leadTimes,
    ltMean:        FS.mean(leadTimes),
    ltP50:         FS.percentile(leadTimes, 50),
    ltP90:         FS.percentile(leadTimes, 90),
    wip:           wip,
    incomplete:    all.length - completed.length
  };
};

// ── aggregate across replications ─────────────────────────────────────────

FS.aggregateReps = function(repKPIs) {
  var tps  = repKPIs.map(function(r) { return r.throughput; });
  var lts  = repKPIs.map(function(r) { return r.ltMean; });
  var wips = repKPIs.map(function(r) { return r.wip; });

  return {
    reps: repKPIs.length,
    throughput: { mean: FS.mean(tps),  p50: FS.percentile(tps,50),  p90: FS.percentile(tps,90) },
    leadTime:   { mean: FS.mean(lts),  p50: FS.percentile(lts,50),  p90: FS.percentile(lts,90) },
    wip:        { mean: FS.mean(wips), p50: FS.percentile(wips,50), p90: FS.percentile(wips,90) },
    repKPIs:    repKPIs
  };
};

// ── main Monte-Carlo entry point ───────────────────────────────────────────

FS.runReplications = function(skus, config) {
  var N        = config.reps || 20;
  var baseSeed = config.seed || 42;
  var repKPIs  = [];

  for (var i = 0; i < N; i++) {
    var cfg    = {};
    // copy config keys
    for (var k in config) if (config.hasOwnProperty(k)) cfg[k] = config[k];
    cfg.seed   = baseSeed + i;
    var result = FS.runEngine(skus, cfg);
    repKPIs.push(FS.computeRepKPIs(result));
  }

  return FS.aggregateReps(repKPIs);
};
