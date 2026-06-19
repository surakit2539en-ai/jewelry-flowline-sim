// layout-canvas.js — 2D animated entity flow on SVG canvas.
//
// Shows ONE representative DES replication playing back in real time.
// Entities = colored dots by product type, flowing station → station.
// Queue = stacked dots above station. Service = dot at station center.
// Travel = dot lerping between station positions.
//
// Playback speeds: 1× = 2 sim-min/ms, 4× = 8, 16× = 32.
// One work-week (2550 min) completes in ~21s / 5s / 1.3s.

FS.LayoutCanvas = {};

// ── Product type → brand chart color ──────────────────────────────────────
FS.LayoutCanvas.TYPE_COLORS = {
  ring:      '#58A7AF',   // teal
  charm:     '#F97C89',   // coral
  bracelet:  '#FEAD77',   // orange
  necklace:  '#9EB356',   // green
  chain:     '#635C8A'    // purple
};

FS.LayoutCanvas._typeColor = function(type) {
  return FS.LayoutCanvas.TYPE_COLORS[type] || '#B7B8B9';
};

// ── State ─────────────────────────────────────────────────────────────────
FS.LayoutCanvas._host       = null;   // DOM element
FS.LayoutCanvas._svgEl      = null;   // <svg> element
FS.LayoutCanvas._entitiesEl = null;   // <g> for entity dots (updated each frame)
FS.LayoutCanvas._data       = null;   // { allEntities, tSim }
FS.LayoutCanvas._simTime    = 0;
FS.LayoutCanvas._lastWall   = null;
FS.LayoutCanvas._paused     = true;
FS.LayoutCanvas._speed      = 2;     // sim-min per wall-ms (1× default)
FS.LayoutCanvas._rafId      = null;

// ── Viewbox geometry ──────────────────────────────────────────────────────
// Station layout: x=100–1000, y=300 (from layout.js).
// Viewbox shows y from 80 to 370 (290 units tall).
FS.LayoutCanvas.VB = { x: 0, y: 80, w: 1100, h: 290 };

// ── Initialise the static SVG structure ──────────────────────────────────
FS.LayoutCanvas.init = function(hostEl) {
  if (!hostEl) return;
  FS.LayoutCanvas._host = hostEl;

  var vb = FS.LayoutCanvas.VB;
  var vbStr = vb.x + ' ' + vb.y + ' ' + vb.w + ' ' + vb.h;

  var parts = [];
  parts.push('<svg id="anim-svg" viewBox="' + vbStr + '" preserveAspectRatio="xMidYMid meet"'
    + ' xmlns="http://www.w3.org/2000/svg" style="width:100%;display:block">');

  // ── Background ────────────────────────────────────────────────────────
  parts.push('<rect x="' + vb.x + '" y="' + vb.y + '" width="' + vb.w + '" height="' + vb.h
    + '" fill="white"/>');

  // ── Station connection line (backbone) ────────────────────────────────
  var fx = FS.STATION_LAYOUT[0].x;
  var lx = FS.STATION_LAYOUT[FS.STATION_LAYOUT.length - 1].x;
  parts.push('<line x1="' + fx + '" y1="300" x2="' + lx + '" y2="300"'
    + ' stroke="#EBEBEB" stroke-width="3"/>');

  // ── Station icons (inline SVG content) ────────────────────────────────
  FS.STATIONS.forEach(function(st) {
    var lay = FS.STATION_LAYOUT[st.id];
    var iconFull = FS.STATION_ICON(st.id, '#333333');
    // Strip outer <svg> wrapper to embed inner content in parent SVG
    var inner = iconFull.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');

    // Station background box
    parts.push('<rect x="' + (lay.x - 22) + '" y="' + (lay.y - 22)
      + '" width="44" height="44" rx="5" fill="white" stroke="#EBEBEB" stroke-width="1"/>');

    // Icon group translated to station position
    parts.push('<g transform="translate(' + (lay.x - 18) + ',' + (lay.y - 18) + ')" opacity="0.7">'
      + inner + '</g>');

    // Station name
    parts.push('<text x="' + lay.x + '" y="' + (lay.y + 36)
      + '" text-anchor="middle" font-size="10" font-family="inherit" fill="#888">'
      + escHTML(st.name) + '</text>');
  });

  // ── Entity group (updated each frame via innerHTML) ───────────────────
  parts.push('<g id="anim-entities"></g>');

  // ── Legend ────────────────────────────────────────────────────────────
  var lx0 = 15, ly = 92;
  parts.push('<text x="' + lx0 + '" y="' + ly
    + '" font-size="9" font-family="inherit" fill="#B7B8B9" font-weight="600"'
    + ' letter-spacing="0.06em" text-transform="uppercase">Entity type:</text>');
  var types = Object.keys(FS.LayoutCanvas.TYPE_COLORS);
  types.forEach(function(t, i) {
    var lxi = lx0 + 82 + i * 80;
    parts.push('<circle cx="' + lxi + '" cy="' + (ly - 3) + '" r="4.5" fill="'
      + FS.LayoutCanvas.TYPE_COLORS[t] + '"/>');
    parts.push('<text x="' + (lxi + 8) + '" y="' + ly
      + '" font-size="9" font-family="inherit" fill="#888">' + escHTML(t) + '</text>');
  });

  // ── Time display ──────────────────────────────────────────────────────
  parts.push('<text id="anim-time-label" x="' + (vb.x + vb.w - 10) + '" y="' + (vb.y + vb.h - 6)
    + '" text-anchor="end" font-size="10" font-family="inherit" fill="#B7B8B9">t = 0 min</text>');

  parts.push('</svg>');
  hostEl.innerHTML = parts.join('');

  FS.LayoutCanvas._svgEl      = document.getElementById('anim-svg');
  FS.LayoutCanvas._entitiesEl = document.getElementById('anim-entities');
};

