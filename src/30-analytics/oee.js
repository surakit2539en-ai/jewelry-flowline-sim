// OEE per station — analytical (from capacity model) and from DES result.
//
// OEE = Availability × Performance × Quality
//
// Availability: changeover + any planned downtime → availability loss
// Performance:  ideal CT × output / run time (v1 = 1.0, no speed-loss model)
// Quality:      1 − defect_rate  (Inspection is the measured gate)
//
// Changeover modeled as Availability loss so SMED/lot-sizing moves OEE visibly.

FS.computeOEE = function(capResult, stationDefs) {
  return capResult.active.map(function(st) {
    var def  = stationDefs[st.id];
    var A    = st.avail_co;          // Availability (changeover loss only, v1)
    var P    = 1.0;                  // Performance  (no speed-loss in v1)
    var Q    = 1 - (def.defectRate || 0);  // Quality per station

    return {
      id:     st.id,
      name:   st.name,
      A:      A,
      P:      P,
      Q:      Q,
      oee:    A * P * Q,
      coLossPct: (1 - A) * 100,
      defectPct: (1 - Q) * 100
    };
  });
};

// OEE from a completed DES replication result.
// Availability = (server_busy_time − changeover_time) / (servers × tSim)
// Performance  = completions × ctMean / server_run_time  (run_time = busy − co)
// Quality      = 1 (defect model added in Phase 3+)
FS.computeOEEfromDES = function(engineResult, capResult) {
  var tSim = engineResult.tSim;
  return engineResult.stations.map(function(st) {
    var cap  = capResult.active.filter(function(s){ return s.id === st.id; })[0];
    if (!cap) return null;

    var totalBusy  = st.servers.reduce(function(t,sv){ return t + sv.busyTime; }, 0);
    var totalCO    = st.servers.reduce(function(t,sv){ return t + sv.changeoverTime; }, 0);
    var runTime    = totalBusy - totalCO;
    var capacity   = st.servers.length * tSim;

    var A  = capacity > 0 ? Math.min(1, (capacity - totalCO) / capacity) : 1;
    var P  = (runTime > 0 && cap.ctMean > 0)
             ? Math.min(1, st.completions * cap.ctMean / runTime)
             : 1;
    var Q  = 1;  // defect model: Phase 3+

    return {
      id:        st.id,
      name:      st.name,
      A:         A,
      P:         P,
      Q:         Q,
      oee:       A * P * Q,
      coLossPct: (1 - A) * 100,
      utilDES:   capacity > 0 ? totalBusy / capacity * 100 : 0
    };
  });
};
