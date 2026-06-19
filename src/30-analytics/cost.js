// Cost per piece — direct labor only (v1).
//
// Labor cost/pc = (Σ station_CT_min / 60) × laborRate THB/hr
//
// Rate: 168 THB/hr universal (all stations, all operators).
// v1 = direct labor only. Overhead/material excluded — label clearly.
// Changeover/idle allocation is a separate toggleable line (§5).

FS.LABOR_RATE_THB_HR = 168;

FS.computeCostPerPiece = function(skus, stationDefs, config) {
  config = config || {};
  var rate             = config.laborRate || FS.LABOR_RATE_THB_HR;
  var includeChangeover= config.includeChangeover !== false ? false : true; // off by default in v1
  var capResult        = config.capResult || null;

  // ── per-product-type cost ─────────────────────────────────────────────────
  var byType = {};
  FS.PRODUCT_TYPES.forEach(function(type) {
    var typeSKUs = skus.filter(function(s){ return s.type === type; });
    if (!typeSKUs.length) return;

    // Demand-weighted mean CT per type across its SKUs
    var totalQty = typeSKUs.reduce(function(t,s){ return t+s.weeklyQty; }, 0);
    var sumCT    = typeSKUs.reduce(function(t,s){
      return t + s.weeklyQty * s.cts.reduce(function(a,c){ return a+c; }, 0);
    }, 0);
    var touchTime= totalQty > 0 ? sumCT / totalQty : 0;  // min/piece (all stations summed)

    // Operators touching this type = servers at stations it visits
    var opsForType = stationDefs.reduce(function(ops, st) {
      var visiting = typeSKUs.some(function(s){ return s.cts[st.id] > 0; });
      return visiting ? ops + st.servers : ops;
    }, 0);

    byType[type] = {
      touchTimeMin:  touchTime,
      directLaborCost: touchTime / 60 * rate,
      operators:     opsForType
    };
  });

  // ── overall blended cost per piece ───────────────────────────────────────
  var totalQty    = skus.reduce(function(t,s){ return t+s.weeklyQty; }, 0);
  var totalQtyWgt = skus.reduce(function(t,s){
    return t + s.weeklyQty * s.cts.reduce(function(a,c){ return a+c; }, 0);
  }, 0);
  var blendedTouchTime = totalQty > 0 ? totalQtyWgt / totalQty : 0;
  var blendedCost      = blendedTouchTime / 60 * rate;

  // ── operator shift cost ───────────────────────────────────────────────────
  var totalOps   = stationDefs.reduce(function(t,s){ return t+s.servers; }, 0);
  var shiftHr    = FS.SHIFT_MIN / 60;
  var shiftCost  = totalOps * rate * shiftHr;

  // ── changeover cost (toggleable, NOT included in base cost) ──────────────
  var coCostPerPc = null;
  if (capResult && capResult.bn) {
    var totalCoMins = capResult.active.reduce(function(t,s){ return t+s.coLossMin; }, 0);
    // Apportion changeover cost by active station count
    coCostPerPc = totalQty > 0 ? (totalCoMins / 60 * rate) / totalQty : 0;
  }

  return {
    blendedTouchTimeMin: blendedTouchTime,
    blendedCostTHB:      blendedCost,
    byType:              byType,
    totalOperators:      totalOps,
    shiftCostTHB:        shiftCost,
    shiftHr:             shiftHr,
    laborRateTHB:        rate,
    coCostPerPcTHB:      coCostPerPc,   // null until capResult provided
    note:                'v1 direct labor only — overhead/material excluded'
  };
};
