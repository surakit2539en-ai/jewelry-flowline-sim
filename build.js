// build.js — zero-dep Node concat builder.
// Walks src/ in sorted path order, concatenates all .js files (excluding 50-style/),
// reads style.css, and emits dist/jewelry-flowline-sim.html.
// No npm required — pure Node fs.
'use strict';
var fs   = require('fs');
var path = require('path');

var ROOT    = __dirname;
var srcDir  = path.join(ROOT, 'src');
var distDir = path.join(ROOT, 'dist');

// Recursively walk a directory, returning files in sorted path order.
function walkDir(dir) {
  var entries = fs.readdirSync(dir).sort();
  var files = [];
  for (var i = 0; i < entries.length; i++) {
    var full = path.join(dir, entries[i]);
    if (fs.statSync(full).isDirectory()) {
      var sub = walkDir(full);
      for (var j = 0; j < sub.length; j++) files.push(sub[j]);
    } else if (entries[i].endsWith('.js')) {
      files.push(full);
    }
  }
  return files;
}

var allJs = walkDir(srcDir).filter(function(f) {
  return f.indexOf('50-style') === -1;
});

var cssPath = path.join(srcDir, '50-style', 'style.css');
var css = fs.readFileSync(cssPath, 'utf8');

var jsCode = allJs.map(function(f) {
  var rel = path.relative(ROOT, f);
  return '/* === ' + rel + ' === */\n' + fs.readFileSync(f, 'utf8');
}).join('\n\n');

var html = '<!DOCTYPE html>\n'
  + '<html lang="en">\n'
  + '<head>\n'
  + '<meta charset="utf-8">\n'
  + '<meta name="viewport" content="width=device-width,initial-scale=1">\n'
  + '<title>Flowline Simulator · jewelry manufacturing</title>\n'
  + '<style>\n' + css + '\n</style>\n'
  + '</head>\n'
  + '<body>\n'
  + '<header id="hdr">\n'
  + '  <div class="brand"><span class="brand-dot"></span>Flowline Simulator<span class="brand-sub"> · jewelry manufacturing</span></div>\n'
  + '  <div class="hdr-actions">\n'
  + '    <span id="status-text" class="status-text">Ready</span>\n'
  + '    <button id="btn-import-csv" class="btn-secondary btn-sm" title="Import SKU list from CSV">Import CSV</button>\n'
  + '    <button id="btn-load-json"  class="btn-secondary btn-sm" title="Load saved scenario JSON">Load JSON</button>\n'
  + '    <button id="btn-save-json"  class="btn-secondary btn-sm" title="Save current scenario to JSON">Save JSON</button>\n'
  + '    <button id="btn-reset" class="btn-secondary">Reset</button>\n'
  + '    <button id="btn-run" class="btn-primary">Run simulation</button>\n'
  + '  </div>\n'
  + '</header>\n'
  + '<!-- Hidden file inputs for FileReader — never shown, triggered programmatically -->\n'
  + '<input type="file" id="csv-file-input"  accept=".csv"  style="display:none">\n'
  + '<input type="file" id="json-file-input" accept=".json" style="display:none">\n'
  + '<div id="layout">\n'
  + '  <aside id="ctrl-panel"><div id="ctrl-content"></div></aside>\n'
  + '  <div id="main-area">\n'
  + '    <div id="canvas-wrap">\n'
  + '      <div id="anim-controls">\n'
  + '        <button id="anim-play" class="btn-secondary btn-sm" disabled>&#9654; Play</button>\n'
  + '        <button id="anim-rst"  class="btn-secondary btn-sm" disabled>&#8617; Restart</button>\n'
  + '        <button class="btn-secondary btn-sm anim-speed" data-speed="2"  title="1&#215; speed — 1 sim-week &#8776; 21 s">1&#215;</button>\n'
  + '        <button class="btn-secondary btn-sm anim-speed" data-speed="8"  title="4&#215; speed — 1 sim-week &#8776; 5 s">4&#215;</button>\n'
  + '        <button class="btn-secondary btn-sm anim-speed" data-speed="32" title="16&#215; speed — 1 sim-week &#8776; 1.3 s">16&#215;</button>\n'
  + '        <div id="anim-progress-wrap" title="Simulation progress">\n'
  + '          <div id="anim-progress"></div>\n'
  + '        </div>\n'
  + '      </div>\n'
  + '      <div id="canvas-svg-host"></div>\n'
  + '    </div>\n'
  + '    <div id="readout">\n'
  + '      <div id="kpi-grid"></div>\n'
  + '      <div id="chart-section">\n'
  + '        <div id="chart-toolbar">\n'
  + '          <span class="chart-label">Per-process</span>\n'
  + '          <select id="chart-metric">\n'
  + '            <option value="util">Utilisation %</option>\n'
  + '            <option value="oee">OEE %</option>\n'
  + '            <option value="wip">WIP (est. entities)</option>\n'
  + '            <option value="tp">Throughput / Capacity (pcs/hr)</option>\n'
  + '          </select>\n'
  + '          <button id="btn-showall" class="btn-secondary btn-sm">Show all</button>\n'
  + '        </div>\n'
  + '        <div id="chart-host"></div>\n'
  + '      </div>\n'
  + '      <div id="compare-host"></div>\n'
  + '    </div>\n'
  + '  </div>\n'
  + '</div>\n'
  + '<script>\n' + jsCode + '\n</script>\n'
  + '</body>\n'
  + '</html>\n';

if (!fs.existsSync(distDir)) fs.mkdirSync(distDir, { recursive: true });
var outPath = path.join(distDir, 'jewelry-flowline-sim.html');
fs.writeFileSync(outPath, html, 'utf8');
var kb = (fs.statSync(outPath).size / 1024).toFixed(1);
console.log('Built: dist/jewelry-flowline-sim.html  (' + kb + ' KB)');
console.log('JS modules included: ' + allJs.length);
allJs.forEach(function(f) { console.log('  ' + path.relative(ROOT, f)); });
