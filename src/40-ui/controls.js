// controls.js — left-panel UI: scenario inputs, station config, SKU list.
// Adds to FS.UI namespace (initialised in kpicards.js; guarded here with ||).

FS.UI = FS.UI || {};

// ── Build the controls panel HTML and bind events ─────────────────────────
FS.UI.buildControls = function() {
  var el = document.getElementById('ctrl-content');
  if (!el) return;

  el.innerHTML = FS.UI._controlsHTML();
  FS.UI._bindControlEvents();
};

FS.UI._controlsHTML = function() {
  var stationRows = FS.STATIONS.map(function(st) {
    return '<div class="station-row" id="stn-row-' + st.id + '">'
      + '<span class="stn-name" title="' + escAttr(st.name) + '">' + escHTML(st.name) + '</span>'
      + '<input type="number" id="stn-srv-' + st.id + '" value="' + st.servers
      + '" min="1" max="10" step="1" title="Parallel servers (c)">'
      + '<input type="number" id="stn-co-' + st.id + '" value="' + st.coMode
      + '" min="0" max="60" step="0.5" title="Changeover mode time (min)">'
      + '</div>';
  }).join('');

  return ''
    // ── Data Source ──────────────────────────────────────────────────────
    + '<div class="ctrl-section">'
    + '<div class="ctrl-section-title">Data Source</div>'
    + '<div class="ctrl-radio-group">'
    + '<label class="ctrl-radio-opt"><input type="radio" name="datasrc" value="sample" checked> Sample (12 SKUs)</label>'
    + '<label class="ctrl-radio-opt"><input type="radio" name="datasrc" value="manual"> Manual</label>'
    + '</div>'
    + '</div>'
    + '<hr class="ctrl-divider">'

    // ── Simulation ───────────────────────────────────────────────────────
    + '<div class="ctrl-section">'
    + '<div class="ctrl-section-title">Simulation</div>'
    + '<div class="ctrl-field"><label for="cfg-reps">Replications (N)</label>'
    + '<input type="number" id="cfg-reps" value="20" min="1" max="200" step="1"></div>'
    + '<div class="ctrl-field"><label for="cfg-seed">Random seed</label>'
    + '<input type="number" id="cfg-seed" value="42" min="0" max="999999" step="1"></div>'
    + '<div class="ctrl-field"><label for="cfg-dist">CT distribution</label>'
    + '<select id="cfg-dist">'
    + '<option value="triangular" selected>Triangular (default)</option>'
    + '<option value="normal">Normal (truncated ≥0)</option>'
    + '<option value="lognormal">Lognormal</option>'
    + '</select></div>'
    + '<div class="ctrl-field"><label for="cfg-lotsize">Lot size (changeover model)</label>'
    + '<input type="number" id="cfg-lotsize" value="50" min="1" max="5000" step="1"></div>'
    + '</div>'
    + '<hr class="ctrl-divider">'

    // ── Stations ─────────────────────────────────────────────────────────
    + '<div class="ctrl-section">'
    + '<div class="ctrl-section-title">Stations</div>'
    + '<div class="station-col-head">'
    + '<span>Station</span><span>c</span><span title="Changeover mode (min)">C/O</span>'
    + '</div>'
    + stationRows
    + '</div>'
    + '<hr class="ctrl-divider">'

    // ── SKU list ─────────────────────────────────────────────────────────
    + '<div class="ctrl-section">'
    + '<div class="ctrl-section-title" style="display:flex;justify-content:space-between;align-items:center">'
    + '<span>SKUs</span>'
    + '<button id="btn-add-sku" class="btn-secondary btn-sm">+ Add SKU</button>'
    + '</div>'
    + '<div id="sku-list"></div>'
    + '<div id="add-sku-wrap"></div>'
    + '</div>';
};

