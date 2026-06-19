// Multi-server station resource: seize/release, FIFO queue, changeover tracking.
FS.createStation = function(proc) {
  var servers = [];
  for (var i = 0; i < proc.servers; i++) {
    servers.push({
      id:            i,
      busy:          false,
      lastType:      null,   // type last processed — drives changeover decision
      busyTime:      0,      // total busy time including changeover (min) this replication
      changeoverTime: 0      // changeover portion of busyTime (min)
    });
  }
  return {
    id:               proc.id,
    name:             proc.name,
    servers:          servers,
    queue:            [],    // waiting entities, FIFO
    completions:      0,
    totalServiceTime: 0,     // pure CT (excluding changeover)
    coMin:  proc.coMin,
    coMode: proc.coMode,
    coMax:  proc.coMax
  };
};

// Find a free server. Returns server index or -1 if all busy.
FS.seizeServer = function(station, entity) {
  for (var i = 0; i < station.servers.length; i++) {
    if (!station.servers[i].busy) {
      station.servers[i].busy = true;
      return i;
    }
  }
  return -1;
};

// Free server, dequeue next waiter. Returns the next entity (or null).
FS.releaseServer = function(station, serverIdx) {
  station.servers[serverIdx].busy = false;
  return station.queue.length > 0 ? station.queue.shift() : null;
};

FS.enqueue = function(station, entity) { station.queue.push(entity); };

// Returns true when a changeover is needed before this entity can run.
FS.isChangeover = function(server, entity) {
  return server.lastType !== null && server.lastType !== entity.type;
};
