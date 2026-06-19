// Pre-compute routing (station indices where CT > 0) and CT modes at creation time.
FS.createEntity = function(id, sku) {
  var routing = [], ctModes = [];
  sku.cts.forEach(function(ct, stIdx) {
    if (ct > 0) { routing.push(stIdx); ctModes.push(ct); }
  });
  return {
    id:          id,
    skuId:       sku.id,
    type:        sku.type,
    variability: sku.variability,
    routing:     routing,   // station indices in visit order
    ctModes:     ctModes,   // CT mode (min/piece) parallel to routing[]
    routePos:    0,         // index into routing[] of current/next station
    enterTime:   -1,        // set in engine when ARRIVAL fires
    exitTime:    -1,        // set in engine when entity leaves Inspection
    history:     []         // [{stIdx, arriveTime, seizeTime, startTime, finishTime}]
  };
};
