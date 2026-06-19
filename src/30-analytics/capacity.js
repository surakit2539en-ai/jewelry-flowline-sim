// Analytical capacity model — deterministic, instant.
// Complements the DES: same inputs, should agree within sampling error.
// Little's Law is the cross-check (§5).
//
// All CTs in minutes/piece.  tPeriod in minutes.
// config = { tPeriod, lotSize, laborRate, demandQty }

FS.computeCapacity = function(skus, stationDefs, config) {
  config     = config     || {};
  var tPer   = config.tPeriod   || FS.SIM_PERIOD;   // min/period (default 1 week)
  var lotSize= config.lotSize   || 50;               // pieces per production run
  var demand = config.demandQty || 0;               // explicit demand override

  // Total quantity and per-station loads
  var totalQty = skus.reduce(function(t,s){ return t + s.weeklyQty; }, 0);
  if (!demand) demand = totalQty;

  var stStats = stationDefs.map(function(st) {
    // Visits: SKUs whose CT > 0 at this station
    var visitors  = skus.filter(function(s){ return s.cts[st.id] > 0; });
    var visitQty  = visitors.reduce(function(t,s){ return t + s.weeklyQty; }, 0);
    var ctLoad    = visitors.reduce(function(t,s){ return t + s.weeklyQty * s.cts[st.id]; }, 0);

    // Active types at this station (drives changeover frequency)
    var typeSet   = {};
    visitors.forEach(function(s){ typeSet[s.type] = true; });
    var nTypes    = Object.keys(typeSet).length;

    var ctMean    = visitQty > 0 ? ctLoad / visitQty : 0; // min/piece (demand-weighted)
    var effCT     = st.servers > 0 ? ctMean / st.servers : ctMean; // min/piece with c servers

    // ── changeover loss (lot-based analytical model) ──────────────────────
    // runs per period = pieces visiting station / lot size
    // coEvents per period ≈ runs × (nTypes−1)/nTypes  [max-entropy ordering]
    var runs      = (lotSize > 0 && visitQty > 0) ? visitQty / lotSize : 0;
    var coEvents  = nTypes > 1 ? runs * (nTypes - 1) / nTypes : 0;
    var coLossMin = coEvents * 5;                 // mode=5 min; advanced: configurable
    var avail_co  = tPer > 0 ? Math.max(0, (tPer - coLossMin) / tPer) : 1;

    // ── utilisation (pure CT vs with changeover) ──────────────────────────
    // utilPureCT = fraction of server capacity consumed by process time alone
    var utilPureCT = (st.servers > 0 && tPer > 0) ? ctLoad / (st.servers * tPer) : 0;
    // utilWithCO treats changeover loss as reducing net available time
    var utilWithCO = avail_co > 0 ? utilPureCT / avail_co : Infinity;

    // ── throughput ceiling ────────────────────────────────────────────────
    // capPureCT: how many pieces this station could process (CT only, no CO)
    var capPureCT = ctMean > 0 ? st.servers * tPer / ctMean : Infinity;
    // capWithCO: same but availability-adjusted
    var capWithCO = ctMean > 0 ? st.servers * tPer * avail_co / ctMean : Infinity;

    return {
      id:          st.id,
      name:        st.name,
      servers:     st.servers,
      visitQty:    visitQty,
      ctLoad:      ctLoad,       // total process-time load, min/period
      ctMean:      ctMean,       // demand-weighted mean CT, min/piece
      effCT:       effCT,        // effective CT with c servers, min/piece
      nTypes:      nTypes,
      runs:        runs,
      coEvents:    coEvents,
      coLossMin:   coLossMin,
      avail_co:    avail_co,
      utilPureCT:  utilPureCT,
      utilWithCO:  utilWithCO,
      capPureCT:   capPureCT,   // pcs/period
      capWithCO:   capWithCO,   // pcs/period
      isBottleneck:false
    };
  });

  // ── bottleneck: station with max utilWithCO among visited stations ────────
  var active  = stStats.filter(function(s){ return s.visitQty > 0; });
  var bn      = null;
  active.forEach(function(s){ if (!bn || s.utilWithCO > bn.utilWithCO) bn = s; });
  if (bn) bn.isBottleneck = true;

  // ── line throughput ceiling ───────────────────────────────────────────────
  // Max scale factor before any station overloads:
  //   scale_j = capWithCO_j / visitQty_j  → 1× means current demand fills capacity
  //   lineCap  = min(scale_j) × totalQty  pcs/period
  var minScale = Infinity;
  active.forEach(function(s){
    var sc = (s.visitQty > 0) ? s.capWithCO / s.visitQty : Infinity;
    if (sc < minScale) minScale = sc;
  });
  var lineCapPeriod = isFinite(minScale) ? minScale * totalQty : Infinity; // pcs/period
  var lineCapHr     = lineCapPeriod / (tPer / 60);                        // pcs/hr
  var headroom      = lineCapPeriod > 0 && isFinite(lineCapPeriod) ? (lineCapPeriod - demand) / lineCapPeriod * 100 : 0;

  // ── same calculation without changeover (for DES comparison gate) ────────
  var minScaleNoCO = Infinity;
  active.forEach(function(s){
    var sc = (s.visitQty > 0) ? s.capPureCT / s.visitQty : Infinity;
    if (sc < minScaleNoCO) minScaleNoCO = sc;
  });
  var lineCapNoCO  = isFinite(minScaleNoCO) ? minScaleNoCO * totalQty : Infinity;

  // ── line balance % ────────────────────────────────────────────────────────
  // Balance % = Σ(effCT_j) / (n_active × max_effCT)
  // Measures how evenly work is spread; low = idle capacity stranded behind bottleneck.
  var maxEffCT = active.reduce(function(m,s){ return Math.max(m, s.effCT); }, 0);
  var sumEffCT = active.reduce(function(t,s){ return t + s.effCT; }, 0);
  var balance  = (maxEffCT > 0 && active.length) ? sumEffCT / (active.length * maxEffCT) * 100 : 0;

  // ── takt time ─────────────────────────────────────────────────────────────
  // Takt = net available time / demand  [min/piece]
  // Uses tPeriod as net available time (gross − breaks handled by caller).
  var takt     = demand > 0 ? tPer / demand : 0;
  var bnEffCT  = bn ? bn.effCT : 0;
  var taktMet  = (takt > 0 && bnEffCT > 0) ? takt >= bnEffCT : null;

  // ── operator count ────────────────────────────────────────────────────────
  var totalOperators = active.reduce(function(t,s){ return t + s.servers; }, 0);

  return {
    stStats:         stStats,
    active:          active,
    bn:              bn,
    takt:            takt,
    taktMet:         taktMet,
    balance:         balance,
    balanceLoss:     100 - balance,
    lineCapPeriod:   lineCapPeriod,
    lineCapHr:       lineCapHr,
    lineCapNoCO:     lineCapNoCO,
    headroom:        headroom,
    totalOperators:  totalOperators,
    totalQty:        totalQty,
    demand:          demand,
    tPer:            tPer,
    lotSize:         lotSize
  };
};
