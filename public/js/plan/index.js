// Public API of the floor-plan generator.

import { FIN } from './core.js';
import { make } from './make.js';
import { specFor, specForPlace, transport } from './spec.js';
import { describe, summary, svg } from './svg.js';

export const SeedPlan = { make, svg, describe, summary, FIN, specFor, specForPlace, transport };

