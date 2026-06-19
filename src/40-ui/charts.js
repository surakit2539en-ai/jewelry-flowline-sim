// charts.js — hand-rolled SVG bar charts.
// No external chart library — entirely offline-safe under file://.
//
// Single-metric: 7 bars, one per station.
// Bottleneck bar: var(--pink) #FFCAD4.
// Normal bars:    var(--teal) #58A7AF.
// Overloaded:     var(--coral) #F97C89.
// Target line:    var(--cream) #F5E1A4 dashed.

FS.Charts = {};

// Escape text for safe SVG text content
FS.Charts._esc = function(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
};

// Format a number for chart labels
FS.Charts._fmt = function(v, d) {
  if (v === null || v === undefined || isNaN(v) || !isFinite(v)) return '—';
  d = (d === undefined) ? 1 : d;
  return Number(v).toFixed(d);
};

// Build chart data array for a given metric.
// Returns [{ name, value, isBottleneck, inactive }] — one entry per FS.STATIONS entry.
FS.Charts.getData = function(capResult, oeeList, metric, desResult) {
  var bnId = capResult.bn ? capResult.bn.id : -1;
  var tPer = capResult.tPer || FS.SIM_PERIOD;

  return FS.STATIONS.map(function(st) {
    // Find per-station stat from capacity result
    var stat = null;
    var i;
    for (i = 0; i < capResult.stStats.length; i++) {
      if (capResult.stStats[i].id === st.id) { stat = capResult.stStats[i]; break; }
    }

    var inactive = !stat || stat.visitQty <= 0;
    var val = 0;

    if (!inactive) {
      switch (metric) {

        case 'util':
          // If DES result available, use DES-measured utilization
          if (desResult && desResult.repKPIs && desResult.repKPIs.length > 0) {
            // Average station busy-time utilisation across reps (from last rep's engine result)
            // For Phase 3 we use the analytical model; DES util shown in KPI card
          }
          val = Math.min(150, stat.utilWithCO * 100);
          break;

        case 'oee':
          var oEntry = null;
          if (oeeList) {
            for (i = 0; i < oeeList.length; i++) {
              if (oeeList[i].id === st.id) { oEntry = oeeList[i]; break; }
            }
          }
          val = oEntry ? oEntry.oee * 100 : 0;
          break;

        case 'wip':
          // Analytical WIP estimate using M/M/c approximation per station.
          // L = λ × (ctMean / (1 − ρ)) where ρ = utilPureCT (per server).
          // For c servers, adjust: L ≈ c × ρ / (1−ρ) (queue + service).
          var rho = Math.min(0.98, stat.utilPureCT);   // per-server load
          if (rho > 0) {
            val = stat.servers * rho / Math.max(0.02, 1 - rho);
          }
          break;

        case 'tp':
          // Capacity ceiling pcs/hr (availability-adjusted).
          if (stat.ctMean > 0) {
            val = stat.capWithCO / tPer * 60;
          }
          break;
      }
    }

    return {
      name:         st.name,
      value:        val,
      isBottleneck: st.id === bnId,
      inactive:     inactive
    };
  });
};

