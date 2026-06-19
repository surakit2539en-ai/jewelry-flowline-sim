// Simulated-time clock backed by a PQueue.
// Returns a clock object; the engine owns one per replication.
FS.createClock = function(pqueue) {
  var _now = 0;
  return {
    now:       function()    { return _now; },
    schedule:  function(evt) { pqueue.push(evt); },
    advance:   function()    {
      var evt = pqueue.pop();
      if (evt !== undefined) _now = evt.time;
      return evt;
    },
    hasEvents: function()    { return pqueue.size() > 0; }
  };
};
