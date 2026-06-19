// Mulberry32 seeded PRNG — same seed → identical sequence on every platform.
FS.mulberry32 = function(seed) {
  var s = seed >>> 0;
  return function() {
    s = (s + 0x6D2B79F5) >>> 0;
    var t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

// Triangular distribution — natural for hand/assembly CTs (optimistic/typical/pessimistic).
FS.triangular = function(rng, lo, mode, hi) {
  var u = rng();
  var fc = (mode - lo) / (hi - lo);
  if (u < fc) return lo + Math.sqrt(u * (hi - lo) * (mode - lo));
  return hi - Math.sqrt((1 - u) * (hi - lo) * (hi - mode));
};

// Truncated normal (Box-Muller, truncated at 0) — for right-skewed alternatives.
FS.normalPositive = function(rng, mean, sd) {
  var v;
  do {
    var u1 = rng(), u2 = rng();
    v = mean + sd * Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  } while (v <= 0);
  return v;
};

// Lognormal — for right-skewed enamel hand work in advanced settings.
FS.lognormal = function(rng, mean, sd) {
  var sigma2 = Math.log(1 + (sd / mean) * (sd / mean));
  var mu = Math.log(mean) - sigma2 / 2;
  var sigma = Math.sqrt(sigma2);
  var u1 = rng(), u2 = rng();
  var z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  return Math.exp(mu + sigma * z);
};

// ct_variability → triangular spread as ±fraction of mode.
FS.CT_VARIABILITY = { low: 0.10, med: 0.20, high: 0.35 };

// Sample one CT from mode + variability level. dist = 'triangular'|'normal'|'lognormal'.
FS.sampleCT = function(rng, mode, variability, dist) {
  dist = dist || 'triangular';
  var spread = FS.CT_VARIABILITY[variability] || FS.CT_VARIABILITY.med;
  var lo = Math.max(0.001, mode * (1 - spread));
  var hi = mode * (1 + spread);
  if (dist === 'normal')    return FS.normalPositive(rng, mode, mode * spread / 3);
  if (dist === 'lognormal') return FS.lognormal(rng, mode, mode * spread / 3);
  return FS.triangular(rng, lo, mode, hi);
};

// Changeover time sampler — default Triangular(2, 5, 10) min.
FS.sampleChangeover = function(rng, lo, mode, hi) {
  lo   = lo   !== undefined ? lo   : 2;
  mode = mode !== undefined ? mode : 5;
  hi   = hi   !== undefined ? hi   : 10;
  return FS.triangular(rng, lo, mode, hi);
};
