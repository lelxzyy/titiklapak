export type LatLng = [number, number];

export function distanceMeters(a: LatLng, b: LatLng): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b[0] - a[0]);
  const dLng = toRad(b[1] - a[1]);
  const lat1 = toRad(a[0]);
  const lat2 = toRad(b[0]);
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function pointInPolygon(point: LatLng, polygon: LatLng[]): boolean {
  if (polygon.length < 3) return false;
  const [x, y] = point;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];
    const intersect =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export interface ZoneCandidate {
  id: string;
  code: string;
  name: string;
  polygonJson: string;
  centerLat: number;
  centerLng: number;
}

export function detectZone(
  point: LatLng,
  zones: ZoneCandidate[]
): ZoneCandidate | null {
  for (const zone of zones) {
    try {
      const poly = JSON.parse(zone.polygonJson) as LatLng[];
      if (pointInPolygon(point, poly)) {
        return zone;
      }
    } catch {
      continue;
    }
  }
  // If user is just outside polygon edges, find nearest zone center if within 350m
  let nearest: ZoneCandidate | null = null;
  let minD = Infinity;
  for (const zone of zones) {
    const d = distanceMeters(point, [zone.centerLat, zone.centerLng]);
    if (d < minD) {
      minD = d;
      nearest = zone;
    }
  }
  return minD <= 350 ? nearest : null;
}

// Pedestrian walkway graph across Sunmor UGM (Jl. Lembah UGM -> Jl. Olahraga -> Jl. Notonagoro -> Wisdom Park paths)
interface WalkwayNode {
  id: string;
  coord: LatLng;
  neighbors: string[];
}

const WALKWAY_NODES: WalkwayNode[] = [
  { id: "N1", coord: [-7.7736, 110.3824], neighbors: ["N2"] }, // South Gate (Jl. Agro / Lembah UGM)
  { id: "N2", coord: [-7.7729, 110.3827], neighbors: ["N1", "N3", "N2W"] }, // Zona A South
  { id: "N2W", coord: [-7.7728, 110.3821], neighbors: ["N2", "N3W"] }, // Lembah West Sidewalk
  { id: "N3", coord: [-7.7721, 110.3830], neighbors: ["N2", "N4", "N3W"] }, // Zona A Mid
  { id: "N3W", coord: [-7.7720, 110.3824], neighbors: ["N2W", "N3", "N4W"] },
  { id: "N4", coord: [-7.7713, 110.3834], neighbors: ["N3", "N5", "N4W", "N4E"] }, // Zona A/B Junction
  { id: "N4W", coord: [-7.7712, 110.3828], neighbors: ["N3W", "N4", "N5W"] },
  { id: "N4E", coord: [-7.7713, 110.3840], neighbors: ["N4", "N5E"] }, // Wisdom Park South Path
  { id: "N5", coord: [-7.7705, 110.3837], neighbors: ["N4", "N6", "N5W", "N5E"] }, // Zona B Central Hub (near SM-B012)
  { id: "N5W", coord: [-7.7704, 110.3831], neighbors: ["N4W", "N5", "N6W"] },
  { id: "N5E", coord: [-7.7705, 110.3843], neighbors: ["N4E", "N5", "N6E"] },
  { id: "N6", coord: [-7.7697, 110.3840], neighbors: ["N5", "N7", "N6W", "N6E"] }, // Zona B/C Junction
  { id: "N6W", coord: [-7.7696, 110.3833], neighbors: ["N5W", "N6", "N7W"] }, // Zona C Thrift West
  { id: "N6E", coord: [-7.7697, 110.3846], neighbors: ["N5E", "N6", "N7E"] },
  { id: "N7", coord: [-7.7690, 110.3843], neighbors: ["N6", "N8", "N7W", "N7E"] }, // Zona C/D Hub
  { id: "N7W", coord: [-7.7689, 110.3836], neighbors: ["N6W", "N7", "N8W"] },
  { id: "N7E", coord: [-7.7690, 110.3849], neighbors: ["N6E", "N7", "N8E"] },
  { id: "N8", coord: [-7.7683, 110.3847], neighbors: ["N7", "N9", "N8W", "N8E"] }, // Zona D North (Jl. Notonagoro)
  { id: "N8W", coord: [-7.7683, 110.3840], neighbors: ["N7W", "N8"] },
  { id: "N8E", coord: [-7.7683, 110.3853], neighbors: ["N7E", "N8", "N9"] },
  { id: "N9", coord: [-7.7679, 110.3852], neighbors: ["N8", "N8E"] }, // North Gate Sunmor UGM
];

function projectPointOnSegment(p: LatLng, a: LatLng, b: LatLng): LatLng {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return a;
  let t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return [a[0] + t * dx, a[1] + t * dy];
}

