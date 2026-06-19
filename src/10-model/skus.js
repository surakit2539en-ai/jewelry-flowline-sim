FS.PRODUCT_TYPES = ['ring', 'charm', 'bracelet', 'necklace', 'chain'];

// CSV column → station index mapping (must stay aligned with FS.STATIONS order).
FS.CT_COLUMNS = [
  'ct_grinding', 'ct_polishing', 'ct_assembly',
  'ct_enamel1', 'ct_enamel2', 'ct_tumbling', 'ct_inspection'
];

// Parse one CSV row-object into a SKU record.
FS.parseSKURow = function(row) {
  var cts = FS.CT_COLUMNS.map(function(col) { return parseFloat(row[col]) || 0; });
  return {
    id:         (row.sku_id       || '').trim(),
    type:       (row.product_type || '').trim().toLowerCase(),
    weeklyQty:  parseInt(row.weekly_qty, 10) || 0,
    cts:        cts,                              // [min/piece] for stations 0–6; 0 = skip
    variability:(row.ct_variability || 'med').trim()
  };
};

// Parse a full CSV string (header row + data rows).
FS.parseCSV = function(text) {
  var lines = text.trim().split(/\r?\n/);
  var headers = lines[0].split(',').map(function(h) { return h.trim(); });
  return lines.slice(1).filter(function(l) { return l.trim(); }).map(function(line) {
    var vals = line.split(',').map(function(v) { return v.trim(); });
    var row = {};
    headers.forEach(function(h, i) { row[h] = vals[i] || ''; });
    return FS.parseSKURow(row);
  });
};

// Built-in 12-SKU sample — all 5 types, demonstrating skip routes.
// CTs in minutes/piece. Chains skip Assembly+Enamel. Bracelets/Necklaces skip Enamel.
// Utilisation profile (analytical): Assembly ~62% (bottleneck), Enamel-1 ~49%, Polishing ~50%.
FS.SAMPLE_CSV = [
  'sku_id,product_type,weekly_qty,ct_grinding,ct_polishing,ct_assembly,ct_enamel1,ct_enamel2,ct_tumbling,ct_inspection,ct_variability',
  'S001,ring,80,1.5,2.5,3.5,8.0,7.0,0.5,1.5,med',
  'S002,ring,60,1.3,2.0,3.0,7.5,6.5,0.5,1.4,med',
  'S003,charm,70,1.2,1.8,3.0,6.5,5.5,0.5,1.2,med',
  'S004,charm,50,1.3,1.9,3.0,6.0,5.0,0.6,1.3,high',
  'S005,bracelet,30,1.8,2.8,4.0,0,0,0.7,1.6,med',
  'S006,bracelet,25,2.0,3.0,3.5,0,0,0.8,1.5,low',
  'S007,necklace,40,1.5,2.5,4.0,0,0,0.6,1.4,med',
  'S008,necklace,35,1.6,2.3,3.5,0,0,0.6,1.3,low',
  'S009,chain,60,1.1,1.6,0,0,0,0.5,1.0,low',
  'S010,chain,55,1.2,1.7,0,0,0,0.6,1.1,low',
  'S011,ring,45,1.6,2.6,3.5,8.5,7.2,0.5,1.6,high',
  'S012,charm,40,1.3,1.9,3.0,7.0,6.0,0.6,1.3,med'
].join('\n');

FS.loadSampleSKUs = function() { return FS.parseCSV(FS.SAMPLE_CSV); };
