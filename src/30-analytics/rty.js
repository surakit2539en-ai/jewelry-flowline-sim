// RTY — Rolled Throughput Yield.
//
// RTY = Π (1 − defect_rate_i)  over all stations in the routing
//
// Meaning: probability a piece passes every step first time, without rework.
// Distinguishes from final yield (which hides rework cost and lead-time inflation).
// Inspection is the measured gate; per-station defect rates are DES inputs.

FS.computeRTY = function(stationDefs, skus) {
  // ── overall RTY (full 7-station route, for reference) ────────────────────
  var overallRTY = stationDefs.reduce(function(rty, st) {
    return rty * (1 - (st.defectRate || 0));
  }, 1);

  // ── per-product-type RTY (respects skip routing) ──────────────────────────
  var typeRTY = {};
  FS.PRODUCT_TYPES.forEach(function(type) {
    var typeSKUs = skus.filter(function(s){ return s.type === type; });
    if (!typeSKUs.length) return;
    // Use first SKU's routing as representative; all of same type share archetype
    var rep = typeSKUs[0];
    typeRTY[type] = rep.cts.reduce(function(rty, ct, i) {
      if (ct <= 0) return rty;                   // station skipped
      return rty * (1 - (stationDefs[i].defectRate || 0));
    }, 1);
  });

  // ── per-station first-pass yield ─────────────────────────────────────────
  var stationYields = stationDefs.map(function(st) {
    return { id: st.id, name: st.name, yield: 1 - (st.defectRate || 0), defectRate: st.defectRate || 0 };
  });

  return {
    overall:       overallRTY,
    byType:        typeRTY,
    stationYields: stationYields,
    defectPct:     (1 - overallRTY) * 100   // hidden factory %
  };
};