function findNearestWalkwayAttachment(point: LatLng): {
  snapCoord: LatLng;
  nearestNodes: [string, string];
} {
  const nodeMap = new Map(WALKWAY_NODES.map((n) => [n.id, n]));
  let bestDist = Infinity;
  let bestSnap: LatLng = WALKWAY_NODES[0].coord;
  let bestPair: [string, string] = [WALKWAY_NODES[0].id, WALKWAY_NODES[0].id];

  for (const node of WALKWAY_NODES) {
    for (const neighborId of node.neighbors) {
      const nb = nodeMap.get(neighborId);
      if (!nb) continue;
      const proj = projectPointOnSegment(point, node.coord, nb.coord);
      const d = distanceMeters(point, proj);
      if (d < bestDist) {
        bestDist = d;
        bestSnap = proj;
        bestPair = [node.id, nb.id];
      }
    }
  }
  return { snapCoord: bestSnap, nearestNodes: bestPair };
}

export function findWalkwayRoute(
  from: LatLng,
  to: LatLng
): {
  coordinates: LatLng[];
  distanceMeters: number;
  durationSeconds: number;
} {
  const startAttach = findNearestWalkwayAttachment(from);
  const endAttach = findNearestWalkwayAttachment(to);

  // Build temporary graph with START and END snapped onto walkway segments
  const adj = new Map<string, Array<{ id: string; w: number }>>();
  const coords = new Map<string, LatLng>();

  for (const n of WALKWAY_NODES) {
    coords.set(n.id, n.coord);
    adj.set(n.id, []);
  }
  for (const n of WALKWAY_NODES) {
    for (const nbId of n.neighbors) {
      const nbCoord = coords.get(nbId);
      if (!nbCoord) continue;
      adj.get(n.id)!.push({ id: nbId, w: distanceMeters(n.coord, nbCoord) });
    }
  }

  coords.set("__START__", startAttach.snapCoord);
  coords.set("__END__", endAttach.snapCoord);
  adj.set("__START__", []);
  adj.set("__END__", []);

  for (const nodeId of startAttach.nearestNodes) {
    const nc = coords.get(nodeId)!;
    const w = distanceMeters(startAttach.snapCoord, nc);
    adj.get("__START__")!.push({ id: nodeId, w });
    adj.get(nodeId)!.push({ id: "__START__", w });
  }
  for (const nodeId of endAttach.nearestNodes) {
    const nc = coords.get(nodeId)!;
    const w = distanceMeters(endAttach.snapCoord, nc);
    adj.get("__END__")!.push({ id: nodeId, w });
    adj.get(nodeId)!.push({ id: "__END__", w });
  }

  // If both share the same edge and are close, still allow direct walkway connection along the edge
  if (
    (startAttach.nearestNodes[0] === endAttach.nearestNodes[0] &&
      startAttach.nearestNodes[1] === endAttach.nearestNodes[1]) ||
    (startAttach.nearestNodes[0] === endAttach.nearestNodes[1] &&
      startAttach.nearestNodes[1] === endAttach.nearestNodes[0])
  ) {
    const w = distanceMeters(startAttach.snapCoord, endAttach.snapCoord);
    adj.get("__START__")!.push({ id: "__END__", w });
  }

  // Dijkstra
  const dist = new Map<string, number>();
  const prev = new Map<string, string | null>();
  const unvisited = new Set<string>(coords.keys());

  for (const k of coords.keys()) {
    dist.set(k, Infinity);
    prev.set(k, null);
  }
  dist.set("__START__", 0);

  while (unvisited.size > 0) {
    let curr: string | null = null;
    let minD = Infinity;
    for (const u of unvisited) {
      const d = dist.get(u)!;
      if (d < minD) {
        minD = d;
        curr = u;
      }
    }
    if (!curr || curr === "__END__" || minD === Infinity) break;
    unvisited.delete(curr);

    for (const edge of adj.get(curr) ?? []) {
      if (!unvisited.has(edge.id)) continue;
      const alt = minD + edge.w;
      if (alt < dist.get(edge.id)!) {
        dist.set(edge.id, alt);
        prev.set(edge.id, curr);
      }
    }
  }

  const pathIds: string[] = [];
  let step: string | null = "__END__";
  while (step) {
    pathIds.unshift(step);
    step = prev.get(step) ?? null;
  }

  const rawCoords: LatLng[] = [from];
  for (const id of pathIds) {
    const c = coords.get(id);
    if (c) rawCoords.push(c);
  }
  rawCoords.push(to);

  // Deduplicate adjacent nearly-identical points (< 1m)
  const cleanCoords: LatLng[] = [];
  for (const pt of rawCoords) {
    if (
      cleanCoords.length === 0 ||
      distanceMeters(cleanCoords[cleanCoords.length - 1], pt) >= 1
    ) {
      cleanCoords.push(pt);
    }
  }

  let totalMeters = 0;
  for (let i = 1; i < cleanCoords.length; i++) {
    totalMeters += distanceMeters(cleanCoords[i - 1], cleanCoords[i]);
  }
  // Average walking speed ~1.25 m/s (75 m/min in busy market)
  const durationSeconds = Math.max(15, Math.round(totalMeters / 1.25));

  return {
    coordinates: cleanCoords,
    distanceMeters: Math.round(totalMeters),
    durationSeconds,
  };
}