// Build an SVG bar chart string.
// opts: { data, metric, maxVal, targetLine, targetLabel, w, h, compact }
FS.Charts.buildSVG = function(opts) {
  var data    = opts.data || [];
  var n       = data.length;
  if (!n) return '';

  var W       = opts.w || 580;
  var H       = opts.h || 230;
  var compact = !!opts.compact;

  // Margins
  var ML = compact ? 26 : 36;   // left  (y-axis labels)
  var MR = compact ? 6  : 10;   // right
  var MT = compact ? 20 : 28;   // top   (room for value labels above tallest bar)
  var MB = compact ? 34 : 46;   // bottom (station name labels)

  var cW = W - ML - MR;         // chart-area width
  var cH = H - MT - MB;         // chart-area height

  if (cW <= 0 || cH <= 0) return '';

  // ── Y-axis max ────────────────────────────────────────────────────────────
  var maxVal = opts.maxVal;
  if (!maxVal || maxVal <= 0) {
    var dmax = 0;
    data.forEach(function(d) { if (d.value > dmax) dmax = d.value; });
    if (dmax <= 0) dmax = 10;
    if (opts.metric === 'util' || opts.metric === 'oee') {
      maxVal = 100;
    } else {
      maxVal = Math.ceil(dmax * 1.15 / 5) * 5;
      if (maxVal <= 0) maxVal = 10;
    }
  }

  // ── Y grid steps ──────────────────────────────────────────────────────────
  var ySteps;
  if (opts.metric === 'util' || opts.metric === 'oee') {
    ySteps = [0, 25, 50, 75, 100];
  } else if (maxVal <= 10) {
    ySteps = [0, 2, 4, 6, 8, 10];
  } else if (maxVal <= 20) {
    ySteps = [0, 5, 10, 15, 20];
  } else if (maxVal <= 50) {
    ySteps = [0, 10, 20, 30, 40, 50];
  } else {
    ySteps = [];
    var step = maxVal <= 100 ? 25 : 50;
    for (var yv = 0; yv <= maxVal; yv += step) ySteps.push(yv);
  }

  // ── Bar geometry: slot-based spacing ─────────────────────────────────────
  // Each station gets one "slot" of width cW/n.
  // Within the slot: gap = 18% on each side, bar = 64% of slot.
  var slotW   = cW / n;
  var gapFrac = 0.18;
  var barW    = slotW * (1 - 2 * gapFrac);
  var halfGap = slotW * gapFrac;

  var parts = [];

  // SVG open — width:100%;height:auto makes it scale to container
  parts.push('<svg viewBox="0 0 ' + W + ' ' + H + '" xmlns="http://www.w3.org/2000/svg" '
    + 'style="width:100%;height:auto;display:block;overflow:visible">');

  // ── Y-axis gridlines ──────────────────────────────────────────────────────
  var yi;
  for (yi = 0; yi < ySteps.length; yi++) {
    var gv  = ySteps[yi];
    if (gv > maxVal * 1.01) continue;
    var gpy = Math.round(MT + cH - (gv / maxVal) * cH);
    parts.push('<line x1="' + ML + '" y1="' + gpy + '" x2="' + (ML + cW) + '" y2="' + gpy
      + '" stroke="#EBEBEB" stroke-width="1"/>');
    if (!compact) {
      parts.push('<text x="' + (ML - 4) + '" y="' + (gpy + 4) + '"'
        + ' text-anchor="end" font-size="9" font-family="inherit" fill="#B7B8B9">'
        + gv + '</text>');
    }
  }

  // ── Target / takt line ────────────────────────────────────────────────────
  if (opts.targetLine !== undefined && opts.targetLine !== null) {
    var tv  = Math.min(opts.targetLine, maxVal * 1.01);
    var tpy = Math.round(MT + cH - (tv / maxVal) * cH);
    parts.push('<line x1="' + ML + '" y1="' + tpy + '" x2="' + (ML + cW) + '" y2="' + tpy
      + '" stroke="#F5E1A4" stroke-width="1.5" stroke-dasharray="6 3"/>');
    if (opts.targetLabel && !compact) {
      parts.push('<text x="' + (ML + cW - 2) + '" y="' + (tpy - 4) + '"'
        + ' text-anchor="end" font-size="9" font-family="inherit" fill="#B7B8B9">'
        + FS.Charts._esc(opts.targetLabel) + '</text>');
    }
  }

  // ── X-axis baseline ───────────────────────────────────────────────────────
  parts.push('<line x1="' + ML + '" y1="' + (MT + cH) + '" x2="' + (ML + cW) + '" y2="' + (MT + cH)
    + '" stroke="#E0E0E0" stroke-width="1"/>');

  // ── Bars ──────────────────────────────────────────────────────────────────
  data.forEach(function(d, idx) {
    var bx   = ML + idx * slotW + halfGap;       // left edge of bar
    var cx   = bx + barW / 2;                    // center x
    var rawV = d.inactive ? 0 : (d.value || 0);
    var barH = rawV > 0 ? Math.max(2, (Math.min(rawV, maxVal * 1.05) / maxVal) * cH) : 0;
    var by   = MT + cH - barH;

    // Color
    var fillColor;
    if (d.inactive) {
      fillColor = '#EBEBEB';
    } else if (d.isBottleneck) {
      fillColor = '#FFCAD4';   // --pink: bottleneck ONLY
    } else if (rawV > 100 && (opts.metric === 'util' || opts.metric === 'oee')) {
      fillColor = '#F97C89';   // --coral: overloaded
    } else {
      fillColor = '#58A7AF';   // --teal: normal
    }

    // Bar rect (or baseline tick for zero-value active stations)
    if (barH > 0) {
      parts.push('<rect'
        + ' x="'      + bx.toFixed(1) + '"'
        + ' y="'      + by.toFixed(1) + '"'
        + ' width="'  + barW.toFixed(1) + '"'
        + ' height="' + barH.toFixed(1) + '"'
        + ' fill="'   + fillColor + '"'
        + ' rx="2"/>');
    } else if (!d.inactive) {
      parts.push('<line'
        + ' x1="' + bx.toFixed(1) + '" y1="' + (MT + cH) + '"'
        + ' x2="' + (bx + barW).toFixed(1) + '" y2="' + (MT + cH) + '"'
        + ' stroke="#B7B8B9" stroke-width="1.5"/>');
    }

    // Value label above bar
    if (!d.inactive && rawV > 0) {
      var precision = rawV >= 10 ? 1 : 2;
      var labelText = FS.Charts._fmt(rawV, precision);
      var valY = Math.max(MT + 10, by - 3);
      parts.push('<text'
        + ' x="' + cx.toFixed(1) + '"'
        + ' y="' + valY.toFixed(1) + '"'
        + ' text-anchor="middle"'
        + ' font-size="' + (compact ? 8 : 10) + '"'
        + ' font-family="inherit"'
        + ' fill="' + (d.isBottleneck ? '#000000' : '#555555') + '"'
        + ' font-weight="' + (d.isBottleneck ? '700' : '400') + '">'
        + labelText + '</text>');
    }

    // Station name label (x-axis)
    var nameLabel = d.name;
    if (compact) {
      // Very abbreviated for 2×2 panels
      nameLabel = d.name
        .replace('Enamel-', 'E-')
        .replace('Inspection', 'Insp')
        .replace('Polishing', 'Pol')
        .replace('Grinding', 'Grd')
        .replace('Assembly', 'Asm')
        .replace('Tumbling', 'Tum');
    } else {
      // Abbreviated for single chart
      nameLabel = d.name
        .replace('Inspection', 'Insp')
        .replace('Polishing', 'Polish');
    }

    var nameFontSize = compact ? 8 : 10;
    var nameY = MT + cH + (d.isBottleneck && !compact ? 22 : 13);
    parts.push('<text'
      + ' x="' + cx.toFixed(1) + '"'
      + ' y="' + nameY + '"'
      + ' text-anchor="middle"'
      + ' font-size="' + nameFontSize + '"'
      + ' font-family="inherit"'
      + ' fill="' + (d.isBottleneck && !compact ? '#000000' : '#888888') + '"'
      + ' font-weight="' + (d.isBottleneck && !compact ? '600' : '400') + '">'
      + FS.Charts._esc(nameLabel) + '</text>');

    // Bottleneck marker (non-compact only)
    if (d.isBottleneck && !compact) {
      parts.push('<text'
        + ' x="' + cx.toFixed(1) + '"'
        + ' y="' + (MT + cH + 10) + '"'
        + ' text-anchor="middle"'
        + ' font-size="9" font-family="inherit"'
        + ' fill="#FFCAD4" font-weight="700">&#9650;</text>');
    }
  });

  parts.push('</svg>');
  return parts.join('');
};