FS.UI._bindControlEvents = function() {
  // Data source toggle
  var radios = document.querySelectorAll('input[name="datasrc"]');
  radios.forEach(function(r) {
    r.addEventListener('change', function() {
      FS.state.dataSource = this.value;
      if (this.value === 'sample') {
        FS.state.skus = FS.loadSampleSKUs();
        FS.UI.renderSKUList();
        FS.app.runAnalytical();
      } else {
        // Manual mode: keep current skus; user adds via form
        FS.UI.renderSKUList();
      }
    });
  });

  // Simulation config — update on blur/change (not every keystroke)
  var repsEl = document.getElementById('cfg-reps');
  if (repsEl) repsEl.addEventListener('change', function() {
    FS.state.config.reps = Math.max(1, Math.min(200, parseInt(this.value) || 20));
    this.value = FS.state.config.reps;
  });

  var seedEl = document.getElementById('cfg-seed');
  if (seedEl) seedEl.addEventListener('change', function() {
    FS.state.config.seed = Math.max(0, parseInt(this.value) || 42);
    this.value = FS.state.config.seed;
  });

  var distEl = document.getElementById('cfg-dist');
  if (distEl) distEl.addEventListener('change', function() {
    FS.state.config.dist = this.value;
  });

  var lotEl = document.getElementById('cfg-lotsize');
  if (lotEl) lotEl.addEventListener('change', function() {
    FS.state.config.lotSize = Math.max(1, parseInt(this.value) || 50);
    this.value = FS.state.config.lotSize;
    FS.app.runAnalytical();   // lot size drives changeover model
  });

  // Station server counts and C/O modes
  FS.STATIONS.forEach(function(st) {
    var srvEl = document.getElementById('stn-srv-' + st.id);
    var coEl  = document.getElementById('stn-co-' + st.id);
    if (srvEl) {
      srvEl.addEventListener('change', function() {
        st.servers = Math.max(1, parseInt(this.value) || 1);
        this.value = st.servers;
        FS.app.runAnalytical();
      });
    }
    if (coEl) {
      coEl.addEventListener('change', function() {
        st.coMode = Math.max(0, parseFloat(this.value) || 5);
        this.value = st.coMode;
        FS.app.runAnalytical();
      });
    }
  });

  // Add SKU button
  var addBtn = document.getElementById('btn-add-sku');
  if (addBtn) {
    addBtn.addEventListener('click', function() {
      FS.UI.toggleAddSKUForm();
    });
  }
};

// ── SKU list (compact preview in controls) ────────────────────────────────
FS.UI.renderSKUList = function() {
  var el = document.getElementById('sku-list');
  if (!el) return;

  var skus = FS.state.skus;
  if (!skus.length) {
    el.innerHTML = '<p style="color:#B7B8B9;font-size:11px;padding:4px 0">No SKUs loaded.</p>';
    return;
  }

  var shown = skus.slice(0, 14);
  var rows = shown.map(function(s) {
    return '<tr>'
      + '<td>' + escHTML(s.id || s.skuId || '') + '</td>'
      + '<td>' + escHTML(s.type)                 + '</td>'
      + '<td style="text-align:right">' + s.weeklyQty + '</td>'
      + '</tr>';
  });
  if (skus.length > 14) {
    rows.push('<tr><td colspan="3" style="color:#B7B8B9;font-style:italic;font-size:10px">'
      + '… ' + (skus.length - 14) + ' more</td></tr>');
  }

  el.innerHTML = '<table class="sku-table">'
    + '<thead><tr><th>SKU</th><th>Type</th><th style="text-align:right">Qty/wk</th></tr></thead>'
    + '<tbody>' + rows.join('') + '</tbody>'
    + '</table>';
};

// ── CT archetype defaults (used by form and prefill) ─────────────────────
FS.UI._CT_DEFAULTS = {
  ring:      [1.5, 2.5, 3.5, 8.0, 7.0, 0.5, 1.5],
  charm:     [1.3, 1.9, 3.0, 6.5, 5.5, 0.6, 1.3],
  bracelet:  [1.8, 2.8, 4.0, 0,   0,   0.7, 1.6],
  necklace:  [1.5, 2.5, 4.0, 0,   0,   0.6, 1.4],
  chain:     [1.1, 1.6, 0,   0,   0,   0.5, 1.0]
};

