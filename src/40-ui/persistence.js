// persistence.js — JSON scenario save/load and CSV import.
//
// Save: JSON.stringify → Blob → URL.createObjectURL download link.
// Load: FileReader.readAsText → parse → restore state → runAnalytical.
// CSV:  FileReader.readAsText → FS.parseCSV → update FS.state.skus.
//
// All file operations are browser-native (Blob + FileReader) — no fetch(),
// no server, works under file:// protocol.

FS.Persistence = {};

// ── Save current scenario to JSON file ────────────────────────────────────
FS.Persistence.saveJSON = function() {
  var payload = {
    version:   1,
    savedAt:   new Date().toISOString(),
    skus:      FS.state.skus,
    config:    FS.state.config,
    stations:  FS.STATIONS.map(function(st) {
      return { id: st.id, servers: st.servers, coMode: st.coMode };
    })
  };

  var json = JSON.stringify(payload, null, 2);
  var blob = new Blob([json], { type: 'application/json' });
  var url  = URL.createObjectURL(blob);
  var a    = document.createElement('a');
  a.href     = url;
  a.download = 'flowsim-' + new Date().toISOString().slice(0, 10) + '.json';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(function() { URL.revokeObjectURL(url); }, 15000);
  FS.UI.setStatus('Scenario saved — ' + FS.state.skus.length + ' SKUs.');
};

// ── Load scenario from JSON file ──────────────────────────────────────────
FS.Persistence.loadJSON = function(file) {
  if (!file) return;
  var reader = new FileReader();
  reader.onload = function(e) {
    try {
      var data = JSON.parse(e.target.result);
      if (!data.version || !Array.isArray(data.skus)) {
        throw new Error('Unrecognised file format (missing version or skus).');
      }

      // Restore SKUs
      FS.state.skus = data.skus;

      // Restore simulation config (only known keys)
      if (data.config) {
        var k;
        for (k in data.config) {
          if (data.config.hasOwnProperty(k)
              && FS.state.config.hasOwnProperty(k)) {
            FS.state.config[k] = data.config[k];
          }
        }
      }

      // Restore station overrides
      if (Array.isArray(data.stations)) {
        data.stations.forEach(function(ss) {
          var st = FS.STATIONS[ss.id];
          if (!st) return;
          if (ss.servers != null) st.servers = ss.servers;
          if (ss.coMode  != null) st.coMode  = ss.coMode;
        });
      }

      // Sync UI controls to restored state, then re-run analytical pass
      FS.UI.syncControlsFromState();
      FS.UI.renderSKUList();
      FS.state.desResult = null;
      FS.app.runAnalytical();
      FS.UI.setStatus('Loaded ' + file.name
        + ' — ' + FS.state.skus.length + ' SKUs  (savedAt ' + (data.savedAt || '?') + ')');
    } catch (err) {
      FS.UI.setStatus('Load error: ' + err.message);
      console.error('[FS] loadJSON error:', err);
    }
  };
  reader.onerror = function() {
    FS.UI.setStatus('File read error.');
  };
  reader.readAsText(file);
};

// ── Import SKUs from CSV file ─────────────────────────────────────────────
FS.Persistence.importCSV = function(file) {
  if (!file) return;
  var reader = new FileReader();
  reader.onload = function(e) {
    try {
      var skus = FS.parseCSV(e.target.result);
      if (!skus || !skus.length) {
        throw new Error('No valid SKU rows found. Check headers match sample CSV.');
      }

      FS.state.skus = skus;
      FS.state.dataSource = 'manual';

      // Switch radio to Manual so subsequent "sample" re-click works correctly
      var manualR = document.querySelector('input[name="datasrc"][value="manual"]');
      var sampleR = document.querySelector('input[name="datasrc"][value="sample"]');
      if (manualR) manualR.checked = true;
      if (sampleR) sampleR.checked = false;

      FS.state.desResult = null;
      FS.UI.renderSKUList();
      FS.app.runAnalytical();
      FS.UI.setStatus('Imported ' + skus.length + ' SKUs from ' + file.name);
    } catch (err) {
      FS.UI.setStatus('CSV error: ' + err.message);
      console.error('[FS] importCSV error:', err);
    }
  };
  reader.onerror = function() {
    FS.UI.setStatus('File read error.');
  };
  reader.readAsText(file);
};
