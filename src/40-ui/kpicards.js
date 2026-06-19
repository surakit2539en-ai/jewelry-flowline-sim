// kpicards.js — KPI card renderer.
// Nine cards (§6): Throughput, Lead time, WIP, Bottleneck, OEE, RTY,
// Line balance, Cost/pc, Takt vs eff CT.
// Each card: figure + one-line plain-factory meaning on hover (data-tip CSS tooltip).
// Bottleneck card gets --pink border; uncertainty = P90 shown in sub-line.

FS.UI = FS.UI || {};

FS.UI.setStatus = function(msg) {
  var el = document.getElementById('status-text');
  if (el) el.textContent = msg;
};

// ── Render all 9 KPI cards ─────────────────────────────────────────────────
FS.UI.renderKPIs = function(cap, oeeList, rty, cost, des) {
  var el = document.getElementById('kpi-grid');
  if (!el) return;
  if (!cap) { el.innerHTML = ''; return; }

  var f = function(v, d) {
    if (v === null || v === undefined || isNaN(v) || !isFinite(v)) return '—';
    return Number(v).toFixed(d === undefined ? 1 : d);
  };

  var bnName = cap.bn ? cap.bn.name : '—';
  var bnUtil = cap.bn ? cap.bn.utilWithCO * 100 : 0;

  // OEE line average (active stations only)
  var oeeAvg = 0, oeeN = 0;
  if (oeeList && oeeList.length) {
    oeeList.forEach(function(o) { oeeAvg += o.oee; oeeN++; });
    oeeAvg = oeeN ? oeeAvg / oeeN : 0;
  }

  // ── 1. Throughput ────────────────────────────────────────────────────────
  var tpVal, tpSub;
  if (des) {
    tpVal = f(des.throughput.mean * 60, 1);
    tpSub = 'P90: ' + f(des.throughput.p90 * 60, 1) + ' pcs/hr  ·  ' + des.reps + ' reps';
  } else {
    tpVal = f(cap.lineCapHr, 1);
    tpSub = 'analytical ceiling (lot size ' + cap.lotSize + ')';
  }

  // ── 2. Lead time ─────────────────────────────────────────────────────────
  var ltVal, ltSub;
  if (des) {
    ltVal = f(des.leadTime.mean, 0);
    ltSub = 'P90: ' + f(des.leadTime.p90, 0) + ' min';
  } else {
    // Touch time estimate: sum of effective CTs at each active station
    var ltEst = cap.active.reduce(function(s, st) { return s + st.effCT; }, 0);
    ltVal = f(ltEst, 0);
    ltSub = 'touch time est. (no queue)';
  }

  // ── 3. WIP ────────────────────────────────────────────────────────────────
  var wipVal, wipSub;
  if (des) {
    wipVal = f(des.wip.mean, 1);
    wipSub = 'P90: ' + f(des.wip.p90, 1) + ' pcs  ·  WIP=TP×LT';
  } else {
    // Little's Law estimate: WIP = TP_min × LT_est
    var ltEst2 = cap.active.reduce(function(s, st) { return s + st.effCT; }, 0);
    var wipEst = (cap.lineCapPeriod / cap.tPer) * ltEst2;
    wipVal = f(wipEst, 1);
    wipSub = 'Little\'s Law est.';
  }

  // ── 4. Bottleneck ─────────────────────────────────────────────────────────
  var bnSub = f(bnUtil, 1) + '% utilised (with C/O)';
  if (cap.bn) {
    var bnCoLoss = ((1 - cap.bn.avail_co) * 100);
    if (bnCoLoss > 0.5) bnSub += '  ·  C/O loss ' + f(bnCoLoss, 1) + '%';
  }

  // ── 5. OEE ────────────────────────────────────────────────────────────────
  var oeeVal = f(oeeAvg * 100, 1);
  var oeeSub;
  if (oeeList && oeeList.length) {
    var minOEE = oeeList.reduce(function(m, o) { return Math.min(m, o.oee); }, 1);
    oeeSub = 'min station: ' + f(minOEE * 100, 1) + '%  ·  A×P×Q';
  } else {
    oeeSub = 'A×P×Q';
  }

  // ── 6. RTY ────────────────────────────────────────────────────────────────
  var rtyVal  = f(rty ? rty.overall * 100 : null, 2);
  var rtyDefPct = rty ? rty.defectPct : 0;
  var rtySub  = f(rtyDefPct, 2) + '% hidden factory (rework + scrap)';

  // ── 7. Line balance ───────────────────────────────────────────────────────
  var balVal  = f(cap.balance, 1);
  var balLoss = 100 - (cap.balance || 0);
  var balSub  = f(balLoss, 1) + '% idle capacity stranded behind BN';

  // ── 8. Cost / piece ───────────────────────────────────────────────────────
  var costVal = f(cost ? cost.blendedCostTHB : null, 1);
  var costSub = cost
    ? 'touch time ' + f(cost.blendedTouchTimeMin, 1) + ' min  ·  168 THB/hr'
    : '168 THB/hr (v1: direct labor only)';

  // ── 9. Takt vs eff CT ─────────────────────────────────────────────────────
  var taktVal = f(cap.takt, 1);
  var bnEffCT = cap.bn ? cap.bn.effCT : 0;
  var taktStatus = '';
  if (cap.taktMet === true)  taktStatus = ' ✓ met';
  if (cap.taktMet === false) taktStatus = ' ✗ not met';
  var taktSub = 'BN eff CT: ' + f(bnEffCT, 1) + ' min/pc' + taktStatus;

  // ── Card definitions ──────────────────────────────────────────────────────
  var cards = [
    {
      label: 'Throughput',
      value: tpVal,
      unit:  'pcs/hr',
      sub:   tpSub,
      tip:   'Pieces completing the full line per hour. Formula: completions / simulated time × 60. '
           + (des ? 'DES mean of ' + des.reps + ' reps.' : 'Analytical ceiling shown.'),
      isBn:  false
    },
    {
      label: 'Lead time',
      value: ltVal,
      unit:  'min',
      sub:   ltSub,
      tip:   'End-to-end time: enter Grinding → exit Inspection. '
           + 'Formula: exit_time − enter_time per entity. High P90 signals queue congestion.',
      isBn:  false
    },
    {
      label: 'WIP',
      value: wipVal,
      unit:  'pcs',
      sub:   wipSub,
      tip:   'Time-average pieces in the system. Formula: Σ(sojourn_time) / T. '
           + 'Little\'s Law: WIP = Throughput_per_min × Lead_time_min.',
      isBn:  false
    },
    {
      label: 'Bottleneck',
      value: bnName,
      unit:  '',
      sub:   bnSub,
      tip:   'Station with highest utilisation — sets the line\'s throughput ceiling. '
           + 'Formula: bottleneck = max(utilWithCO_j). '
           + 'Reduce its load first (SMED, rebalance, add capacity) for the largest gain.',
      isBn:  true,
      badge: 'BN'
    },
    {
      label: 'OEE',
      value: oeeVal,
      unit:  '%',
      sub:   oeeSub,
      tip:   'Line-average OEE = Availability × Performance × Quality. '
           + 'Changeover is Availability loss — SMED moves this number visibly. '
           + 'v1: Performance=1 (no speed-loss model), Quality per defect rate.',
      isBn:  false
    },
    {
      label: 'RTY',
      value: rtyVal,
      unit:  '%',
      sub:   rtySub,
      tip:   'Rolled Throughput Yield: probability a piece passes every step first time. '
           + 'Formula: RTY = Π(1 − defect_rate_i). '
           + 'RTY < FPY when rework is hidden — both numbers matter.',
      isBn:  false
    },
    {
      label: 'Line balance',
      value: balVal,
      unit:  '%',
      sub:   balSub,
      tip:   'How evenly work is spread across stations. '
           + 'Formula: Σ(effCT_j) / (n × max_effCT). '
           + 'Low % = idle capacity stranded behind the bottleneck → ECRS / rebalance.',
      isBn:  false
    },
    {
      label: 'Cost / piece',
      value: costVal,
      unit:  'THB',
      sub:   costSub,
      tip:   'Direct labor only (v1). '
           + 'Formula: (Σ CT_min / 60) × 168 THB/hr. '
           + 'Overhead and material excluded — do not use as full costing.',
      isBn:  false
    },
    {
      label: 'Takt vs BN CT',
      value: taktVal,
      unit:  'min/pc',
      sub:   taktSub,
      tip:   'Takt = net available time / demand. '
           + 'Must be ≥ bottleneck effective CT to meet customer demand. '
           + 'Takt < eff CT means the line cannot keep pace — add capacity or reduce CT.',
      isBn:  false
    }
  ];

  // ── Render ────────────────────────────────────────────────────────────────
  el.innerHTML = cards.map(function(c) {
    var cls = 'kpi-card' + (c.isBn ? ' bottleneck' : '');
    return '<div class="' + cls + '" data-tip="' + escAttr(c.tip) + '">'
      + (c.badge
          ? '<div class="kpi-badge">' + escHTML(c.badge) + '</div>'
          : '')
      + '<div class="kpi-label">' + escHTML(c.label) + '</div>'
      + '<div class="kpi-value">'
          + escHTML(String(c.value))
          + (c.unit ? '<span class="kpi-unit">' + escHTML(c.unit) + '</span>' : '')
      + '</div>'
      + '<div class="kpi-sub">' + escHTML(String(c.sub || '')) + '</div>'
      + '</div>';
  }).join('');
};
