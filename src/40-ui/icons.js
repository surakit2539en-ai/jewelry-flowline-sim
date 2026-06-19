// icons.js — 2D clean inline-SVG station icons.
// Each function returns an SVG string (viewBox 0 0 36 36).
// Stroke-only, no fill (flat, brand-correct).
// Used by the layout canvas (Phase 4) and by any inline station references.

FS.ICONS = {};

FS.ICONS.grinding = function(stroke) {
  stroke = stroke || '#000000';
  // Abrasive disc: outer ring + center ring + 4 radial marks
  return '<svg viewBox="0 0 36 36" xmlns="http://www.w3.org/2000/svg">'
    + '<circle cx="18" cy="18" r="12" stroke="' + stroke + '" stroke-width="2.5" fill="none"/>'
    + '<circle cx="18" cy="18" r="4.5" stroke="' + stroke + '" stroke-width="2" fill="none"/>'
    + '<line x1="18" y1="3"  x2="18" y2="8"  stroke="' + stroke + '" stroke-width="2.5"/>'
    + '<line x1="18" y1="28" x2="18" y2="33" stroke="' + stroke + '" stroke-width="2.5"/>'
    + '<line x1="3"  y1="18" x2="8"  y2="18" stroke="' + stroke + '" stroke-width="2.5"/>'
    + '<line x1="28" y1="18" x2="33" y2="18" stroke="' + stroke + '" stroke-width="2.5"/>'
    + '</svg>';
};

FS.ICONS.polishing = function(stroke) {
  stroke = stroke || '#000000';
  // Buffing wheel: outer ring + dashed inner ring + center dot
  return '<svg viewBox="0 0 36 36" xmlns="http://www.w3.org/2000/svg">'
    + '<circle cx="18" cy="18" r="13" stroke="' + stroke + '" stroke-width="2.5" fill="none"/>'
    + '<circle cx="18" cy="18" r="7"  stroke="' + stroke + '" stroke-width="1.5" fill="none"'
    + ' stroke-dasharray="3.5 2.5"/>'
    + '<circle cx="18" cy="18" r="2.5" fill="' + stroke + '"/>'
    + '</svg>';
};

FS.ICONS.assembly = function(stroke) {
  stroke = stroke || '#000000';
  // Two rectangular blocks joining with an arrow
  return '<svg viewBox="0 0 36 36" xmlns="http://www.w3.org/2000/svg">'
    + '<rect x="2" y="12" width="12" height="12" rx="2"'
    + ' stroke="' + stroke + '" stroke-width="2.5" fill="none"/>'
    + '<rect x="22" y="12" width="12" height="12" rx="2"'
    + ' stroke="' + stroke + '" stroke-width="2.5" fill="none"/>'
    + '<line x1="14" y1="18" x2="19" y2="18" stroke="' + stroke + '" stroke-width="2"/>'
    + '<polyline points="17,15.5 20,18 17,20.5"'
    + ' stroke="' + stroke + '" stroke-width="2" fill="none" stroke-linejoin="round"/>'
    + '</svg>';
};

FS.ICONS.enamel = function(stroke) {
  stroke = stroke || '#000000';
  // Paint drop: teardrop shape
  return '<svg viewBox="0 0 36 36" xmlns="http://www.w3.org/2000/svg">'
    + '<path d="M18 5 C18 5 8 17 8 22 A10 10 0 0 0 28 22 C28 17 18 5 18 5 Z"'
    + ' stroke="' + stroke + '" stroke-width="2.5" fill="none" stroke-linejoin="round"/>'
    + '<circle cx="14.5" cy="24" r="1.5" fill="' + stroke + '" opacity="0.35"/>'
    + '</svg>';
};

FS.ICONS.tumbling = function(stroke) {
  stroke = stroke || '#000000';
  // Barrel / drum: rounded rect with horizontal ribs
  return '<svg viewBox="0 0 36 36" xmlns="http://www.w3.org/2000/svg">'
    + '<rect x="5" y="10" width="26" height="16" rx="8"'
    + ' stroke="' + stroke + '" stroke-width="2.5" fill="none"/>'
    + '<line x1="10" y1="15" x2="26" y2="15"'
    + ' stroke="' + stroke + '" stroke-width="1.5" opacity="0.45"/>'
    + '<line x1="10" y1="21" x2="26" y2="21"'
    + ' stroke="' + stroke + '" stroke-width="1.5" opacity="0.45"/>'
    + '</svg>';
};

FS.ICONS.inspection = function(stroke) {
  stroke = stroke || '#000000';
  // Magnifying glass
  return '<svg viewBox="0 0 36 36" xmlns="http://www.w3.org/2000/svg">'
    + '<circle cx="15" cy="15" r="9" stroke="' + stroke + '" stroke-width="2.5" fill="none"/>'
    + '<line x1="21.5" y1="21.5" x2="31" y2="31"'
    + ' stroke="' + stroke + '" stroke-width="2.5" stroke-linecap="round"/>'
    + '</svg>';
};

// Return the SVG string for a station by its numeric ID.
FS.STATION_ICON = function(id, stroke) {
  var icons = [
    FS.ICONS.grinding,    // 0 Grinding
    FS.ICONS.polishing,   // 1 Polishing
    FS.ICONS.assembly,    // 2 Assembly
    FS.ICONS.enamel,      // 3 Enamel-1
    FS.ICONS.enamel,      // 4 Enamel-2 (same visual, two sequential coats)
    FS.ICONS.tumbling,    // 5 Tumbling
    FS.ICONS.inspection   // 6 Inspection
  ];
  var fn = icons[id];
  if (!fn) fn = FS.ICONS.inspection;
  return fn(stroke);
};