// Main render entry point.
// hostEl: DOM element to render into.
// showAll: if true, renders a 2×2 grid of all four metrics.
FS.Charts.render = function(hostEl, capResult, oeeList, metric, showAll, desResult) {
  if (!hostEl || !capResult) {
    if (hostEl) hostEl.innerHTML = '';
    return;
  }

  metric = metric || 'util';

  if (showAll) {
    var metrics = ['util', 'oee', 'wip', 'tp'];
    var titles  = ['Utilisation %', 'OEE %', 'WIP (est. entities)', 'Throughput / Capacity (pcs/hr)'];
    var cells = metrics.map(function(m, idx) {
      var data = FS.Charts.getData(capResult, oeeList, m, desResult);
      var maxV = (m === 'util' || m === 'oee') ? 100 : undefined;
      var tLine = (m === 'util' || m === 'oee') ? 100 : undefined;
      var svg = FS.Charts.buildSVG({
        data:       data,
        metric:     m,
        maxVal:     maxV,
        targetLine: tLine,
        w:          370,
        h:          185,
        compact:    true
      });
      return '<div class="showall-cell">'
        + '<div class="chart-mini-title">' + titles[idx] + '</div>'
        + svg
        + '</div>';
    });
    hostEl.innerHTML = '<div class="showall-grid">' + cells.join('') + '</div>';

  } else {
    var data = FS.Charts.getData(capResult, oeeList, metric, desResult);
    var maxV = (metric === 'util' || metric === 'oee') ? 100 : undefined;
    var tLine = null, tLabel = null;
    if (metric === 'util' || metric === 'oee') { tLine = 100; tLabel = '100%'; }

    var svg = FS.Charts.buildSVG({
      data:         data,
      metric:       metric,
      maxVal:       maxV,
      targetLine:   tLine,
      targetLabel:  tLabel,
      w:            580,
      h:            230,
      compact:      false
    });
    hostEl.innerHTML = svg;
  }
};
