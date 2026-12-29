import React from 'react';
import { Html, Line } from '@react-three/drei';
import { Quaternion, Vector3 } from 'three';
import { FLOOR_DEFINITIONS } from './floorLayouts';
import { formatRackCode, formatShelfId } from './navigationGraph';
import { FLOOR_ELEVATION, toScenePosition } from './library3dUtils';

function RouteArrow({ from, to }) {
  const direction = new Vector3(to[0] - from[0], 0, to[2] - from[2]);
  if (direction.lengthSq() < 0.0001) return null;
  direction.normalize();
  const quaternion = new Quaternion().setFromUnitVectors(
    new Vector3(0, 1, 0),
    direction,
  );
  const position = [
    from[0] + (to[0] - from[0]) * 0.7,
    from[1] + 0.12,
    from[2] + (to[2] - from[2]) * 0.7,
  ];

  return (
    <mesh position={position} quaternion={quaternion.toArray()}>
      <coneGeometry args={[0.09, 0.22, 3]} />
      <meshBasicMaterial color="#cffafe" />
    </mesh>
  );
}

function RouteStart({ position, label }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.035, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.14, 0.2, 28]} />
        <meshBasicMaterial color="#10b981" />
      </mesh>
      <mesh position={[0, 0.16, 0]}>
        <sphereGeometry args={[0.11, 18, 18]} />
        <meshStandardMaterial
          color="#10b981"
          emissive="#047857"
          emissiveIntensity={1.4}
        />
      </mesh>
      <Html position={[0, 0.42, 0]} center distanceFactor={10}>
        <span className="library-route-marker">{label}</span>
      </Html>
    </group>
  );
}

function RouteDestination({ position, rack, shelfId }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.16, 0]}>
        <sphereGeometry args={[0.14, 20, 20]} />
        <meshStandardMaterial
          color="#ef4444"
          emissive="#b91c1c"
          emissiveIntensity={1.6}
        />
      </mesh>
      <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.16, 0.24, 28]} />
        <meshBasicMaterial color="#ef4444" />
      </mesh>
      <Html position={[0, 0.46, 0]} center distanceFactor={10}>
        <span className="library-destination-marker">
          {formatRackCode(rack.code)}
          {shelfId ? ` · ${formatShelfId(shelfId)}` : ''}
        </span>
      </Html>
    </group>
  );
}

export function NavigationPath3D({
  navigation,
  selectedFloorId,
  viewMode = 'building',
}) {
  if (!navigation) return null;

  const floorId = navigation.floor.id;
  const floorOnly = viewMode !== 'building';
  const destinationSegment = navigation.floorSegments?.find(
    (segment) => segment.floorId === floorId,
  );
  const groundSegment = navigation.floorSegments?.find(
    (segment) => segment.floorId === 'ground',
  );
  const destinationPoints = (destinationSegment?.nodes || navigation.points).map((point) =>
    toScenePosition(point, floorId, 0.12),
  );
  const entrancePoints = (groundSegment?.nodes || []).map((point) =>
    toScenePosition(point, 'ground', 0.12),
  );
  const stairsPosition = toScenePosition(
    FLOOR_DEFINITIONS.ground.graph.nodes['g-stairs'],
    'ground',
    0.12,
  );
  const destinationStairs = toScenePosition(
    destinationSegment?.nodes?.[0] ||
      FLOOR_DEFINITIONS[floorId].graph.nodes[
        FLOOR_DEFINITIONS[floorId].entryPoint.id
      ],
    floorId,
    0.12,
  );
  const isMultiFloor = floorId !== 'ground';
  const visibleStart = floorOnly
    ? destinationPoints[0]
    : isMultiFloor
      ? entrancePoints[0] || stairsPosition
      : destinationPoints[0] || stairsPosition;

  return (
    <group>
      {!floorOnly && isMultiFloor && entrancePoints.length > 1 && (
        <Line
          points={entrancePoints}
          color="#34d399"
          lineWidth={3}
          dashed
          dashSize={0.12}
          gapSize={0.08}
          transparent
          opacity={selectedFloorId === 'ground' ? 0.95 : 0.55}
        />
      )}
      {!floorOnly && isMultiFloor && (
        <>
          <Line
            points={[
              stairsPosition,
              [
                stairsPosition[0],
                FLOOR_ELEVATION * (floorId === 'first' ? 1 : 2) + 0.12,
                stairsPosition[2],
              ],
            ]}
            color="#a78bfa"
            lineWidth={3}
            dashed
            dashSize={0.12}
            gapSize={0.08}
          />
          <Line
            points={[
              [
                stairsPosition[0],
                FLOOR_ELEVATION * (floorId === 'first' ? 1 : 2) + 0.12,
                stairsPosition[2],
              ],
              destinationStairs,
            ]}
            color="#a78bfa"
            lineWidth={3}
            dashed
            dashSize={0.12}
            gapSize={0.08}
          />
          {Array.from(
            { length: Math.max(1, ['ground', 'first', 'second'].indexOf(floorId)) },
            (_, index) => index + 1,
          ).map((floorIndex) => (
            <group
              key={floorIndex}
              position={[
                stairsPosition[0],
                FLOOR_ELEVATION * floorIndex + 0.12,
                stairsPosition[2],
              ]}
            >
              <mesh position={[0, 0.16, 0]}>
                <coneGeometry args={[0.14, 0.28, 4]} />
                <meshBasicMaterial color="#c4b5fd" />
              </mesh>
              <Html position={[0.48, 0.16, 0]} center distanceFactor={13}>
                <span className="library-lift-level">
                  {FLOOR_DEFINITIONS[floorIndex === 1 ? 'first' : 'second'].name.toUpperCase()}
                </span>
              </Html>
            </group>
          ))}
        </>
      )}
      {destinationPoints.length > 1 && (
        <>
          <Line
            points={destinationPoints}
            color="#38bdf8"
            lineWidth={12}
            transparent
            opacity={floorOnly || selectedFloorId === floorId ? 0.45 : 0.28}
          />
          <Line
            points={destinationPoints}
            color="#0284c7"
            lineWidth={6}
            transparent
            opacity={floorOnly || selectedFloorId === floorId ? 1 : 0.7}
          />
          {destinationPoints.slice(0, -1).map((point, index) => (
            <RouteArrow
              key={`${point[0]}-${point[2]}`}
              from={point}
              to={destinationPoints[index + 1]}
            />
          ))}
        </>
      )}
      {visibleStart && (
        <RouteStart
          position={visibleStart}
          label={
            floorId === 'ground'
              ? 'START · ENTRANCE'
              : floorOnly
                ? 'START · FLOOR ACCESS'
                : 'START · ENTRANCE'
          }
        />
      )}
      {destinationPoints.length > 0 && (
        <RouteDestination
          position={destinationPoints[destinationPoints.length - 1]}
          rack={navigation.rack}
          shelfId={navigation.shelfId}
        />
      )}
    </group>
  );
}
