import { FLOOR_DEFINITIONS, SHELF_LEVELS } from './floorLayouts.js';

/**
 * Euclidean distance weight between two walkable graph nodes.
 */
function edgeDistance(a, b) {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function segmentIntersectsObstacleInterior(a, b, obstacle) {
  let tMin = 0;
  let tMax = 1;
  const axes = [
    { start: a.x, delta: b.x - a.x, min: obstacle.x, max: obstacle.x + obstacle.w },
    { start: a.y, delta: b.y - a.y, min: obstacle.y, max: obstacle.y + obstacle.h },
  ];

  for (const axis of axes) {
    if (axis.delta === 0) {
      if (axis.start <= axis.min || axis.start >= axis.max) return false;
      continue;
    }

    let entry = (axis.min - axis.start) / axis.delta;
    let exit = (axis.max - axis.start) / axis.delta;
    if (entry > exit) [entry, exit] = [exit, entry];
    tMin = Math.max(tMin, entry);
    tMax = Math.min(tMax, exit);
    if (tMin >= tMax) return false;
  }

  return tMax > 0 && tMin < 1;
}

/**
 * Builds an adjacency list with weighted walkable edges for a floor graph.
 */
function buildAdjacencyList(graph) {
  const adj = {};
  for (const nodeId of Object.keys(graph.nodes)) {
    adj[nodeId] = [];
  }

  for (const [fromId, toId] of graph.edges) {
    const a = graph.nodes[fromId];
    const b = graph.nodes[toId];
    if (!a || !b) continue;
    const intersectsObstacle = (graph.obstacles || []).some((obstacle) =>
      segmentIntersectsObstacleInterior(a, b, obstacle),
    );
    if (intersectsObstacle) continue;
    const weight = edgeDistance(a, b);
    adj[fromId].push({ id: toId, weight });
    adj[toId].push({ id: fromId, weight });
  }

  return adj;
}

/**
 * A* shortest-path algorithm across walkable corridor/aisle nodes.
 * Uses Euclidean distance to the goal node as an admissible heuristic.
 */
export function findShortestPathAStar(graph, startId, goalId) {
  if (!graph?.nodes?.[startId] || !graph?.nodes?.[goalId]) {
    return null;
  }

  const adj = buildAdjacencyList(graph);
  const goalNode = graph.nodes[goalId];

  const openSet = new Set([startId]);
  const cameFrom = {};
  const gScore = { [startId]: 0 };
  const fScore = {
    [startId]: edgeDistance(graph.nodes[startId], goalNode),
  };

  while (openSet.size > 0) {
    let current = null;
    let lowestF = Infinity;

    for (const candidate of openSet) {
      const score = fScore[candidate] ?? Infinity;
      if (score < lowestF) {
        lowestF = score;
        current = candidate;
      }
    }

    if (current === goalId) {
      const nodePath = [];
      let trace = current;
      while (trace) {
        nodePath.unshift(graph.nodes[trace]);
        trace = cameFrom[trace];
      }
      return {
        nodes: nodePath,
        totalDistance: Math.round(gScore[goalId]),
      };
    }

    openSet.delete(current);

    for (const neighbor of adj[current] || []) {
      const tentativeG = (gScore[current] ?? Infinity) + neighbor.weight;
      if (tentativeG < (gScore[neighbor.id] ?? Infinity)) {
        cameFrom[neighbor.id] = current;
        gScore[neighbor.id] = tentativeG;
        fScore[neighbor.id] =
          tentativeG + edgeDistance(graph.nodes[neighbor.id], goalNode);
        openSet.add(neighbor.id);
      }
    }
  }

  return null;
}

/**
 * Normalizes floor identifiers coming from book records
 * (e.g., "Ground Floor", "ground", "Floor 0", "First Floor", "1", "Second Floor", "2").
 */
export function normalizeFloorId(rawFloor) {
  if (rawFloor == null || String(rawFloor).trim() === '') return null;
  const val = String(rawFloor).trim().toLowerCase();
  const numberedFloor = val.match(/^(?:floor\s*)?([0-2])$/);
  if (numberedFloor) {
    return ['ground', 'first', 'second'][Number(numberedFloor[1])];
  }
  if (val === 'ground' || val.includes('ground') || val === '0' || val === 'g') {
    return 'ground';
  }
  if (val === 'first' || val.includes('first') || val === '1' || val === 'f1') {
    return 'first';
  }
  if (val === 'second' || val.includes('second') || val === '2' || val === 'f2') {
    return 'second';
  }
  return FLOOR_DEFINITIONS[val] ? val : null;
}

/**
 * Resolves a rack record on a given floor from either full ID ("G-R3") or shorthand ("R3").
 */
export function resolveRackOnFloor(floorId, rawRack) {
  const floor = FLOOR_DEFINITIONS[floorId];
  if (!floor || !rawRack) return null;
  const target = normalizeRackCode(rawRack);
  return (
    floor.racks.find(
      (r) =>
        normalizeRackCode(r.id) === target || normalizeRackCode(r.code) === target,
    ) || null
  );
}

export function normalizeRackCode(rawRack) {
  const value = String(rawRack || '').trim().toUpperCase();
  const match = value.match(/^R-?0*(\d{1,2})$/);
  return match ? `R${Number(match[1])}` : value;
}

export function formatRackCode(rawRack) {
  const normalized = normalizeRackCode(rawRack);
  const match = normalized.match(/^R(\d+)$/);
  return match ? `R-${match[1].padStart(2, '0')}` : String(rawRack || '').trim();
}

/**
 * Normalizes shelf identifier (e.g., "S2" or "2").
 */
export function normalizeShelfId(rawShelf) {
  if (!rawShelf) return null;
  const val = String(rawShelf).trim().toUpperCase();
  const match = val.match(/^S-?0?([1-4])$/) || val.match(/^([1-4])$/);
  return match ? `S${match[1]}` : null;
}

export function formatShelfId(rawShelf) {
  const normalized = normalizeShelfId(rawShelf);
  return normalized
    ? `S-${normalized.slice(1).padStart(2, '0')}`
    : String(rawShelf || '').trim();
}

/**
 * Computes full graph-based navigation from the library Entrance
 * (including multi-floor stairs/elevator transition when needed) to a destination rack.
 */
export function computeGraphNavigation(rawFloor, rawRack, rawShelf) {
  const floorId = normalizeFloorId(rawFloor);
  if (!floorId) return null;

  const floor = FLOOR_DEFINITIONS[floorId];
  const rack = resolveRackOnFloor(floorId, rawRack);
  if (!rack) return null;

  const shelfId = normalizeShelfId(rawShelf);
  const graph = { ...floor.graph, obstacles: floor.racks };
  const pathResult = findShortestPathAStar(
    graph,
    graph.startNodeId,
    rack.accessNode,
  );

  if (!pathResult) return null;
  const groundFloor = FLOOR_DEFINITIONS.ground;
  const groundAccessPath =
    floorId === 'ground'
      ? pathResult
      : findShortestPathAStar(
          { ...groundFloor.graph, obstacles: groundFloor.racks },
          groundFloor.graph.startNodeId,
          'g-stairs',
        );
  if (!groundAccessPath) return null;

  const namedWaypoints = pathResult.nodes
    .map((n) => n.label)
    .filter(Boolean);
  const groundWaypoints = groundAccessPath.nodes
    .map((node) => node.label)
    .filter(Boolean);

  const routeBreadcrumbs =
    floorId === 'ground'
      ? namedWaypoints
      : [
          ...new Set([
            'Main Entrance (Ground Floor)',
            ...groundWaypoints,
            ...namedWaypoints,
          ]),
        ];
  const routeWaypoints = [
    ...new Set(
      pathResult.nodes
        .slice(1, -1)
        .map((node) => node.label)
        .filter(Boolean),
    ),
  ];

  const steps = [];
  if (floorId === 'ground') {
    steps.push('Start at the Ground Floor Main Entrance.');
    steps.push('Walk straight ahead into the Main Aisle.');
  } else {
    steps.push('Start at the Ground Floor Main Entrance.');
    steps.push(
      'Follow the Ground Floor Main Aisle to the Stairs & Lift hub.',
    );
    steps.push(
      `Take the stairs or lift to the ${floor.name}.`,
    );
    steps.push(
      `Exit the ${floor.name} Stairs & Lift hub onto the ${floor.name} Main Aisle.`,
    );
  }

  routeWaypoints
    .filter((waypoint) => waypoint.toLowerCase() !== 'main aisle')
    .forEach((waypoint) => {
      steps.push(`Continue along ${waypoint} toward ${rack.label}.`);
    });
  if (
    !routeWaypoints.some(
      (waypoint) => waypoint.toLowerCase() === rack.aisleName.toLowerCase(),
    )
  ) {
    steps.push(`Continue along ${rack.aisleName} to ${rack.label}.`);
  }
  steps.push(`Stop at ${rack.label} (${rack.side}).`);

  if (shelfId) {
    const shelfMeta = SHELF_LEVELS.find((s) => s.id === shelfId);
    steps.push(
      `Locate ${shelfMeta ? shelfMeta.label : `Shelf ${shelfId}`} on ${rack.label}.`,
    );
  }

  return {
    floor,
    rack,
    shelfId,
    isMultiFloor: floorId !== 'ground',
    floorSegments:
      floorId === 'ground'
        ? [{ floorId: 'ground', nodes: pathResult.nodes }]
        : [
            { floorId: 'ground', nodes: groundAccessPath.nodes },
            { floorId, nodes: pathResult.nodes },
          ],
    verticalTransition:
      floorId === 'ground'
        ? null
        : {
            fromFloorId: 'ground',
            fromNodeId: 'g-stairs',
            toFloorId: floorId,
            toNodeId: floor.entryPoint.id,
            via: 'Stairs & Lift',
          },
    points: pathResult.nodes,
    totalDistance:
      floorId === 'ground'
        ? pathResult.totalDistance
        : groundAccessPath.totalDistance + pathResult.totalDistance,
    routeBreadcrumbs,
    steps,
  };
}