// ── Add-SKU inline form ───────────────────────────────────────────────────
FS.UI._addSKUVisible = false;

FS.UI.toggleAddSKUForm = function() {
  var wrap = document.getElementById('add-sku-wrap');
  if (!wrap) return;
  if (FS.UI._addSKUVisible) {
    wrap.innerHTML = '';
    FS.UI._addSKUVisible = false;
    return;
  }
  FS.UI._addSKUVisible = true;

  var typeOpts = FS.PRODUCT_TYPES.map(function(t) {
    return '<option value="' + escAttr(t) + '">' + escHTML(t) + '</option>';
  }).join('');

  // One route-row per station: [checkbox] [name] — [CT input] [min/pc]
  var routeRows = FS.STATIONS.map(function(st) {
    return '<div class="route-row" id="ns-rrow-' + st.id + '">'
      + '<label class="route-check-label">'
      + '<input type="checkbox" id="ns-route-' + st.id + '">'
      + '<span>' + escHTML(st.name) + '</span>'
      + '</label>'
      + '<div class="route-ct-wrap" id="ns-ctwrap-' + st.id + '" style="display:none">'
      + '<input type="number" id="ns-ct-' + st.id
      + '" min="0.1" step="0.1" placeholder="min/pc">'
      + '<span class="ct-unit">min/pc</span>'
      + '</div>'
      + '</div>';
  }).join('');

  wrap.innerHTML = '<div class="add-sku-form">'
    + '<div class="form-grid">'
    + '<div><label>Item number (SKU)</label>'
    + '<input type="text" id="ns-id" placeholder="e.g. R-2045" maxlength="30"></div>'
    + '<div><label>Qty / week</label>'
    + '<input type="number" id="ns-qty" value="50" min="1"></div>'
    + '<div class="full"><label>Product type <span style="font-weight:400;color:#B7B8B9">(for analytics grouping)</span></label>'
    + '<select id="ns-type">' + typeOpts + '</select></div>'
    + '<div class="full"><label>CT variability</label>'
    + '<select id="ns-var">'
    + '<option value="low">Low ±10%</option>'
    + '<option value="med" selected>Medium ±20%</option>'
    + '<option value="high">High ±35%</option>'
    + '</select></div>'
    + '</div>'
    + '<div class="route-section-label">Routing &amp; standard time</div>'
    + '<div class="route-hint">Tick each station this item visits and enter the standard cycle time.</div>'
    + '<div id="ns-route-rows">' + routeRows + '</div>'
    + '<div class="form-actions" style="margin-top:10px">'
    + '<button id="ns-submit" class="btn-primary btn-sm">Add item</button>'
    + '<button id="ns-cancel" class="btn-secondary btn-sm">Cancel</button>'
    + '</div>'
    + '</div>';

  // Bind checkbox toggles → show/hide CT input
  FS.STATIONS.forEach(function(st) {
    var chk  = document.getElementById('ns-route-' + st.id);
    var wrap2 = document.getElementById('ns-ctwrap-' + st.id);
    var inp  = document.getElementById('ns-ct-' + st.id);
    if (!chk || !wrap2) return;
    chk.addEventListener('change', function() {
      wrap2.style.display = this.checked ? '' : 'none';
      // Pre-fill CT with archetype default when first ticking a station
      if (this.checked && inp && !inp.value) {
        var type = (document.getElementById('ns-type') || {}).value || 'ring';
        var d = FS.UI._CT_DEFAULTS[type] || [];
        inp.value = d[st.id] || 1.0;
      }
    });
  });

  // Product type changes → update routing + CTs from archetype
  var typeSelect = document.getElementById('ns-type');
  if (typeSelect) {
    typeSelect.addEventListener('change', function() {
      FS.UI._prefillCTs(this.value);
    });
    FS.UI._prefillCTs(typeSelect.value);
  }

  document.getElementById('ns-submit').addEventListener('click', FS.UI._submitAddSKU);
  document.getElementById('ns-cancel').addEventListener('click', function() {
    document.getElementById('add-sku-wrap').innerHTML = '';
    FS.UI._addSKUVisible = false;
  });
};

