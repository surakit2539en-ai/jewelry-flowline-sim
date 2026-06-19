// compare-ui.js — Mixed vs Dedicated system comparison readout.
//
// §5 framing: show the trade honestly, don't pick a winner unless the
// numbers do. Dedicated cuts C/O loss and lead time but strands utilisation
// and kills flex; Mixed maximises utilisation but pays changeover and queue.
// v1: direct labor only — overhead allocation may shift the cost story.

FS.UI = FS.UI || {};

FS.UI.renderCompare = function(compareResult, dedicatedResult, desResult) {
  var el = document.getElementById('compare-host');
  if (!el) return;
  if (!compareResult || !dedicatedResult) { el.innerHTML = ''; return; }

  var m = compareResult.mixed;
  var d = compareResult.dedicated;

  var f = function(v, dec) {
    if (v === null || v === undefined || isNaN(v) || !isFinite(v)) return '—';
    return Number(v).toFixed(dec === undefined ? 1 : dec);
  };

  // Throughput & LT: use DES mean when available, else analytical
  var mixedTP = desResult
    ? f(desResult.throughput.mean * 60, 1) + ' pcs/hr'
    : f(m.throughput / (FS.SIM_PERIOD / 60), 1) + ' pcs/hr*';

  var mixedLTNote = desResult ? '' : '*';
  var mixedLTVal  = desResult
    ? f(desResult.leadTime.mean, 0) + ' min (P90: ' + f(desResult.leadTime.p90, 0) + ')'
    : f(m.leadTimeMin, 0) + ' min*';

  // Summary table rows
  var rows = [
    { label: 'Lines / copies',
      mixed: '1 (shared)',
      ded:   dedicatedResult.totalCopies + ' dedicated' },
    { label: 'Operators (c)',
      mixed: m.operators,
      ded:   dedicatedResult.totalOps },
    { label: 'Bottleneck',
      mixed: m.bnStation + ' — ' + f(m.bnUtil, 1) + '% util (incl. C/O)',
      ded:   'none — each line < 100% by design' },
    { label: 'Changeover loss',
      mixed: f(m.coLossPct, 1) + '% (availability)',
      ded:   '0% (eliminated by single type)' },
    { label: 'Throughput',
      mixed: mixedTP,
      ded:   '— (each line independent)' },
    { label: 'Lead time',
      mixed: mixedLTVal,
      ded:   f(d.leadTimeMin, 0) + ' min (touch time, no queue)' },
    { label: 'Cost / piece',
      mixed: f(m.costPerPc, 1) + ' THB',
      ded:   f(d.costPerPc, 1) + ' THB' }
  ];

  var tableRows = rows.map(function(r) {
    return '<tr>'
      + '<td class="cmp-label">' + escHTML(r.label) + '</td>'
      + '<td class="cmp-mixed">' + escHTML(String(r.mixed)) + '</td>'
      + '<td class="cmp-ded">'   + escHTML(String(r.ded))   + '</td>'
      + '</tr>';
  }).join('');

  // Per-type breakdown for dedicated
  var typeRows = dedicatedResult.lines.map(function(l) {
    return '<tr>'
      + '<td class="cmp-label">' + escHTML(l.type) + '</td>'
      + '<td>' + l.weeklyQty + '</td>'
      + '<td>' + l.copies + '</td>'
      + '<td>' + f(l.utilPerCopy * 100, 0) + '%</td>'
      + '<td>' + escHTML(l.bnStation) + '</td>'
      + '<td>' + f(l.leadTimeMin, 0) + '</td>'
      + '<td>' + f(l.costPerPc, 1) + '</td>'
      + '</tr>';
  }).join('');

  // Honest trade-off callout (§5: show the trade, don't pick a winner)
  var costFavours = m.costPerPc <= d.costPerPc
    ? 'Cost/piece favours <strong>mixed</strong> (' + f(m.costPerPc,1) + ' vs ' + f(d.costPerPc,1) + ' THB).'
    : 'Cost/piece favours <strong>dedicated</strong> (' + f(d.costPerPc,1) + ' vs ' + f(m.costPerPc,1) + ' THB).';

  var ltFavours = m.leadTimeMin <= d.leadTimeMin
    ? 'lead times are similar'
    : 'dedicated shortens lead time by ~' + Math.round(m.leadTimeMin - d.leadTimeMin) + ' min (touch time; no queue)';

  var desNote = desResult ? '' : '<br><em>*Analytical estimate — run simulation for DES mean + P90.</em>';

  var html = '<div class="compare-section">'
    + '<div class="compare-header">'
    + '<span class="compare-title">System compare: Mixed vs Dedicated</span>'
    + '</div>'

    // ── Side-by-side summary ─────────────────────────────────────────────
    + '<table class="cmp-table">'
    + '<thead><tr>'
    + '<th></th>'
    + '<th class="cmp-th cmp-th-mixed">Mixed (current line)</th>'
    + '<th class="cmp-th cmp-th-ded">Dedicated (auto-sized)</th>'
    + '</tr></thead>'
    + '<tbody>' + tableRows + '</tbody>'
    + '</table>'
    + desNote

    // ── Per-type breakdown ───────────────────────────────────────────────
    + '<div class="cmp-sub-title">Dedicated breakdown by product type</div>'
    + '<table class="cmp-table cmp-type-table">'
    + '<thead><tr>'
    + '<th>Type</th>'
    + '<th>Qty/wk</th>'
    + '<th title="Parallel line copies needed to meet demand">Copies</th>'
    + '<th title="Utilisation of each copy at this copy count">Util %</th>'
    + '<th title="Bottleneck station on this dedicated line">BN stn</th>'
    + '<th title="Touch time lead time (no queue assumed for dedicated)">LT (min)</th>'
    + '<th>Cost/pc (THB)</th>'
    + '</tr></thead>'
    + '<tbody>' + typeRows + '</tbody>'
    + '<tfoot><tr class="cmp-total">'
    + '<td><strong>Total</strong></td>'
    + '<td>' + dedicatedResult.lines.reduce(function(t,l){return t+l.weeklyQty;},0) + '</td>'
    + '<td><strong>' + dedicatedResult.totalCopies + '</strong></td>'
    + '<td>—</td><td>—</td>'
    + '<td>' + f(dedicatedResult.maxLT, 0) + '</td>'
    + '<td>' + f(dedicatedResult.blendedCost, 1) + '</td>'
    + '</tr></tfoot>'
    + '</table>'

    // ── Honest framing callout ───────────────────────────────────────────
    + '<div class="cmp-callout">'
    + '<span class="cmp-callout-icon">⚖</span>'
    + '<span class="cmp-callout-body">'
    + '<strong>Trade-off (§5 honest framing):</strong> '
    + 'Dedicated eliminates changeover loss and ' + ltFavours + ', '
    + 'but requires <strong>' + dedicatedResult.totalCopies + ' line copies</strong> '
    + 'and <strong>' + dedicatedResult.totalOps + ' operators</strong>, '
    + 'strands utilisation at ~' + f(d.bnUtil, 0) + '% peak, and eliminates product flexibility. '
    + 'Mixed uses <strong>' + m.operators + ' operators</strong> but carries '
    + '<strong>' + f(m.coLossPct,1) + '% C/O loss</strong> and queue congestion at '
    + escHTML(m.bnStation) + '. '
    + costFavours
    + ' v1: direct labor only — overhead and floor space not included.'
    + '</span>'
    + '</div>'
    + '</div>';

  el.innerHTML = html;
};
