// Binary min-heap priority queue ordered by event.time.
FS.PQueue = function() {
  this._h = [];
};

FS.PQueue.prototype.size = function() { return this._h.length; };
FS.PQueue.prototype.peek = function() { return this._h[0]; };

FS.PQueue.prototype.push = function(item) {
  this._h.push(item);
  this._up(this._h.length - 1);
};

FS.PQueue.prototype.pop = function() {
  var h = this._h, top = h[0], last = h.pop();
  if (h.length > 0) { h[0] = last; this._down(0); }
  return top;
};

FS.PQueue.prototype._up = function(i) {
  var h = this._h;
  while (i > 0) {
    var p = (i - 1) >> 1;
    if (h[p].time <= h[i].time) break;
    var tmp = h[p]; h[p] = h[i]; h[i] = tmp;
    i = p;
  }
};

FS.PQueue.prototype._down = function(i) {
  var h = this._h, n = h.length;
  for (;;) {
    var s = i, l = 2*i+1, r = l+1;
    if (l < n && h[l].time < h[s].time) s = l;
    if (r < n && h[r].time < h[s].time) s = r;
    if (s === i) break;
    var tmp = h[s]; h[s] = h[i]; h[i] = tmp;
    i = s;
  }
};
