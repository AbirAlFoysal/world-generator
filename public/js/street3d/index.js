// Public API of 3D Street View. Loaded on demand by the map (dynamic import).

import { active, open } from './viewer.js';

export const Street3D = { open, close() { if (active) active.close(); }, get active() { return active; } };

