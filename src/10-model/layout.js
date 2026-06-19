// Default station coordinates — straight line, 150 units between stations.
// x,y editable in UI (Phase 3). Drag optional, numeric input mandatory (§6).
FS.STATION_LAYOUT = [
  { stationId: 0, x: 100,  y: 300 },  // Grinding
  { stationId: 1, x: 250,  y: 300 },  // Polishing
  { stationId: 2, x: 400,  y: 300 },  // Assembly
  { stationId: 3, x: 550,  y: 300 },  // Enamel-1
  { stationId: 4, x: 700,  y: 300 },  // Enamel-2
  { stationId: 5, x: 850,  y: 300 },  // Tumbling
  { stationId: 6, x: 1000, y: 300 },  // Inspection
];

FS.euclideanDist = function(a, b) {
  var dx = a.x - b.x, dy = a.y - b.y;
  return Math.sqrt(dx*dx + dy*dy);
};

FS.manhattanDist = function(a, b) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
};

// travel_time = distance(from, to) / speed.
// fromId = -1 means entity enters from outside the line → 0 travel to first station.
FS.travelTime = function(fromId, toId, speed, metric) {
  if (fromId < 0) return 0;
  speed  = speed  || FS.TRANSPORT_SPEED;
  metric = metric || 'euclidean';
  var a = FS.STATION_LAYOUT[fromId];
  var b = FS.STATION_LAYOUT[toId];
  if (!a || !b) return 0;
  var d = metric === 'manhattan' ? FS.manhattanDist(a, b) : FS.euclideanDist(a, b);
  return d / speed;
};
