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
  // If user is just outside polygon edges, find nearest zone center if within 80m
  let nearest: ZoneCandidate | null = null;
  let minD = Infinity;
  for (const zone of zones) {
    const d = distanceMeters(point, [zone.centerLat, zone.centerLng]);
    if (d < minD) {
      minD = d;
      nearest = zone;
    }
  }
  return minD <= 80 ? nearest : null;
}

// Pedestrian walkway graph mengikuti garis tengah asli Jl. Lingkar Timur Lembah UGM s.d. Jl. Wirata Utara / Plaza Agro (OSM)
interface WalkwayNode {
  id: string;
  coord: LatLng;
  neighbors: string[];
}

const WALKWAY_NODES: WalkwayNode[] = [
  { id: "N1", coord: [-7.772315, 110.381674], neighbors: ["N2"] },
  { id: "N2", coord: [-7.772372, 110.381958], neighbors: ["N1", "N3"] },
  { id: "N3", coord: [-7.77243, 110.382242], neighbors: ["N2", "N4"] },
  { id: "N4", coord: [-7.772488, 110.382526], neighbors: ["N3", "N5"] },
  { id: "N5", coord: [-7.772332, 110.382725], neighbors: ["N4", "N6"] },
  { id: "N6", coord: [-7.772055, 110.382802], neighbors: ["N5", "N7"] },
  { id: "N7", coord: [-7.771814, 110.382956], neighbors: ["N6", "N8"] },
  { id: "N8", coord: [-7.771581, 110.383125], neighbors: ["N7", "N9"] },
  { id: "N9", coord: [-7.771333, 110.383267], neighbors: ["N8", "N10"] },
  { id: "N10", coord: [-7.771052, 110.383249], neighbors: ["N9", "N11"] },
  { id: "N11", coord: [-7.770775, 110.383171], neighbors: ["N10", "N12"] },
  { id: "N12", coord: [-7.770494, 110.383206], neighbors: ["N11", "N13"] },
  { id: "N13", coord: [-7.77023, 110.383317], neighbors: ["N12", "N14"] },
  { id: "N14", coord: [-7.770039, 110.383509], neighbors: ["N13", "N15"] },
  { id: "N15", coord: [-7.770094, 110.383789], neighbors: ["N14", "N16"] },
  { id: "N16", coord: [-7.770184, 110.384064], neighbors: ["N15", "N17"] },
  { id: "N17", coord: [-7.770272, 110.38434], neighbors: ["N16", "N18"] },
  { id: "N18", coord: [-7.770327, 110.384622], neighbors: ["N17", "N19"] },
  { id: "N19", coord: [-7.770306, 110.384911], neighbors: ["N18", "N20"] },
  { id: "N20", coord: [-7.77028, 110.385197], neighbors: ["N19", "N21"] },
  { id: "N21", coord: [-7.770377, 110.38547], neighbors: ["N20", "N22"] },
  { id: "N22", coord: [-7.770475, 110.385742], neighbors: ["N21", "N23"] },
  { id: "N23", coord: [-7.770573, 110.386015], neighbors: ["N22", "N24"] },
  { id: "N24", coord: [-7.770665, 110.386289], neighbors: ["N23", "N25"] },
  { id: "N25", coord: [-7.770693, 110.386572], neighbors: ["N24", "N26"] },
  { id: "N26", coord: [-7.770511, 110.386779], neighbors: ["N25", "N27"] },
  { id: "N27", coord: [-7.770239, 110.386871], neighbors: ["N26", "N28"] },
  { id: "N28", coord: [-7.769967, 110.386963], neighbors: ["N27", "N29"] },
  { id: "N29", coord: [-7.769695, 110.387055], neighbors: ["N28", "N30"] },
  { id: "N30", coord: [-7.769422, 110.387147], neighbors: ["N29", "N31"] },
  { id: "N31", coord: [-7.76915, 110.387239], neighbors: ["N30", "N32"] },
  { id: "N32", coord: [-7.768878, 110.387331], neighbors: ["N31", "N33"] },
  { id: "N33", coord: [-7.768606, 110.387423], neighbors: ["N32", "N34"] },
  { id: "N34", coord: [-7.768333, 110.387515], neighbors: ["N33", "N35"] },
  { id: "N35", coord: [-7.768076, 110.387638], neighbors: ["N34"] },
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