// ── Load engine result and optionally start playback ─────────────────────
FS.LayoutCanvas.loadResult = function(engineResult) {
  FS.LayoutCanvas._data     = engineResult;
  FS.LayoutCanvas._simTime  = 0;
  FS.LayoutCanvas._lastWall = null;
  FS.LayoutCanvas._paused   = true;
  FS.LayoutCanvas._renderFrame(0);
  FS.LayoutCanvas._syncPlayBtn();
};

FS.LayoutCanvas.loadAndPlay = function(engineResult) {
  FS.LayoutCanvas.loadResult(engineResult);
  FS.LayoutCanvas.play();
};

// ── Playback controls ─────────────────────────────────────────────────────
FS.LayoutCanvas.play = function() {
  if (!FS.LayoutCanvas._data) return;
  FS.LayoutCanvas._paused = false;
  FS.LayoutCanvas._lastWall = null;
  FS.LayoutCanvas._syncPlayBtn();
  if (!FS.LayoutCanvas._rafId) {
    FS.LayoutCanvas._rafId = requestAnimationFrame(FS.LayoutCanvas._animate);
  }
};

FS.LayoutCanvas.pause = function() {
  FS.LayoutCanvas._paused = true;
  FS.LayoutCanvas._syncPlayBtn();
};

FS.LayoutCanvas.togglePlay = function() {
  if (FS.LayoutCanvas._paused) FS.LayoutCanvas.play();
  else FS.LayoutCanvas.pause();
};

FS.LayoutCanvas.reset = function() {
  FS.LayoutCanvas._paused  = true;
  FS.LayoutCanvas._simTime = 0;
  FS.LayoutCanvas._lastWall = null;
  FS.LayoutCanvas._syncPlayBtn();
  FS.LayoutCanvas._renderFrame(0);
};

FS.LayoutCanvas.setSpeed = function(simMinPerMs) {
  FS.LayoutCanvas._speed = simMinPerMs;
  // Highlight the active speed button
  document.querySelectorAll('.anim-speed').forEach(function(btn) {
    var active = (+btn.dataset.speed === simMinPerMs);
    btn.classList.toggle('active', active);
    btn.style.fontWeight = active ? '700' : '400';
    btn.style.borderColor = active ? '#000' : '';
  });
};

FS.LayoutCanvas._syncPlayBtn = function() {
  var btn = document.getElementById('anim-play');
  if (!btn) return;
  btn.textContent = FS.LayoutCanvas._paused ? '▶ Play' : '⏸ Pause';
};

// ── Animation loop ────────────────────────────────────────────────────────
FS.LayoutCanvas._animate = function(wallTs) {
  FS.LayoutCanvas._rafId = null;
  if (FS.LayoutCanvas._paused || !FS.LayoutCanvas._data) return;

  if (FS.LayoutCanvas._lastWall !== null) {
    var dt = wallTs - FS.LayoutCanvas._lastWall;
    FS.LayoutCanvas._simTime += dt * FS.LayoutCanvas._speed;
  }
  FS.LayoutCanvas._lastWall = wallTs;

  var tMax = FS.LayoutCanvas._data.tSim;
  if (FS.LayoutCanvas._simTime >= tMax) {
    FS.LayoutCanvas._simTime = tMax;
    FS.LayoutCanvas._renderFrame(tMax);
    FS.LayoutCanvas._paused = true;
    FS.LayoutCanvas._syncPlayBtn();
    return;
  }

  FS.LayoutCanvas._renderFrame(FS.LayoutCanvas._simTime);
  FS.LayoutCanvas._rafId = requestAnimationFrame(FS.LayoutCanvas._animate);
};

