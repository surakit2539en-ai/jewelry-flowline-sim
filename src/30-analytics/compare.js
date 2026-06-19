// Mixed vs Dedicated analytical comparison.
//
// Mixed:     all 5 types share one 7-station line.
// Dedicated: auto-size parallel line copies per product type (or type-group).
//
// Honest framing (§5): dedicated cuts changeover loss but strands utilisation
// and kills flexibility; mixed maximises utilisation but pays changeover and
// longer lead time. Show the trade — don't pick a winner unless the numbers do.

FS.computeDedicatedLines = function(skus, stationDefs, config) {
  config = config || {};
  var tPer    = config.tPeriod || FS.SIM_PERIOD;
  var lotSize = config.lotSize || 50;

  var lines = [];

  FS.PRODUCT_TYPES.forEach(function(type) {
    var typeSKUs = skus.filter(function(s){ return s.type === type; });
    if (!typeSKUs.length) return;

    var typeQty = typeSKUs.reduce(function(t,s){ return t+s.weeklyQty; }, 0);

    // Stations visited by this type
    var activeStIds = [];
    stationDefs.forEach(function(st) {
      if (typeSKUs.some(function(s){ return s.cts[st.id] > 0; })) activeStIds.push(st.id);
    });

    // Load per station (for this type only)
    var stStats = stationDefs.map(function(st) {
      var ctLoad = typeSKUs.reduce(function(t,s){ return t + s.weeklyQty * s.cts[st.id]; }, 0);
      var visitQty = typeSKUs.reduce(function(t,s){ return t + (s.cts[st.id] > 0 ? s.weeklyQty : 0); }, 0);
      if (!visitQty) return null;
      var ctMean = ctLoad / visitQty;
      // Dedicated line → nTypes=1 → zero changeover
      var utilPureCT = ctLoad / (st.servers * tPer);
      return {
        id: st.id, name: st.name, servers: st.servers,
        ctMean: ctMean, ctLoad: ctLoad, visitQty: visitQty,
        utilPureCT: utilPureCT
      };
    }).filter(Boolean);

    var maxUtil = stStats.reduce(function(m,s){ return Math.max(m, s.utilPureCT); }, 0);
    var bnSt    = stStats.reduce(function(b,s){ return s.utilPureCT > (b ? b.utilPureCT : -1) ? s : b; }, null);

    // Copies needed = ceil(maxUtil) — minimum integer copies before bottleneck overloads
    var copies = maxUtil > 0 ? Math.ceil(maxUtil) : 1;
    // Utilisation of each copy after scaling
    var utilPerCopy = copies > 0 ? maxUtil / copies : 0;

    // Lead time estimate (touch time only, no queue since dedicated ρ < 1):
    // touch_time = Σ ctMean_j for visited stations
    var touchTimeMin = stStats.reduce(function(t,s){ return t + s.ctMean; }, 0);
    // Add travel between consecutive visited stations
    var travelMin = 0;
    for (var k = 1; k < activeStIds.length; k++) {
      travelMin += FS.travelTime(activeStIds[k-1], activeStIds[k]);
    }
    var leadTimeMin = touchTimeMin + travelMin;

    // Cost per piece (direct labor, no changeover)
    var totalOps = activeStIds.reduce(function(t,id){ return t + stationDefs[id].servers; }, 0);
    var blendedCT = typeSKUs.reduce(function(t,s){
      return t + s.weeklyQty * activeStIds.reduce(function(a,id){ return a + s.cts[id]; }, 0);
    }, 0) / typeQty;
    var costPerPc = blendedCT / 60 * FS.LABOR_RATE_THB_HR;

    lines.push({
      type:        type,
      weeklyQty:   typeQty,
      copies:      copies,
      utilPerCopy: utilPerCopy,
      maxUtil:     maxUtil,
      bnStation:   bnSt ? bnSt.name : '—',
      touchTimeMin:touchTimeMin,
      travelMin:   travelMin,
      leadTimeMin: leadTimeMin,
      totalOps:    totalOps * copies,  // operators across all copies
      costPerPc:   costPerPc,
      coLoss:      0,   // dedicated = zero changeover by construction
      stStats:     stStats
    });
  });

  var totalCopies = lines.reduce(function(t,l){ return t+l.copies; }, 0);
  var totalOps    = lines.reduce(function(t,l){ return t+l.totalOps; }, 0);
  var maxLT       = lines.reduce(function(m,l){ return Math.max(m,l.leadTimeMin); }, 0);
  var blendedCost = (function() {
    var qty=0, cost=0;
    lines.forEach(function(l){ qty+=l.weeklyQty; cost+=l.weeklyQty*l.costPerPc; });
    return qty>0 ? cost/qty : 0;
  })();

  return { lines: lines, totalCopies: totalCopies, totalOps: totalOps, maxLT: maxLT, blendedCost: blendedCost };
};

// Side-by-side summary for mixed vs dedicated.
FS.compareScenarios = function(mixedCap, mixedCost, dedicatedResult) {
  var mixedLT = mixedCap.active.reduce(function(t,s){ return t + s.effCT; }, 0)
              + (mixedCap.active.length - 1) * FS.travelTime(0, 1); // rough: adjacent travel

  return {
    mixed: {
      lines:      1,
      operators:  mixedCap.totalOperators,
      bnStation:  mixedCap.bn ? mixedCap.bn.name : '—',
      bnUtil:     mixedCap.bn ? mixedCap.bn.utilWithCO * 100 : 0,
      coLossPct:  mixedCap.bn ? (1 - mixedCap.bn.avail_co) * 100 : 0,
      throughput: mixedCap.lineCapPeriod,  // pcs/period
      leadTimeMin:mixedLT,
      costPerPc:  mixedCost.blendedCostTHB
    },
    dedicated: {
      lines:      dedicatedResult.totalCopies,
      operators:  dedicatedResult.totalOps,
      bnStation:  '—',   // no single bottleneck across dedicated lines
      bnUtil:     dedicatedResult.lines.reduce(function(m,l){ return Math.max(m,l.utilPerCopy*100); }, 0),
      coLossPct:  0,     // dedicated = zero changeover
      throughput: null,  // each line is independent; not a single metric
      leadTimeMin:dedicatedResult.maxLT,
      costPerPc:  dedicatedResult.blendedCost
    }
  };
};