// Pre-fill routing checkboxes + CT values from product type archetype.
FS.UI._prefillCTs = function(type) {
  var cts = FS.UI._CT_DEFAULTS[type] || [0, 0, 0, 0, 0, 0, 0];
  FS.STATIONS.forEach(function(st, i) {
    var ct    = cts[i] || 0;
    var chk   = document.getElementById('ns-route-' + st.id);
    var wrap2  = document.getElementById('ns-ctwrap-' + st.id);
    var inp   = document.getElementById('ns-ct-' + st.id);
    if (chk)  chk.checked = ct > 0;
    if (wrap2) wrap2.style.display = ct > 0 ? '' : 'none';
    if (inp)  inp.value = ct > 0 ? ct : '';
  });
};

FS.UI._submitAddSKU = function() {
  var idEl  = document.getElementById('ns-id');
  var qtyEl = document.getElementById('ns-qty');
  var tyEl  = document.getElementById('ns-type');
  var vrEl  = document.getElementById('ns-var');

  var skuId = (idEl ? idEl.value.trim() : '') || ('SKU' + (FS.state.skus.length + 1));
  var qty   = Math.max(1, parseInt(qtyEl ? qtyEl.value : 50) || 50);
  var type  = tyEl ? tyEl.value : 'ring';
  var vari  = vrEl ? vrEl.value : 'med';

  // Routing from checkboxes: checked + CT value → route; unchecked → 0
  var cts = FS.STATIONS.map(function(st) {
    var chk = document.getElementById('ns-route-' + st.id);
    var inp = document.getElementById('ns-ct-' + st.id);
    if (!chk || !chk.checked) return 0;
    var v = inp ? parseFloat(inp.value) : 0;
    return (isNaN(v) || v <= 0) ? 0 : v;
  });

  // Need at least one station ticked with a valid CT
  var hasRoute = cts.some(function(c) { return c > 0; });
  if (!hasRoute) {
    alert('Please tick at least one station and enter its standard time.');
    return;
  }

  // Warn if a ticked station has a missing / zero CT
  var badStation = null;
  FS.STATIONS.forEach(function(st) {
    var chk = document.getElementById('ns-route-' + st.id);
    var inp = document.getElementById('ns-ct-' + st.id);
    if (chk && chk.checked && inp && (parseFloat(inp.value) || 0) <= 0) {
      badStation = st.name;
    }
  });
  if (badStation) {
    alert(badStation + ' is ticked but has no standard time. Enter a value > 0 or untick it.');
    return;
  }

  FS.state.skus.push({
    id:          skuId,
    type:        type,
    weeklyQty:   qty,
    cts:         cts,
    variability: vari
  });

  document.getElementById('add-sku-wrap').innerHTML = '';
  FS.UI._addSKUVisible = false;
  FS.UI.renderSKUList();
  FS.app.runAnalytical();
};

// ── Sync control UI values from FS.state (used after JSON load) ───────────
FS.UI.syncControlsFromState = function() {
  var cfg = FS.state.config;

  var el;
  el = document.getElementById('cfg-reps');    if (el) el.value = cfg.reps;
  el = document.getElementById('cfg-seed');    if (el) el.value = cfg.seed;
  el = document.getElementById('cfg-dist');    if (el) el.value = cfg.dist;
  el = document.getElementById('cfg-lotsize'); if (el) el.value = cfg.lotSize;

  FS.STATIONS.forEach(function(st) {
    el = document.getElementById('stn-srv-' + st.id);
    if (el) el.value = st.servers;
    el = document.getElementById('stn-co-' + st.id);
    if (el) el.value = st.coMode;
  });
};