// ── Render one frame at simulated time t ──────────────────────────────────
FS.LayoutCanvas._renderFrame = function(t) {
  if (!FS.LayoutCanvas._entitiesEl || !FS.LayoutCanvas._data) return;

  var allEntities = FS.LayoutCanvas._data.allEntities;
  var parts = [];

  // Compute entity states at time t
  var queuesByStation = {};   // stIdx → [{type, arriveTime}]
  var serviceList = [];       // [{type, x, y}]
  var travelList = [];        // [{type, x, y}]

  var i, j, h, cur, next, lay, fromLay, toLay, prog, dur;

  for (i = 0; i < allEntities.length; i++) {
    var entity = allEntities[i];
    if (entity.enterTime < 0 || entity.enterTime > t) continue;
    if (entity.exitTime >= 0 && entity.exitTime < t) continue;

    h = entity.history;
    var placed = false;

    for (j = 0; j < h.length; j++) {
      cur = h[j];

      // At this station (queue or service)
      if (t >= cur.arriveTime && t <= cur.finishTime) {
        if (t < cur.seizeTime) {
          // In queue
          if (!queuesByStation[cur.stIdx]) queuesByStation[cur.stIdx] = [];
          queuesByStation[cur.stIdx].push({ type: entity.type, arriveTime: cur.arriveTime });
        } else {
          // In service
          lay = FS.STATION_LAYOUT[cur.stIdx];
          serviceList.push({ type: entity.type, x: lay.x, y: lay.y });
        }
        placed = true;
        break;
      }

      // In transit to next station
      if (j < h.length - 1) {
        next = h[j + 1];
        if (t > cur.finishTime && t < next.arriveTime) {
          fromLay = FS.STATION_LAYOUT[cur.stIdx];
          toLay   = FS.STATION_LAYOUT[next.stIdx];
          dur     = next.arriveTime - cur.finishTime;
          prog    = dur > 0 ? (t - cur.finishTime) / dur : 1;
          travelList.push({
            type: entity.type,
            x: fromLay.x + (toLay.x - fromLay.x) * prog,
            y: fromLay.y + (toLay.y - fromLay.y) * prog
          });
          placed = true;
          break;
        }
      }
    }
    // If not placed: entity entered but hasn't reached history[0] yet (same time)
    // or is in a gap at the end — skip rendering
  }

  // ── Draw queue dots ─────────────────────────────────────────────────────
  var stKey;
  for (stKey in queuesByStation) {
    if (!queuesByStation.hasOwnProperty(stKey)) continue;
    lay = FS.STATION_LAYOUT[+stKey];
    var queue = queuesByStation[stKey];
    // Sort by arriveTime (FIFO: earlier = lower slot = closer to station)
    queue.sort(function(a, b) { return a.arriveTime - b.arriveTime; });
    var maxShow = 16;
    for (var k = 0; k < Math.min(queue.length, maxShow); k++) {
      var col = k % 2;
      var row = Math.floor(k / 2);
      var qx  = lay.x + (col === 0 ? -8 : 8);
      var qy  = lay.y - 38 - row * 13;
      parts.push('<circle cx="' + qx + '" cy="' + qy.toFixed(0)
        + '" r="4.5" fill="' + FS.LayoutCanvas._typeColor(queue[k].type) + '" opacity="0.75"/>');
    }
    if (queue.length > maxShow) {
      var overflowY = lay.y - 38 - Math.ceil(maxShow / 2) * 13 - 8;
      parts.push('<text x="' + lay.x + '" y="' + overflowY
        + '" text-anchor="middle" font-size="9" font-family="inherit" fill="#B7B8B9">+'
        + (queue.length - maxShow) + '</text>');
    }
  }

  // ── Draw service dots (at station, with white border) ───────────────────
  for (i = 0; i < serviceList.length; i++) {
    var sv = serviceList[i];
    parts.push('<circle cx="' + sv.x + '" cy="' + sv.y
      + '" r="5.5" fill="' + FS.LayoutCanvas._typeColor(sv.type)
      + '" stroke="white" stroke-width="1.5" opacity="0.95"/>');
  }

  // ── Draw travel dots ────────────────────────────────────────────────────
  for (i = 0; i < travelList.length; i++) {
    var tv = travelList[i];
    parts.push('<circle cx="' + tv.x.toFixed(1) + '" cy="' + tv.y.toFixed(1)
      + '" r="4" fill="' + FS.LayoutCanvas._typeColor(tv.type) + '" opacity="0.8"/>');
  }

  FS.LayoutCanvas._entitiesEl.innerHTML = parts.join('');

  // ── Update time display ────────────────────────────────────────────────
  var timeLabel = document.getElementById('anim-time-label');
  if (timeLabel) {
    var day  = Math.floor(t / 510) + 1;
    var dayMin = t % 510;
    var hh   = Math.floor(dayMin / 60 + 8);  // shift starts at 08:00
    var mm   = Math.floor(dayMin % 60);
    timeLabel.textContent = 'Day ' + day + '  '
      + String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0')
      + '  (t=' + t.toFixed(0) + ' min)';
  }

  // ── Progress bar ──────────────────────────────────────────────────────
  var tMax = FS.LayoutCanvas._data ? FS.LayoutCanvas._data.tSim : FS.SIM_PERIOD;
  var progEl = document.getElementById('anim-progress');
  if (progEl) {
    progEl.style.width = Math.min(100, t / tMax * 100).toFixed(1) + '%';
  }
};
