// Puts the whole city together. Used by live.js to draw it and by tools/bake.mjs to light it, so both see exactly the same faces.
import { World } from './kit.js';
import { buildHotel } from './hotel.js';
import { buildStreets } from './streets.js';
import { buildPlaces } from './places.js';
import { buildCars } from './cars.js';
import { buildRooms } from './rooms.js';
import { inTheWay } from './path.js';

export function buildCity() {
  const world = new World(), { windows, panes } = buildHotel(world), { trees } = buildStreets(world, inTheWay);
  buildPlaces(world); buildCars(world);
  const { panes316 } = buildRooms(world);
  return { parts: world.finish(), windows, panes, panes316, trees, green: world.green, lamps: world.lamps, charts: world.charts.map(({ x, y, w, h }) => [x, y, w, h]), used: world.used };
}
