// Seven-station line definition. All numeric defaults are editable in the UI (Phase 3).
// Enamel-1 and Enamel-2 are SEQUENTIAL coats, each with c=2 parallel servers.
// If floor reality is parallel-alternative routing, ask before re-modeling.
FS.STATIONS = [
  { id: 0, name: 'Grinding',   servers: 1, coMin: 2, coMode: 5, coMax: 10, defectRate: 0.00 },
  { id: 1, name: 'Polishing',  servers: 1, coMin: 2, coMode: 5, coMax: 10, defectRate: 0.00 },
  { id: 2, name: 'Assembly',   servers: 1, coMin: 2, coMode: 5, coMax: 10, defectRate: 0.00 },
  { id: 3, name: 'Enamel-1',   servers: 2, coMin: 2, coMode: 5, coMax: 10, defectRate: 0.00 },
  { id: 4, name: 'Enamel-2',   servers: 2, coMin: 2, coMode: 5, coMax: 10, defectRate: 0.00 },
  { id: 5, name: 'Tumbling',   servers: 1, coMin: 2, coMode: 5, coMax: 10, defectRate: 0.00 },
  { id: 6, name: 'Inspection', servers: 1, coMin: 2, coMode: 5, coMax: 10, defectRate: 0.02 },
];

// Gross available time per day. Net = Gross minus breaks/downtime (Phase 2 distinguishes these).
FS.SHIFT_MIN      = 510;  // 8.5 hr × 60 — plan basis, gross
FS.DAYS_PER_WEEK  = 5;
FS.SIM_PERIOD     = FS.SHIFT_MIN * FS.DAYS_PER_WEEK;  // 2550 min = one work-week

FS.TRANSPORT_SPEED = 20;  // distance-units per minute (global default, editable)
