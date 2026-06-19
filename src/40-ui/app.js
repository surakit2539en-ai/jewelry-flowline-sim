// app.js — central state, orchestration, DOMContentLoaded wiring.
// Loads first in 40-ui/ (alphabetical), so escape helpers and FS.state
// are defined before controls.js and kpicards.js run.

// ── HTML-escape helpers ────────────────────────────────────────────────────
function escHTML(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
function escAttr(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;');
}

// ── Application state ──────────────────────────────────────────────────────
FS.state = {
  skus:       [],
  dataSource: 'sample',   // 'sample' | 'manual'
  config: {
    reps:           20,
    seed:           42,
    dist:           'triangular',
    lotSize:        50,
    noChangeover:   false,
    tSim:           FS.SIM_PERIOD,   // 2550 min
    transportSpeed: FS.TRANSPORT_SPEED,
    distMetric:     'euclidean'
  },
  // Analytics results (analytical, instant)
  capResult:  null,
  oeeList:    null,
  rtyResult:  null,
  costResult: null,
  dedResult:  null,
  // DES result (stochastic, after Run)
  desResult:  null,
  // Chart UI state
  chartMetric: 'util',
  showAll:     false
};

// ── App object ─────────────────────────────────────────────────────────────
FS.app = {};

// Run analytical capacity model (instant — updates KPIs + chart with estimates).
FS.app.runAnalytical = function() {
  var s = FS.state;
  if (!s.skus.length) return;

  var capCfg = { tPeriod: s.config.tSim, lotSize: s.config.lotSize };
  s.capResult  = FS.computeCapacity(s.skus, FS.STATIONS, capCfg);
  s.oeeList    = FS.computeOEE(s.capResult, FS.STATIONS);
  s.rtyResult  = FS.computeRTY(FS.STATIONS, s.skus);
  s.costResult = FS.computeCostPerPiece(s.skus, FS.STATIONS, { capResult: s.capResult });
  s.dedResult  = FS.computeDedicatedLines(s.skus, FS.STATIONS, capCfg);

  // Highlight bottleneck row in controls
  FS.STATIONS.forEach(function(st) {
    var row = document.getElementById('stn-row-' + st.id);
    if (!row) return;
    var isBn = s.capResult.bn && s.capResult.bn.id === st.id;
    if (isBn) row.classList.add('bn-row');
    else       row.classList.remove('bn-row');
  });

  FS.UI.renderKPIs(s.capResult, s.oeeList, s.rtyResult, s.costResult, s.desResult);
  FS.app.updateChart();
  var cmpResult = FS.compareScenarios(s.capResult, s.costResult, s.dedResult);
  FS.UI.renderCompare(cmpResult, s.dedResult, s.desResult);
};

// Run DES replications (stochastic, may take 200–500 ms).
FS.app.runFull = function() {
  var s      = FS.state;
  var runBtn = document.getElementById('btn-run');
  if (runBtn) runBtn.disabled = true;
  document.body.classList.add('running');
  FS.UI.setStatus('Running ' + s.config.reps + ' replications…');

  // Defer to next paint so the browser renders the "running" state first.
  setTimeout(function() {
    try {
      FS.app.runAnalytical();   // refresh analytical in case controls changed

      var desCfg = {};
      var k;
      for (k in s.config) { if (s.config.hasOwnProperty(k)) desCfg[k] = s.config[k]; }
      s.desResult = FS.runReplications(s.skus, desCfg);

      // Little's Law smoke-check (logged to console, not shown in UI)
      var tpMin  = s.desResult.throughput.mean;    // pcs/min
      var ltMin  = s.desResult.leadTime.mean;       // min
      var wipDes = s.desResult.wip.mean;
      var wipLL  = tpMin * ltMin;
      var ratio  = wipLL > 0 ? (wipDes / wipLL * 100).toFixed(1) : '—';
      console.log('[FlowSim] Little’s Law check: WIP ' + wipDes.toFixed(2)
        + ' / (TP×LT ' + wipLL.toFixed(2) + ') = ' + ratio + '%');

      var tpHr = (s.desResult.throughput.mean * 60).toFixed(1);
      var lt   = s.desResult.leadTime.mean.toFixed(0);
      FS.UI.setStatus('Done — ' + s.desResult.reps
        + ' reps · TP ' + tpHr + ' pcs/hr · LT ' + lt + ' min avg');
      FS.UI.renderKPIs(s.capResult, s.oeeList, s.rtyResult, s.costResult, s.desResult);
      FS.app.updateChart();

      // Run one representative replication for animation (seed = baseSeed, rep 0)
      try {
        var animCfg = { seed: s.config.seed, tSim: s.config.tSim, dist: s.config.dist,
                        lotSize: s.config.lotSize, noChangeover: s.config.noChangeover,
                        transportSpeed: s.config.transportSpeed,
                        distMetric: s.config.distMetric };
        var animResult = FS.runEngine(s.skus, animCfg);
        FS.LayoutCanvas.loadResult(animResult);
        // Enable playback controls
        var playBtn = document.getElementById('anim-play');
        var rstBtn  = document.getElementById('anim-rst');
        if (playBtn) playBtn.disabled = false;
        if (rstBtn)  rstBtn.disabled  = false;
        FS.LayoutCanvas.play();
      } catch (ae) {
        console.warn('[FS] Animation replication failed:', ae.message);
      }

    } catch (e) {
      FS.UI.setStatus('Error: ' + e.message);
      console.error(e);
    }
    document.body.classList.remove('running');
    if (runBtn) runBtn.disabled = false;
  }, 20);
};

FS.app.reset = function() {
  FS.state.desResult = null;
  FS.UI.setStatus('Ready');
  FS.UI.renderKPIs(FS.state.capResult, FS.state.oeeList,
                   FS.state.rtyResult, FS.state.costResult, null);
  FS.app.updateChart();
};

FS.app.updateChart = function() {
  var s = FS.state;
  if (!s.capResult) return;
  FS.Charts.render(
    document.getElementById('chart-host'),
    s.capResult,
    s.oeeList,
    s.chartMetric,
    s.showAll,
    s.desResult
  );
};

// ── Bootstrap ─────────────────────────────────────────────────────────────
window.addEventListener('DOMContentLoaded', function() {
  // Build controls panel (controls.js)
  FS.UI.buildControls();

  // Initialise animation canvas
  FS.LayoutCanvas.init(document.getElementById('canvas-svg-host'));

  // Load sample SKUs and run initial analytical pass
  FS.state.skus = FS.loadSampleSKUs();
  FS.UI.renderSKUList();
  FS.app.runAnalytical();

  // ── Run / Reset ──────────────────────────────────────────────────────────
  document.getElementById('btn-run').addEventListener('click', FS.app.runFull);
  document.getElementById('btn-reset').addEventListener('click', FS.app.reset);

  // ── Persistence: Save JSON ───────────────────────────────────────────────
  var saveBtn = document.getElementById('btn-save-json');
  if (saveBtn) saveBtn.addEventListener('click', FS.Persistence.saveJSON);

  // ── Persistence: Load JSON ───────────────────────────────────────────────
  var jsonInput = document.getElementById('json-file-input');
  var loadBtn   = document.getElementById('btn-load-json');
  if (loadBtn && jsonInput) {
    loadBtn.addEventListener('click', function() { jsonInput.value = ''; jsonInput.click(); });
    jsonInput.addEventListener('change', function() {
      FS.Persistence.loadJSON(this.files[0]);
    });
  }

  // ── Persistence: Import CSV ──────────────────────────────────────────────
  var csvInput = document.getElementById('csv-file-input');
  var csvBtn   = document.getElementById('btn-import-csv');
  if (csvBtn && csvInput) {
    csvBtn.addEventListener('click', function() { csvInput.value = ''; csvInput.click(); });
    csvInput.addEventListener('change', function() {
      FS.Persistence.importCSV(this.files[0]);
    });
  }

  // ── Animation controls ───────────────────────────────────────────────────
  var playBtn = document.getElementById('anim-play');
  if (playBtn) playBtn.addEventListener('click', FS.LayoutCanvas.togglePlay);

  var rstBtn = document.getElementById('anim-rst');
  if (rstBtn) rstBtn.addEventListener('click', FS.LayoutCanvas.reset);

  document.querySelectorAll('.anim-speed').forEach(function(btn) {
    btn.addEventListener('click', function() {
      FS.LayoutCanvas.setSpeed(+this.dataset.speed);
    });
  });
  FS.LayoutCanvas.setSpeed(2);   // 1× default

  // ── Chart toolbar ────────────────────────────────────────────────────────
  var metricSel = document.getElementById('chart-metric');
  if (metricSel) {
    metricSel.addEventListener('change', function() {
      FS.state.chartMetric = this.value;
      FS.state.showAll = false;
      var sab = document.getElementById('btn-showall');
      if (sab) sab.textContent = 'Show all';
      FS.app.updateChart();
    });
  }
  var showAllBtn = document.getElementById('btn-showall');
  if (showAllBtn) {
    showAllBtn.addEventListener('click', function() {
      FS.state.showAll = !FS.state.showAll;
      this.textContent = FS.state.showAll ? 'Single view' : 'Show all';
      FS.app.updateChart();
    });
  }
});
