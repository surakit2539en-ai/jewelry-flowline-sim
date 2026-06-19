// Discrete-event simulation engine — one replication.
//
// Event types:
//   ARRIVAL    entity enters system; routes to first station
//   TRAVEL_END entity reaches a station after in-transit travel
//   SERVICE_END entity finishes service; server released; entity routes onward
//
// Changeover (type-switch) is folded into service duration:
//   total_duration = changeover_time (if type differs) + sampled_CT
// Both count as server busy time (→ Availability loss in OEE, Phase 2).
//
// Returns: { completedEntities, allEntities, stations, tSim }

FS.runEngine = function(skus, config) {
  var seed          = config.seed          || 42;
  var tSim          = config.tSim          || FS.SIM_PERIOD;
  var dist          = config.dist          || 'triangular';
  var transportSpeed= config.transportSpeed|| FS.TRANSPORT_SPEED;
  var distMetric    = config.distMetric    || 'euclidean';

  var rng     = FS.mulberry32(seed);
  var pq      = new FS.PQueue();
  var clock   = FS.createClock(pq);
  var stations= FS.STATIONS.map(function(p) { return FS.createStation(p); });

  var completedEntities = [];
  var allEntities       = [];   // every entity that arrived (set in ARRIVAL handler)
  var entityId          = 0;

  // Schedule uniform arrivals for each SKU over [0, tSim).
  skus.forEach(function(sku) {
    var n = sku.weeklyQty;
    if (n <= 0) return;
    var interval = tSim / n;
    for (var k = 0; k < n; k++) {
      var t = interval * k;
      var entity = FS.createEntity(entityId++, sku);
      // enterTime set on ARRIVAL fire — entities past tSim never fire
      clock.schedule({ time: t, type: 'ARRIVAL', entity: entity });
    }
  });

  // ── inner helpers (closures capture rng, stations, clock, tSim) ───────────

  function startService(entity, stationId, serverIdx, now) {
    var station  = stations[stationId];
    var sv       = station.servers[serverIdx];
    var routePos = entity.routePos;
    var ctMode   = entity.ctModes[routePos];

    var coDur = 0;
    if (!config.noChangeover && FS.isChangeover(sv, entity)) {
      coDur = FS.triangular(rng, station.coMin, station.coMode, station.coMax);
      sv.changeoverTime += coDur;
    }
    var serviceDur = FS.sampleCT(rng, ctMode, entity.variability, dist);
    var totalDur   = coDur + serviceDur;

    sv.busyTime       += totalDur;
    sv.lastType        = entity.type;
    station.totalServiceTime += serviceDur;

    var arriveAt = entity._pendingArriveTime !== undefined ? entity._pendingArriveTime : now;
    entity.history.push({
      stIdx:       stationId,
      arriveTime:  arriveAt,
      seizeTime:   now,
      startTime:   now + coDur,
      finishTime:  now + totalDur
    });
    delete entity._pendingArriveTime;

    clock.schedule({
      time:      now + totalDur,
      type:      'SERVICE_END',
      entity:    entity,
      stationId: stationId,
      serverIdx: serverIdx
    });
  }

  function routeNext(entity, now) {
    entity.routePos++;
    if (entity.routePos >= entity.routing.length) {
      entity.exitTime = now;
      completedEntities.push(entity);
      return;
    }
    var prevId = entity.routing[entity.routePos - 1];
    var nextId = entity.routing[entity.routePos];
    var tt = FS.travelTime(prevId, nextId, transportSpeed, distMetric);
    var arriveAt = now + tt;
    entity._pendingArriveTime = arriveAt;
    clock.schedule({ time: arriveAt, type: 'TRAVEL_END', entity: entity, stationId: nextId });
  }

  // ── main event loop ────────────────────────────────────────────────────────

  while (clock.hasEvents()) {
    var evt = clock.advance();
    if (evt.time > tSim) break;
    var now = evt.time;

    if (evt.type === 'ARRIVAL') {
      var entity = evt.entity;
      entity.enterTime = now;
      allEntities.push(entity);

      if (entity.routing.length === 0) {
        // SKU with all-zero CTs — exits immediately (shouldn't appear in valid data)
        entity.exitTime = now;
        completedEntities.push(entity);
        continue;
      }
      // Route to first station — no travel from outside line
      entity.routePos = 0;
      entity._pendingArriveTime = now;
      clock.schedule({ time: now, type: 'TRAVEL_END', entity: entity, stationId: entity.routing[0] });
    }

    else if (evt.type === 'TRAVEL_END') {
      var entity    = evt.entity;
      var stationId = evt.stationId;
      var station   = stations[stationId];
      var serverIdx = FS.seizeServer(station, entity);
      if (serverIdx >= 0) {
        startService(entity, stationId, serverIdx, now);
      } else {
        entity._pendingArriveTime = now;
        FS.enqueue(station, entity);
      }
    }

    else if (evt.type === 'SERVICE_END') {
      var entity    = evt.entity;
      var stationId = evt.stationId;
      var serverIdx = evt.serverIdx;
      var station   = stations[stationId];
      station.completions++;

      var nextWaiter = FS.releaseServer(station, serverIdx);
      if (nextWaiter) startService(nextWaiter, stationId, serverIdx, now);

      routeNext(entity, now);
    }
  }

  return {
    completedEntities: completedEntities,
    allEntities:       allEntities,
    stations:          stations,
    tSim:              tSim
  };
};
