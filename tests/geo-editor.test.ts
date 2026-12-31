import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildCorridorPolygon,
  buildSquarePolygon,
  computePolygonAreaSqm,
  computePolygonCentroid,
  formatPolygonJson,
  parsePolygonPoints,
  polygonsOverlap,
  suggestNextZoneCode,
} from "../src/lib/geo-editor";
import { distanceMeters, pointInPolygon, type LatLng } from "../src/lib/sunmor-graph";
import { isValidPolygonJson } from "../src/lib/validators";

test("parsePolygonPoints and formatPolygonJson safely parse valid coords and ignore malformed payloads", () => {
  const valid = parsePolygonPoints(
    JSON.stringify([
      [-7.77012345, 110.38312345],
      [-7.7705, 110.384],
      [-7.771, 110.383],
    ])
  );
  assert.equal(valid.length, 3);
  assert.deepEqual(valid[0], [-7.770123, 110.383123]);

  const serialized = formatPolygonJson(valid);
  assert.equal(isValidPolygonJson(serialized), true);

  assert.deepEqual(parsePolygonPoints("not-json"), []);
  assert.deepEqual(parsePolygonPoints(null), []);
  assert.deepEqual(parsePolygonPoints(JSON.stringify([[999, 110.38]])), []);
});

test("computePolygonCentroid and computePolygonAreaSqm match expected geometry for a 100m x 100m square", () => {
  const centerLat = -7.7705;
  const centerLng = 110.3837;
  const square = buildSquarePolygon(centerLat, centerLng, 50);

  assert.equal(square.length, 4);
  const centroid = computePolygonCentroid(square);
  assert.ok(centroid);
  assert.ok(
    distanceMeters(centroid, [centerLat, centerLng]) < 0.5,
    `Expected centroid near center, got ${JSON.stringify(centroid)}`
  );

  const area = computePolygonAreaSqm(square);
  // 100m x 100m = 10,000 m² (±2% for coordinate rounding)
  assert.ok(
    area >= 9_800 && area <= 10_200,
    `Expected ~10000 m², got ${area} m²`
  );
});

test("buildCorridorPolygon creates clean valid polygons for straight, curved L-turn, and U-turn roads", () => {
  // 1. Straight road ~111m long, 20m wide -> area ~2,220 m²
  const straightLine: LatLng[] = [
    [-7.770, 110.383],
    [-7.771, 110.383],
  ];
  const straightPoly = buildCorridorPolygon(straightLine, 20);
  assert.equal(straightPoly.length, 4);
  assert.equal(isValidPolygonJson(formatPolygonJson(straightPoly)), true);
  assert.equal(pointInPolygon([-7.7705, 110.383], straightPoly), true);
  const straightArea = computePolygonAreaSqm(straightPoly);
  assert.ok(
    straightArea > 2_000 && straightArea < 2_500,
    `Expected ~2226 m², got ${straightArea} m²`
  );

  // 2. Curved / 90-degree L-turn road (non-rectangular corridor!)
  const lTurn: LatLng[] = [
    [-7.770, 110.383],
    [-7.7708, 110.383],
    [-7.7708, 110.3842],
  ];
  const lPoly = buildCorridorPolygon(lTurn, 16);
  assert.equal(lPoly.length, 6);
  assert.equal(isValidPolygonJson(formatPolygonJson(lPoly)), true);
  // Points on both arms of the L must lie inside the generated corridor
  assert.equal(pointInPolygon([-7.7704, 110.383], lPoly), true);
  assert.equal(pointInPolygon([-7.7708, 110.3837], lPoly), true);
  // Point far inside the empty inner courtyard must stay OUTSIDE (proves L-shape, not bounding box!)
  assert.equal(pointInPolygon([-7.7702, 110.3839], lPoly), false);

  // 3. Sharp U-turn road (must clamp miter / bevel without blowing up coordinates)
  const uTurn: LatLng[] = [
    [-7.770, 110.383],
    [-7.7706, 110.383],
    [-7.770, 110.38301],
  ];
  const uPoly = buildCorridorPolygon(uTurn, 12);
  assert.ok(uPoly.length >= 6);
  assert.equal(isValidPolygonJson(formatPolygonJson(uPoly)), true);
  for (const pt of uPoly) {
    assert.ok(
      distanceMeters(pt, [-7.7703, 110.383]) < 100,
      `U-turn miter spiked unexpectedly: ${JSON.stringify(pt)}`
    );
  }

  // Single point cannot build a corridor
  assert.deepEqual(buildCorridorPolygon([[-7.77, 110.38]], 16), []);
});

test("polygonsOverlap detects overlapping and nested zones while allowing disjoint zones", () => {
  const zoneA = buildSquarePolygon(-7.770, 110.383, 40);
  const zoneOverlapping = buildSquarePolygon(-7.7702, 110.3832, 40);
  const zoneNested = buildSquarePolygon(-7.770, 110.383, 12);
  const zoneDisjoint = buildSquarePolygon(-7.772, 110.385, 40);

  assert.equal(polygonsOverlap(zoneA, zoneOverlapping), true);
  assert.equal(polygonsOverlap(zoneA, zoneNested), true);
  assert.equal(polygonsOverlap(zoneNested, zoneA), true);
  assert.equal(polygonsOverlap(zoneA, zoneDisjoint), false);
});

test("suggestNextZoneCode increments existing location prefix or synthesizes a clean prefix for new areas", () => {
  assert.equal(
    suggestNextZoneCode("Sunmor UGM", ["ZONA-A", "ZONA-B", "ZONA-C", "ZONA-D"]),
    "ZONA-E"
  );
  assert.equal(
    suggestNextZoneCode("Stadion Maguwoharjo", ["MGW-A", "MGW-B"]),
    "MGW-C"
  );
  // New location without existing zones
  const alkCode = suggestNextZoneCode("Alun-Alun Kidul", [], ["ZONA-A", "MGW-A"]);
  assert.match(alkCode, /^[A-Z0-9]{2,4}-A$/);
  // Respects globally taken codes
  const second = suggestNextZoneCode("Alun-Alun Kidul", [], [alkCode]);
  assert.notEqual(second, alkCode);
  assert.match(second, /^[A-Z0-9]{2,4}-B$/);
});
