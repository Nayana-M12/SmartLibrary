import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { Html, Line, OrbitControls } from '@react-three/drei';
import { FLOOR_DEFINITIONS } from './floorLayouts';
import { LIBRARY_MOCK_BOOKS, LIBRARY_SECTIONS } from './libraryMockData';
import { normalizeFloorId, normalizeRackCode } from './navigationGraph';
import {
  FLOOR_ELEVATION,
  FLOOR_DEPTH_SCALE,
  FLOOR_WIDTH_SCALE,
  toScenePosition,
} from './library3dUtils';
import { Bookshelf3D } from './Bookshelf3D';
import { NavigationPath3D } from './NavigationPath3D';

const FLOOR_COLORS = {
  entrance: '#2f8e7a',
  desk: '#537e9d',
  reading: '#78669a',
  stairs: '#3c8981',
};

function CameraControlsBridge({
  selectedFloorId,
  viewMode,
  onControlsReady,
}) {
  const camera = useThree((state) => state.camera);
  const viewportSize = useThree((state) => state.size);
  const controlsRef = useRef(null);
  const viewportAspect =
    viewportSize.width / Math.max(viewportSize.height, 1);
  const floorIndex = Math.max(
    0,
    ['ground', 'first', 'second'].indexOf(selectedFloorId),
  );
  const floorY = floorIndex * FLOOR_ELEVATION;
  const targetY = viewMode === 'building' ? 2.45 : floorY + 0.55;
  const previousViewMode = useRef(viewMode);

  const setCameraPreset = useCallback((mode) => {
    if (!controlsRef.current) return;
    const target = controlsRef.current.target;
    const isFloorView = mode !== 'building';
    const targetX = isFloorView ? 0 : -1.8;
    target.set(targetX, isFloorView ? floorY + 0.55 : 2.45, 0);
    if (isFloorView) {
      const elevation = Math.PI / 3;
      const verticalSpan =
        5.45 * FLOOR_DEPTH_SCALE * Math.sin(elevation) +
        3.2 * Math.cos(elevation);
      const horizontalSpan = 9.2 * FLOOR_WIDTH_SCALE;
      const frameSpan = Math.max(
        verticalSpan,
        horizontalSpan / Math.max(viewportAspect, 0.1),
      );
      const distance =
        frameSpan / (2 * Math.tan((camera.fov * Math.PI) / 360) * 0.9);
      camera.position.set(
        0,
        target.y + distance * Math.sin(elevation),
        -distance * Math.cos(elevation),
      );
    } else {
      const elevation = 0.4;
      const horizontalSpan =
        2 * Math.max(8.15 - targetX, 8.15 + targetX);
      const verticalSpan =
        5.45 * FLOOR_DEPTH_SCALE * elevation +
        5.55 * Math.sqrt(1 - elevation ** 2);
      const frameSpan = Math.max(
        verticalSpan,
        horizontalSpan / Math.max(viewportAspect, 0.1),
      );
      const distance =
        frameSpan / (2 * Math.tan((camera.fov * Math.PI) / 360) * 0.9);
      const sideFactor = 0.08;
      camera.position.set(
        target.x - distance * sideFactor,
        target.y + distance * elevation,
        target.z -
          distance * Math.sqrt(1 - elevation ** 2 - sideFactor ** 2),
      );
    }
    camera.lookAt(target);
    controlsRef.current.update();
  }, [camera, floorY, viewportAspect]);

  useEffect(() => {
    const api = {
      zoomIn() {
        const target = controlsRef.current?.target;
        if (!target) return;
        camera.position.sub(target).multiplyScalar(0.86).add(target);
        controlsRef.current?.update();
      },
      zoomOut() {
        const target = controlsRef.current?.target;
        if (!target) return;
        camera.position.sub(target).multiplyScalar(1.16).add(target);
        controlsRef.current?.update();
      },
      reset() {
        setCameraPreset(viewMode);
      },
      fit: () => setCameraPreset(viewMode),
    };
    onControlsReady(api);
  }, [camera, onControlsReady, setCameraPreset, viewMode]);

  useEffect(() => {
    if (!controlsRef.current) return;
    const target = controlsRef.current.target;
    if (viewMode === 'building') {
      if (previousViewMode.current !== 'building') {
        setCameraPreset('building');
      } else {
        const shift = targetY - target.y;
        camera.position.set(
          camera.position.x,
          camera.position.y + shift,
          camera.position.z,
        );
        target.set(-1.8, targetY, 0);
        controlsRef.current.update();
      }
    } else {
      setCameraPreset(viewMode);
    }
    previousViewMode.current = viewMode;
  }, [camera, selectedFloorId, setCameraPreset, targetY, viewMode]);

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      enablePan
      minDistance={viewMode === 'building' ? 6 : 8}
      maxDistance={32}
      minPolarAngle={viewMode === 'building' ? 0 : 0.2}
      maxPolarAngle={Math.PI / 2.05}
      target={viewMode === 'building' ? [-1.8, targetY, 0] : [0, targetY, 0]}
    />
  );
}

function ZoneLabel({ position, title, subtitle, color, dimmed }) {
  return (
    <Html
      position={position}
      center
      distanceFactor={9}
      style={{ pointerEvents: 'none', opacity: dimmed ? 0.24 : 1 }}
    >
      <div className="library-zone-sign" style={{ '--zone-color': color }}>
        <span className="library-zone-dot" />
        <span>
          <strong>{title}</strong>
          {subtitle && <small>{subtitle}</small>}
        </span>
      </div>
    </Html>
  );
}

function ReadingTable({ position, dimmed, cubicle = false }) {
  const materialOpacity = dimmed ? 0.2 : 1;
  return (
    <group position={position}>
      <mesh position={[0, 0.43, 0]} castShadow>
        <boxGeometry args={[0.72, 0.07, 0.48]} />
        <meshStandardMaterial color="#9b7756" roughness={0.58} transparent={dimmed} opacity={materialOpacity} />
      </mesh>
      {[[-0.29, -0.17], [0.29, -0.17], [-0.29, 0.17], [0.29, 0.17]].map(
        ([x, z]) => (
          <mesh key={`${x}-${z}`} position={[x, 0.21, z]} castShadow>
            <boxGeometry args={[0.045, 0.42, 0.045]} />
            <meshStandardMaterial color="#6c5542" roughness={0.72} transparent={dimmed} opacity={materialOpacity} />
          </mesh>
        ),
      )}
      {[[-0.54, 0], [0.54, 0]].map(([x, z], index) => (
        <group key={x} position={[x, 0, z]}>
          <mesh position={[0, 0.22, 0]} castShadow>
            <boxGeometry args={[0.33, 0.1, 0.33]} />
            <meshStandardMaterial color={index ? '#557c80' : '#7d6651'} roughness={0.75} transparent={dimmed} opacity={materialOpacity} />
          </mesh>
          <mesh position={[0, 0.42, -0.13]} castShadow>
            <boxGeometry args={[0.33, 0.38, 0.06]} />
            <meshStandardMaterial color={index ? '#557c80' : '#7d6651'} roughness={0.75} transparent={dimmed} opacity={materialOpacity} />
          </mesh>
        </group>
      ))}
      <mesh position={[0.02, 0.49, 0]} rotation={[-0.2, 0, -0.12]}>
        <boxGeometry args={[0.2, 0.012, 0.15]} />
        <meshStandardMaterial color="#e9e4d4" transparent={dimmed} opacity={materialOpacity} />
      </mesh>
      {cubicle && (
        <mesh position={[-0.18, 0.68, 0]} castShadow>
          <boxGeometry args={[0.035, 0.36, 0.42]} />
          <meshStandardMaterial
            color="#607c80"
            roughness={0.72}
            transparent={dimmed}
            opacity={materialOpacity}
          />
        </mesh>
      )}
    </group>
  );
}

function ServiceCounter({ position, label, color, dimmed }) {
  const materialOpacity = dimmed ? 0.19 : 1;
  return (
    <group position={position}>
      <mesh position={[0, 0.47, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.9, 0.82, 0.36]} />
        <meshStandardMaterial color="#765a43" roughness={0.58} transparent={dimmed} opacity={materialOpacity} />
      </mesh>
      <mesh position={[0, 0.9, 0]}>
        <boxGeometry args={[0.98, 0.06, 0.42]} />
        <meshStandardMaterial color={color} roughness={0.35} metalness={0.15} transparent={dimmed} opacity={materialOpacity} />
      </mesh>
      <mesh position={[0, 0.97, 0.09]} castShadow>
        <boxGeometry args={[0.32, 0.025, 0.13]} />
        <meshStandardMaterial color="#313d43" roughness={0.38} transparent={dimmed} opacity={materialOpacity} />
      </mesh>
      <mesh position={[0, 1.02, -0.09]} castShadow>
        <boxGeometry args={[0.035, 0.11, 0.035]} />
        <meshStandardMaterial color="#68767a" metalness={0.48} roughness={0.35} transparent={dimmed} opacity={materialOpacity} />
      </mesh>
      <mesh position={[0, 1.2, -0.09]} castShadow>
        <boxGeometry args={[0.4, 0.27, 0.045]} />
        <meshStandardMaterial color="#303b40" roughness={0.42} transparent={dimmed} opacity={materialOpacity} />
      </mesh>
      <mesh position={[0, 1.2, -0.116]}>
        <boxGeometry args={[0.34, 0.2, 0.008]} />
        <meshStandardMaterial
          color="#61c8ca"
          emissive="#147d83"
          emissiveIntensity={dimmed ? 0.03 : 0.42}
          roughness={0.22}
          transparent={dimmed}
          opacity={materialOpacity}
        />
      </mesh>
      <ZoneLabel
        position={[0, 1.48, 0]}
        title={label}
        color={color}
        dimmed={dimmed}
      />
    </group>
  );
}

function StairAndElevator({ floorId, dimmed }) {
  const [x, y, z] = toScenePosition({ x: 820, y: 480 }, floorId, 0.1);
  const materialOpacity = dimmed ? 0.17 : 1;
  const stairCount = 10;

  return (
    <group>
      {Array.from({ length: stairCount }, (_, index) => (
        <mesh
          key={index}
          position={[x - 0.48 + index * 0.025, y + 0.1 + index * 0.115, z + index * 0.105]}
          castShadow
        >
          <boxGeometry args={[0.78, 0.09, 0.34]} />
          <meshStandardMaterial color={index % 2 ? '#a79a80' : '#c3b69a'} roughness={0.78} transparent={dimmed} opacity={materialOpacity} />
        </mesh>
      ))}
      {[-0.45, 0.35].map((railX) => (
        <Line
          key={railX}
          points={[
            [x + railX, y + 0.68, z - 0.08],
            [x + railX + 0.22, y + 1.58, z + 0.88],
          ]}
          color="#52666a"
          lineWidth={2.5}
          transparent
          opacity={materialOpacity}
        />
      ))}
      {[-0.44, 0.44].map((frameX) => (
        <mesh
          key={frameX}
          position={[x - 1.12 + frameX, y + 0.9, z - 0.43]}
          castShadow
        >
          <boxGeometry args={[0.07, 1.8, 0.13]} />
          <meshStandardMaterial color="#43585e" metalness={0.48} roughness={0.38} transparent={dimmed} opacity={materialOpacity} />
        </mesh>
      ))}
      <mesh position={[x - 1.12, y + 1.78, z - 0.43]} castShadow>
        <boxGeometry args={[0.95, 0.08, 0.13]} />
        <meshStandardMaterial color="#43585e" metalness={0.48} roughness={0.38} transparent={dimmed} opacity={materialOpacity} />
      </mesh>
      {[-0.2, 0.2].map((doorX) => (
        <mesh key={doorX} position={[x - 1.12 + doorX, y + 0.86, z - 0.5]}>
          <boxGeometry args={[0.38, 1.62, 0.045]} />
          <meshStandardMaterial
            color="#9dc5ca"
            roughness={0.28}
            metalness={0.3}
            transparent
            opacity={dimmed ? 0.2 : 0.8}
          />
        </mesh>
      ))}
      <ZoneLabel
        position={[x - 1.12, y + 1.98, z - 0.52]}
        title="STAIRS & LIFT"
        color="#5eead4"
        dimmed={dimmed}
      />
    </group>
  );
}

function Doorway({ position, dimmed, label }) {
  const opacity = dimmed ? 0.2 : 1;
  return (
    <group position={position}>
      {[-0.54, 0.54].map((x) => (
        <mesh key={x} position={[x, 0.45, 0]} castShadow>
          <boxGeometry args={[0.1, 0.9, 0.16]} />
          <meshStandardMaterial color="#8b735b" roughness={0.72} transparent={dimmed} opacity={opacity} />
        </mesh>
      ))}
      <mesh position={[0, 0.87, 0]} castShadow>
        <boxGeometry args={[1.18, 0.12, 0.16]} />
        <meshStandardMaterial color="#8b735b" roughness={0.72} transparent={dimmed} opacity={opacity} />
      </mesh>
      <mesh position={[-0.39, 0.4, 0.025]} rotation={[0, -0.48, 0]} castShadow>
        <boxGeometry args={[0.72, 0.78, 0.045]} />
        <meshStandardMaterial
          color="#8dc8c6"
          roughness={0.32}
          metalness={0.08}
          transparent
          opacity={dimmed ? 0.16 : 0.82}
        />
      </mesh>
      {[-1, 1].map((side) => (
        <group
          key={side}
          position={[side * 0.265, 0.4, -0.015]}
          rotation={[0, side * 0.22, 0]}
        >
          <mesh castShadow>
            <boxGeometry args={[0.51, 0.76, 0.045]} />
            <meshStandardMaterial
              color="#a9825a"
              roughness={0.56}
              transparent={dimmed}
              opacity={opacity}
            />
          </mesh>
          <mesh position={[0, 0.04, -0.025]}>
            <boxGeometry args={[0.35, 0.48, 0.008]} />
            <meshStandardMaterial
              color="#9ed3d2"
              roughness={0.2}
              metalness={0.12}
              transparent
              opacity={dimmed ? 0.12 : 0.56}
            />
          </mesh>
          <mesh position={[side < 0 ? 0.18 : -0.18, -0.02, -0.052]}>
            <sphereGeometry args={[0.025, 10, 10]} />
            <meshStandardMaterial
              color="#d6b46d"
              metalness={0.7}
              roughness={0.3}
              transparent={dimmed}
              opacity={opacity}
            />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 1.06, -0.075]}>
        <boxGeometry args={[0.78, 0.17, 0.035]} />
        <meshStandardMaterial
          color={label === 'EXIT' ? '#166534' : '#244653'}
          emissive={label === 'EXIT' ? '#22c55e' : '#000000'}
          emissiveIntensity={label === 'EXIT' && !dimmed ? 0.35 : 0}
          roughness={0.42}
          transparent={dimmed}
          opacity={opacity}
        />
      </mesh>
      <ZoneLabel
        position={[0, 1.32, -0.1]}
        title={label}
        color={label === 'EXIT' ? '#fca5a5' : '#34d399'}
        dimmed={dimmed}
      />
    </group>
  );
}

function AnchoredSign({ position, title, subtitle, color = '#67e8f9' }) {
  const width = Math.min(2.4, Math.max(1.25, title.length * 0.085));
  return (
    <group position={position}>
      <mesh position={[0, 0.68, 0]} castShadow>
        <boxGeometry args={[0.055, 1.25, 0.055]} />
        <meshStandardMaterial color="#8b735b" roughness={0.68} />
      </mesh>
      <mesh position={[0, 1.27, 0]} castShadow>
        <boxGeometry args={[width, 0.52, 0.1]} />
        <meshStandardMaterial color="#244653" roughness={0.5} />
      </mesh>
      <Html position={[0, 1.27, 0.06]} center distanceFactor={13}>
        <div className="library-zone-sign" style={{ '--zone-color': color }}>
          <span className="library-zone-dot" />
          <span>
            <strong>{title}</strong>
            {subtitle && <small>{subtitle}</small>}
          </span>
        </div>
      </Html>
    </group>
  );
}

function FloorTileGrid({ baseY, dimmed }) {
  const lines = useMemo(() => {
    const items = [];
    const y = baseY + 0.017;
    for (let x = -7.8; x <= 7.81; x += 0.9) {
      items.push([[x, y, -5.1], [x, y, 5.1]]);
    }
    for (let z = -5.1; z <= 5.11; z += 0.75) {
      items.push([[-7.8, y, z], [7.8, y, z]]);
    }
    return items;
  }, [baseY]);

  return (
    <group>
      {lines.map((points, index) => (
        <Line
          key={index}
          points={points}
          color="#b9b3a7"
          lineWidth={0.55}
          transparent
          opacity={dimmed ? 0.08 : 0.34}
        />
      ))}
    </group>
  );
}

function FloorPlate({ baseY, dimmed, viewMode }) {
  const widthScale = FLOOR_WIDTH_SCALE;
  const depthScale = FLOOR_DEPTH_SCALE;
  const halfWidth = (viewMode === 'building' ? 9.05 : 8.86) * widthScale / 2;
  const halfDepth = (viewMode === 'building' ? 5.45 : 5.25) * depthScale / 2;
  const coreOpening = { xMin: 4.75, xMax: 7.25, zMin: -4.9, zMax: -2.85 };
  const rectangles =
    viewMode === 'building'
      ? [
          { xMin: -halfWidth, xMax: coreOpening.xMin, zMin: -halfDepth, zMax: halfDepth },
          { xMin: coreOpening.xMax, xMax: halfWidth, zMin: -halfDepth, zMax: halfDepth },
          { xMin: coreOpening.xMin, xMax: coreOpening.xMax, zMin: -halfDepth, zMax: coreOpening.zMin },
          { xMin: coreOpening.xMin, xMax: coreOpening.xMax, zMin: coreOpening.zMax, zMax: halfDepth },
        ]
      : [{ xMin: -halfWidth, xMax: halfWidth, zMin: -halfDepth, zMax: halfDepth }];
  const color = dimmed ? '#65727a' : '#aaa69a';
  const surfaceColor = dimmed ? '#71808a' : '#e7e2d6';

  return (
    <group>
      {rectangles.map((rect, index) => {
        const width = rect.xMax - rect.xMin;
        const depth = rect.zMax - rect.zMin;
        const centerX = (rect.xMin + rect.xMax) / 2;
        const centerZ = (rect.zMin + rect.zMax) / 2;
        if (width <= 0 || depth <= 0) return null;
        return (
          <group key={index}>
            <mesh position={[centerX, baseY - 0.08, centerZ]} receiveShadow>
              <boxGeometry args={[width, 0.16, depth]} />
              <meshStandardMaterial
                color={color}
                roughness={0.82}
                transparent={dimmed}
                opacity={dimmed ? 0.17 : 1}
              />
            </mesh>
            <mesh
              rotation={[-Math.PI / 2, 0, 0]}
              position={[centerX, baseY + 0.008, centerZ]}
              receiveShadow
            >
              <planeGeometry args={[width, depth]} />
              <meshStandardMaterial
                color={surfaceColor}
                roughness={0.78}
                transparent={dimmed}
                opacity={dimmed ? 0.17 : 1}
              />
            </mesh>
          </group>
        );
      })}
      {viewMode !== 'building' && <FloorTileGrid baseY={baseY} dimmed={dimmed} />}
    </group>
  );
}

function StructuralPillars({ baseY, dimmed }) {
  const positions = [
    [-8.02, -5.08], [8.02, -5.08],
    [-8.02, 0], [8.02, 0],
    [-8.02, 5.08], [8.02, 5.08],
  ];
  return (
    <group>
      {positions.map(([x, z]) => (
        <mesh
          key={`${x}-${z}`}
          position={[x, baseY + 0.43, z]}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[0.28, 0.9, 0.28]} />
          <meshStandardMaterial
            color="#85867f"
            roughness={0.84}
            transparent={dimmed}
            opacity={dimmed ? 0.2 : 1}
          />
        </mesh>
      ))}
    </group>
  );
}

function WindowBay({ position, dimmed }) {
  const opacity = dimmed ? 0.16 : 1;
  return (
    <group position={position}>
      <mesh>
        <boxGeometry args={[1.05 * FLOOR_WIDTH_SCALE, 0.4, 0.035]} />
        <meshStandardMaterial
          color="#77b9c5"
          emissive="#286875"
          emissiveIntensity={0.18}
          roughness={0.2}
          metalness={0.16}
          transparent
          opacity={dimmed ? 0.1 : 0.52}
        />
      </mesh>
      {[
        { position: [0, 0.22, 0], size: [1.15 * FLOOR_WIDTH_SCALE, 0.055, 0.09] },
        { position: [0, -0.22, 0], size: [1.15 * FLOOR_WIDTH_SCALE, 0.055, 0.09] },
        { position: [-1.05 * FLOOR_WIDTH_SCALE / 2, 0, 0], size: [0.055, 0.48, 0.09] },
        { position: [1.05 * FLOOR_WIDTH_SCALE / 2, 0, 0], size: [0.055, 0.48, 0.09] },
        { position: [0, 0, 0], size: [0.035, 0.4, 0.09] },
      ].map(({ position: framePosition, size }, index) => (
        <mesh key={index} position={framePosition} castShadow>
          <boxGeometry args={size} />
          <meshStandardMaterial
            color="#40545a"
            metalness={0.45}
            roughness={0.38}
            transparent={dimmed}
            opacity={opacity}
          />
        </mesh>
      ))}
    </group>
  );
}

function CatalogueStation({ position, dimmed }) {
  const opacity = dimmed ? 0.2 : 1;
  return (
    <group position={position}>
      <mesh position={[0, 0.7, 0]} castShadow>
        <boxGeometry args={[0.9, 0.08, 0.58]} />
        <meshStandardMaterial color="#8b6848" roughness={0.62} transparent={dimmed} opacity={opacity} />
      </mesh>
      {[-0.37, 0.37].map((x) => (
        <mesh key={x} position={[x, 0.35, 0]} castShadow>
          <boxGeometry args={[0.055, 0.68, 0.055]} />
          <meshStandardMaterial color="#5f4c3b" roughness={0.76} transparent={dimmed} opacity={opacity} />
        </mesh>
      ))}
      <mesh position={[0, 0.99, 0.04]} castShadow>
        <boxGeometry args={[0.48, 0.34, 0.055]} />
        <meshStandardMaterial color="#273a42" roughness={0.42} transparent={dimmed} opacity={opacity} />
      </mesh>
      <mesh position={[0, 1, 0.009]}>
        <boxGeometry args={[0.4, 0.25, 0.008]} />
        <meshStandardMaterial
          color="#4ebbc2"
          emissive="#147d83"
          emissiveIntensity={dimmed ? 0.03 : 0.46}
          roughness={0.22}
          transparent={dimmed}
          opacity={opacity}
        />
      </mesh>
      <mesh position={[0, 0.76, -0.13]} rotation={[-0.08, 0, 0]}>
        <boxGeometry args={[0.25, 0.018, 0.16]} />
        <meshStandardMaterial color="#242e32" roughness={0.42} transparent={dimmed} opacity={opacity} />
      </mesh>
      <ZoneLabel
        position={[0, 1.24, 0.04]}
        title="CATALOGUE"
        color="#67e8f9"
        dimmed={dimmed}
      />
    </group>
  );
}

function PeriodicalStand({ position, dimmed }) {
  const covers = ['#c77a50', '#5c8591', '#beaa64', '#8e6b8d', '#66845f', '#b75d4c'];
  const opacity = dimmed ? 0.2 : 1;
  return (
    <group position={position}>
      <mesh position={[0, 0.52, 0]} castShadow>
        <boxGeometry args={[0.84, 0.08, 0.44]} />
        <meshStandardMaterial color="#75563d" roughness={0.68} transparent={dimmed} opacity={opacity} />
      </mesh>
      <mesh position={[0, 0.86, 0.12]} castShadow>
        <boxGeometry args={[0.84, 0.58, 0.055]} />
        <meshStandardMaterial color="#75563d" roughness={0.68} transparent={dimmed} opacity={opacity} />
      </mesh>
      {covers.map((color, index) => (
        <mesh
          key={index}
          position={[-0.31 + (index % 3) * 0.31, 0.61 + Math.floor(index / 3) * 0.025, -0.12]}
          rotation={[-0.15, 0, (index % 2 ? 1 : -1) * 0.025]}
          castShadow
        >
          <boxGeometry args={[0.22, 0.018, 0.29]} />
          <meshStandardMaterial color={color} roughness={0.72} transparent={dimmed} opacity={opacity} />
        </mesh>
      ))}
      <ZoneLabel
        position={[0, 1.26, 0.12]}
        title="NEWSPAPERS"
        color="#fbbf24"
        dimmed={dimmed}
      />
    </group>
  );
}

function FloorSelectionOutline({ baseY }) {
  const halfWidth = 9.05 * FLOOR_WIDTH_SCALE / 2;
  const halfDepth = 5.45 * FLOOR_DEPTH_SCALE / 2;
  const y = baseY + 0.025;
  const edge = 0.045;
  return (
    <group>
      {[
        { position: [0, y, -halfDepth], size: [halfWidth * 2, 0.04, edge] },
        { position: [0, y, halfDepth], size: [halfWidth * 2, 0.04, edge] },
        { position: [-halfWidth, y, 0], size: [edge, 0.04, halfDepth * 2] },
        { position: [halfWidth, y, 0], size: [edge, 0.04, halfDepth * 2] },
      ].map(({ position, size }, index) => (
        <mesh key={index} position={position}>
          <boxGeometry args={size} />
          <meshBasicMaterial color="#22d3ee" transparent opacity={0.86} />
        </mesh>
      ))}
    </group>
  );
}

function BuildingEnvelope() {
  const width = 9.05 * FLOOR_WIDTH_SCALE;
  const depth = 5.45 * FLOOR_DEPTH_SCALE;
  const halfWidth = width / 2;
  const halfDepth = depth / 2;
  const top = FLOOR_ELEVATION * 2 + 1.18;
  const concrete = '#7f837f';
  const metal = '#3a5057';
  const floors = [0, 1, 2].map((index) => index * FLOOR_ELEVATION);

  return (
    <group>
      {[
        [-halfWidth, -halfDepth], [halfWidth, -halfDepth],
        [-halfWidth, halfDepth], [halfWidth, halfDepth],
      ].map(([x, z]) => (
        <mesh key={`${x}-${z}`} position={[x, top / 2 - 0.08, z]} castShadow>
          <boxGeometry args={[0.3, top, 0.3]} />
          <meshStandardMaterial color={concrete} roughness={0.82} />
        </mesh>
      ))}
      {floors.map((y) => (
        <group key={y}>
          <mesh position={[0, y - 0.02, -halfDepth - 0.08]} castShadow>
            <boxGeometry args={[width + 0.42, 0.18, 0.22]} />
            <meshStandardMaterial color="#686f70" roughness={0.7} />
          </mesh>
          <mesh position={[0, y - 0.02, halfDepth + 0.08]} castShadow>
            <boxGeometry args={[width + 0.42, 0.18, 0.22]} />
            <meshStandardMaterial color="#686f70" roughness={0.7} />
          </mesh>
          {[-halfWidth - 0.08, halfWidth + 0.08].map((x) => (
            <mesh key={x} position={[x, y - 0.02, 0]} castShadow>
              <boxGeometry args={[0.22, 0.18, depth + 0.42]} />
              <meshStandardMaterial color="#686f70" roughness={0.7} />
            </mesh>
          ))}
        </group>
      ))}
      <mesh position={[0, top + 0.02, -halfDepth - 0.08]} castShadow>
        <boxGeometry args={[width + 0.42, 0.24, 0.22]} />
        <meshStandardMaterial color={concrete} roughness={0.72} />
      </mesh>
      <mesh position={[0, top + 0.02, halfDepth + 0.08]} castShadow>
        <boxGeometry args={[width + 0.42, 0.24, 0.22]} />
        <meshStandardMaterial color={concrete} roughness={0.72} />
      </mesh>
      {[-halfWidth - 0.08, halfWidth + 0.08].map((x) => (
        <mesh key={x} position={[x, top + 0.02, 0]} castShadow>
          <boxGeometry args={[0.22, 0.24, depth + 0.42]} />
          <meshStandardMaterial color={concrete} roughness={0.72} />
        </mesh>
      ))}

      <group position={[-5.4, 0, -halfDepth - 0.12]}>
        <mesh position={[0, 1.35, -0.5]} castShadow receiveShadow>
          <boxGeometry args={[3.25, 0.12, 1.12]} />
          <meshStandardMaterial
            color="#91c8d0"
            roughness={0.22}
            metalness={0.24}
            transparent
            opacity={0.82}
          />
        </mesh>
        {[-1.34, 1.34].map((x) => (
          <mesh key={x} position={[x, 0.68, -0.5]} castShadow>
            <boxGeometry args={[0.09, 1.35, 0.09]} />
            <meshStandardMaterial color={metal} metalness={0.52} roughness={0.36} />
          </mesh>
        ))}
        <group position={[0, 1.82, 0.01]}>
          <mesh castShadow>
            <boxGeometry args={[3.1, 0.46, 0.14]} />
            <meshStandardMaterial color="#173c47" metalness={0.22} roughness={0.4} />
          </mesh>
          <Html position={[0, 0, 0.09]} center distanceFactor={13}>
            <span className="library-building-sign">SMART LIBRARY</span>
          </Html>
        </group>
      </group>

      {[
        { position: [-5.4, -0.08, -5.78], size: [2.55, 0.16, 0.28] },
        { position: [-5.4, -0.14, -6.08], size: [2.85, 0.12, 0.3] },
        { position: [-5.4, -0.18, -6.4], size: [3.15, 0.08, 0.32] },
      ].map(({ position, size }, index) => (
        <mesh key={index} position={position} receiveShadow>
          <boxGeometry args={size} />
          <meshStandardMaterial color={index === 0 ? '#b5afa3' : '#8b8c86'} roughness={0.88} />
        </mesh>
      ))}
    </group>
  );
}

function ConnectedVerticalCore() {
  const [stairsX, , stairsZ] = toScenePosition({ x: 820, y: 480 }, 'ground', 0);
  const elevatorX = stairsX - 1.12;
  const elevatorZ = stairsZ;
  const shaftHeight = FLOOR_ELEVATION * 2 + 1.72;
  const shaftCenterY = shaftHeight / 2;
  const glassMaterial = (
    <meshStandardMaterial
      color="#78bac4"
      roughness={0.2}
      metalness={0.18}
      transparent
      opacity={0.24}
      depthWrite={false}
    />
  );
  const metalMaterial = <meshStandardMaterial color="#43585e" metalness={0.55} roughness={0.34} />;
  const stairCount = 13;
  const stairRun = 1.72;
  const stairRise = (FLOOR_ELEVATION - 0.12) / stairCount;
  const firstStairX = stairsX + 0.08;

  return (
    <group>
      <group position={[elevatorX, 0, elevatorZ]}>
        <mesh position={[0, shaftCenterY, -0.58]}>
          <boxGeometry args={[0.98, shaftHeight, 0.045]} />
          {glassMaterial}
        </mesh>
        <mesh position={[-0.5, shaftCenterY, 0]}>
          <boxGeometry args={[0.045, shaftHeight, 1.16]} />
          {glassMaterial}
        </mesh>
        <mesh position={[0.5, shaftCenterY, 0]}>
          <boxGeometry args={[0.045, shaftHeight, 1.16]} />
          {glassMaterial}
        </mesh>
        <mesh position={[0, shaftCenterY, 0.58]}>
          <boxGeometry args={[0.98, shaftHeight, 0.045]} />
          {glassMaterial}
        </mesh>
        {[-0.49, 0.49].map((x) => [-0.56, 0.56].map((z) => (
          <mesh key={`${x}-${z}`} position={[x, shaftCenterY, z]}>
            <boxGeometry args={[0.075, shaftHeight + 0.08, 0.075]} />
            {metalMaterial}
          </mesh>
        )))}
        {[0, 1, 2].map((floorIndex) => {
          const floorY = floorIndex * FLOOR_ELEVATION;
          return (
            <group key={floorIndex}>
              <mesh position={[0, floorY + 0.86, -0.61]}>
                <boxGeometry args={[0.74, 1.62, 0.035]} />
                <meshStandardMaterial color="#56676a" metalness={0.34} roughness={0.42} />
              </mesh>
              {[-0.18, 0.18].map((doorX) => (
                <mesh key={doorX} position={[doorX, floorY + 0.86, -0.635]}>
                  <boxGeometry args={[0.35, 1.52, 0.025]} />
                  <meshStandardMaterial
                    color="#aecbd0"
                    roughness={0.24}
                    metalness={0.28}
                    transparent
                    opacity={0.8}
                  />
                </mesh>
              ))}
              <Html position={[0, floorY + 1.78, -0.7]} center distanceFactor={12}>
                <span className="library-lift-level">
                  {floorIndex === 0 ? 'LIFT · G' : `LIFT · ${floorIndex}`}
                </span>
              </Html>
            </group>
          );
        })}
      </group>

      {[0, 1].map((story) => {
        const direction = story === 0 ? 1 : -1;
        const startZ = stairsZ - 0.88 * direction;
        const baseY = story * FLOOR_ELEVATION;
        const endZ = startZ + direction * stairRun;
        const railLines = [-0.54, 0.54].map((offset) => [
          [firstStairX + offset, baseY + 0.8, startZ],
          [firstStairX + offset, baseY + FLOOR_ELEVATION - 0.08, endZ],
        ]);

        return (
          <group key={story}>
            {Array.from({ length: stairCount }, (_, step) => {
              const rise = baseY + 0.06 + (step + 0.5) * stairRise;
              const z = startZ + direction * ((step + 0.5) * stairRun / stairCount);
              return (
                <group key={step}>
                  <mesh position={[firstStairX, rise, z]} castShadow receiveShadow>
                    <boxGeometry args={[0.94, 0.055, stairRun / stairCount + 0.025]} />
                    <meshStandardMaterial color={step % 2 ? '#c6b99d' : '#ae9f83'} roughness={0.78} />
                  </mesh>
                  {[-0.47, 0.47].map((offset) => (
                    <mesh
                      key={offset}
                      position={[firstStairX + offset, rise + 0.42, z]}
                      castShadow
                    >
                      <boxGeometry args={[0.045, 0.84, 0.045]} />
                      {metalMaterial}
                    </mesh>
                  ))}
                </group>
              );
            })}
            {railLines.map((points, index) => (
              <Line
                key={index}
                points={points}
                color="#52666a"
                lineWidth={3}
              />
            ))}
            <mesh
              position={[firstStairX - 0.08, baseY + FLOOR_ELEVATION - 0.04, endZ + direction * 0.32]}
              castShadow
              receiveShadow
            >
              <boxGeometry args={[1.48, 0.12, 0.7]} />
              <meshStandardMaterial color="#b4ad9f" roughness={0.84} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

function FloorShell({
  floorId,
  selectedFloorId,
  selectedRackId,
  selectedShelfId,
  selectedBookId,
  selectedVolumeId,
  selectedSection,
  viewMode,
  onRackSelect,
  onSelectBook,
}) {
  const floor = FLOOR_DEFINITIONS[floorId];
  const dimmed = viewMode === 'building' && selectedFloorId !== floorId;
  const floorIndex = ['ground', 'first', 'second'].indexOf(floorId);
  const baseY = floorIndex * FLOOR_ELEVATION;
  const opacity = dimmed ? 0.17 : 1;
  const widthScale = FLOOR_WIDTH_SCALE;
  const depthScale = FLOOR_DEPTH_SCALE;
  const sections = LIBRARY_SECTIONS[floorId];
  const normalizedSelectedSection = selectedSection.trim().toLowerCase();
  const highlightedSection = sections.find(
    (section) =>
      normalizedSelectedSection &&
      (section.name.toLowerCase() === normalizedSelectedSection ||
        section.name.toLowerCase().includes(normalizedSelectedSection) ||
        normalizedSelectedSection.includes(section.name.toLowerCase())),
  );
  const highlightedRacks = new Set(highlightedSection?.rackIds || []);
  const frontWallMaterial = {
    color: viewMode === 'building' ? '#83b9c1' : '#a7a392',
    roughness: viewMode === 'building' ? 0.34 : 0.83,
    metalness: viewMode === 'building' ? 0.18 : 0,
    transparent: dimmed || viewMode === 'building',
    opacity: dimmed ? opacity : viewMode === 'building' ? 0.24 : 1,
    depthWrite: viewMode !== 'building' && !dimmed,
  };

  return (
    <group>
      <FloorPlate baseY={baseY} dimmed={dimmed} viewMode={viewMode} />
      <StructuralPillars baseY={baseY} dimmed={dimmed} />
      {viewMode === 'building' && floorId === selectedFloorId && (
        <FloorSelectionOutline baseY={baseY} />
      )}

      {floor.corridors.map((corridor, index) => {
        const position = toScenePosition(
          {
            x: corridor.x + corridor.w / 2,
            y: corridor.y + corridor.h / 2,
          },
          floorId,
          0.025,
        );
        return (
          <mesh
            key={`${floorId}-corridor-${index}`}
            rotation={[-Math.PI / 2, 0, 0]}
            position={position}
          >
            <planeGeometry
              args={[
                (corridor.w / 100) * widthScale,
                (corridor.h / 100) * depthScale,
              ]}
            />
            <meshStandardMaterial
              color="#82b7ba"
              transparent
              opacity={dimmed ? 0.035 : 0.12}
              roughness={0.9}
            />
          </mesh>
        );
      })}

      <group>
        {floor.zones.map((zone) => {
          const position = toScenePosition(
            { x: zone.x + zone.w / 2, y: zone.y + zone.h / 2 },
            floorId,
            0.03,
          );
          const width = (zone.w / 100) * widthScale;
          const depth = (zone.h / 100) * depthScale;
          const zoneTitle =
            floorId === 'ground' && zone.type === 'desk'
              ? 'Reception & Issue / Return'
              : zone.label;
          return (
            <group key={zone.id}>
              {!(viewMode === 'building' && zone.type === 'stairs') && (
                <mesh
                  rotation={[-Math.PI / 2, 0, 0]}
                  position={position}
                >
                  <planeGeometry args={[width, depth]} />
                  <meshStandardMaterial
                    color={FLOOR_COLORS[zone.type] || '#64748b'}
                    transparent
                    opacity={dimmed ? 0.07 : zone.type === 'reading' ? 0.2 : 0.15}
                    roughness={0.72}
                  />
                </mesh>
              )}
              {zone.type === 'reading' && (
                <AnchoredSign
                  position={[
                    position[0] + width / 2 - 0.35,
                    baseY,
                    position[2] + depth / 2 - 0.35,
                  ]}
                  title={zoneTitle}
                  subtitle={zone.sublabel}
                  color={FLOOR_COLORS.reading}
                />
              )}
              {zone.type === 'reading' &&
                Array.from({ length: 4 }, (_, tableIndex) => {
                  const columns = width > 2.8 ? 3 : 2;
                  const row = Math.floor(tableIndex / columns);
                  const column = tableIndex % columns;
                  const xOffset =
                    (column - (Math.min(columns, 4) - 1) / 2) *
                    Math.min(1.14, width / columns);
                  const zOffset = (row - 0.5) * Math.min(0.75, depth / 2.5);
                  return (
                    <ReadingTable
                      key={`${zone.id}-table-${tableIndex}`}
                      position={[position[0] + xOffset, baseY, position[2] + zOffset]}
                      dimmed={dimmed}
                      cubicle={floorId === 'second' && tableIndex < 2}
                    />
                  );
                })}
              {zone.type === 'desk' && floorId !== 'ground' && (
                <ServiceCounter
                  position={[position[0], baseY, position[2] + 0.14]}
                  label={zone.sublabel}
                  color="#60a5fa"
                  dimmed={dimmed}
                />
              )}
            </group>
          );
        })}
      </group>

      <group>
        {floor.racks.map((rack) => {
          const rackSelected =
            floorId === selectedFloorId && rack.id === selectedRackId;
          const rackBooks = LIBRARY_MOCK_BOOKS.filter(
            (book) =>
              normalizeFloorId(book.floor) === floorId &&
              normalizeRackCode(book.rack) === normalizeRackCode(rack.code),
          );
          const sectionName =
            sections.find((section) => section.rackIds.includes(rack.id))
              ?.name || '';
          return (
            <Bookshelf3D
              key={rack.id}
              floorId={floorId}
              rack={rack}
              sectionName={sectionName}
              books={rackBooks}
              selected={rackSelected}
              sectionHighlighted={
                floorId === selectedFloorId && highlightedRacks.has(rack.id)
              }
              selectedShelfId={rackSelected ? selectedShelfId : ''}
              selectedBookId={rackSelected ? selectedBookId : ''}
              selectedVolumeId={rackSelected ? selectedVolumeId : ''}
              dimmed={dimmed}
              onRackSelect={onRackSelect}
              onSelectBook={onSelectBook}
            />
          );
        })}
      </group>

      <mesh position={[0, baseY + 0.45, 2.67 * depthScale]} castShadow>
        <boxGeometry args={[8.95 * widthScale, 0.9, 0.12]} />
        <meshStandardMaterial color="#a7a392" roughness={0.83} transparent={dimmed} opacity={opacity} />
      </mesh>
      <mesh position={[-4.43 * widthScale, baseY + 0.45, 0]} castShadow>
        <boxGeometry args={[0.12, 0.9, 5.2 * depthScale]} />
        <meshStandardMaterial color="#a7a392" roughness={0.83} transparent={dimmed} opacity={opacity} />
      </mesh>
      <mesh position={[4.43 * widthScale, baseY + 0.45, 0]} castShadow>
        <boxGeometry args={[0.12, 0.9, 5.2 * depthScale]} />
        <meshStandardMaterial color="#a7a392" roughness={0.83} transparent={dimmed} opacity={opacity} />
      </mesh>
      <mesh position={[-4.0 * widthScale, baseY + 0.45, -2.67 * depthScale]} castShadow>
        <boxGeometry args={[0.8 * widthScale, 0.9, 0.12]} />
        <meshStandardMaterial {...frontWallMaterial} />
      </mesh>
      <mesh position={[0, baseY + 0.45, -2.67 * depthScale]} castShadow>
        <boxGeometry args={[4.8 * widthScale, 0.9, 0.12]} />
        <meshStandardMaterial {...frontWallMaterial} />
      </mesh>
      <mesh position={[4.0 * widthScale, baseY + 0.45, -2.67 * depthScale]} castShadow>
        <boxGeometry args={[0.8 * widthScale, 0.9, 0.12]} />
        <meshStandardMaterial {...frontWallMaterial} />
      </mesh>
      {viewMode === 'building' && (
        <group>
          {[-3.6, -1.8, 0, 1.8, 3.6].map((x) => (
            <mesh
              key={x}
              position={[x, baseY + 0.45, -2.67 * depthScale]}
              castShadow
            >
              <boxGeometry args={[0.055, 0.9, 0.17]} />
              <meshStandardMaterial color="#41565c" metalness={0.42} roughness={0.4} />
            </mesh>
          ))}
          <mesh position={[0, baseY + 0.45, -2.67 * depthScale]}>
            <boxGeometry args={[8.7, 0.055, 0.17]} />
            <meshStandardMaterial color="#41565c" metalness={0.42} roughness={0.4} />
          </mesh>
        </group>
      )}
      <Doorway position={[-3.0 * widthScale, baseY, -2.64 * depthScale]} dimmed={dimmed} label={floorId === 'ground' ? 'MAIN ENTRANCE' : 'FLOOR ACCESS'} />
      {floorId === 'ground' && (
        <Doorway position={[3.0 * widthScale, baseY, -2.64 * depthScale]} dimmed={dimmed} label="EXIT" />
      )}
      {[-2.7, -0.9, 0.9, 2.7].map((windowX) => (
        <WindowBay
          key={windowX}
          position={[windowX * widthScale, baseY + 0.63, 2.59 * depthScale]}
          dimmed={dimmed}
        />
      ))}
      {floorId === 'ground' && (
        <>
          {[500, 575].map((x) => (
            <CatalogueStation
              key={x}
              position={toScenePosition({ x, y: 476 }, floorId, 0)}
              dimmed={dimmed}
            />
          ))}
          <PeriodicalStand
            position={toScenePosition({ x: 850, y: 250 }, floorId, 0)}
            dimmed={dimmed}
          />
        </>
      )}
      {floorId === 'first' && (
        <CatalogueStation
          position={toScenePosition({ x: 485, y: 460 }, floorId, 0)}
          dimmed={dimmed}
        />
      )}
      {floorId === 'ground' && (
        <>
          <ServiceCounter
            position={[-1.55 * widthScale, baseY, -1.86 * depthScale]}
            label="RECEPTION"
            color="#34d399"
            dimmed={dimmed}
          />
          <ServiceCounter
            position={[-0.42 * widthScale, baseY, -1.86 * depthScale]}
            label="LIBRARIAN · ISSUE / RETURN"
            color="#60a5fa"
            dimmed={dimmed}
          />
          {[-3.7, -3.08].map((seatX) => (
            <group key={seatX} position={[seatX * widthScale, baseY, -1.15 * depthScale]}>
              <mesh position={[0, 0.23, 0]} castShadow>
                <boxGeometry args={[0.48, 0.12, 0.4]} />
                <meshStandardMaterial color="#566f71" roughness={0.75} transparent={dimmed} opacity={opacity} />
              </mesh>
              <mesh position={[0, 0.52, -0.16]} castShadow>
                <boxGeometry args={[0.48, 0.48, 0.1]} />
                <meshStandardMaterial color="#566f71" roughness={0.75} transparent={dimmed} opacity={opacity} />
              </mesh>
            </group>
          ))}
          <ZoneLabel
            position={[-3.38 * widthScale, baseY + 0.9, -1.18 * depthScale]}
            title="WAITING LOUNGE"
            color="#c4b5fd"
            dimmed={dimmed}
          />
        </>
      )}

      {viewMode !== 'building' && (
        <StairAndElevator floorId={floorId} dimmed={dimmed} />
      )}
      <Html
        position={[-4.05 * widthScale, baseY + 0.12, 2.45 * depthScale]}
        center
        distanceFactor={12}
        style={{ pointerEvents: 'none', opacity: dimmed ? 0.25 : 1 }}
      >
        <span className="library-floor-number">{floor.name.toUpperCase()}</span>
      </Html>
    </group>
  );
}

function LibraryBuilding({
  selectedFloorId,
  navigation,
  selectedRackId,
  selectedShelfId,
  selectedBookId,
  selectedVolumeId,
  selectedSection,
  viewMode,
  onRackSelect,
  onSelectBook,
}) {
  const floors = useMemo(() => ['ground', 'first', 'second'], []);
  const visibleFloors =
    viewMode === 'building' ? floors : [selectedFloorId];
  const baseY =
    Math.max(0, floors.indexOf(selectedFloorId)) * FLOOR_ELEVATION;
  return (
    <group>
      {visibleFloors.map((floorId) => (
        <FloorShell
          key={floorId}
          floorId={floorId}
          selectedFloorId={selectedFloorId}
          selectedRackId={selectedRackId}
          selectedShelfId={selectedShelfId}
          selectedBookId={selectedBookId}
          selectedVolumeId={selectedVolumeId}
          selectedSection={selectedSection}
          viewMode={viewMode}
          onRackSelect={onRackSelect}
          onSelectBook={onSelectBook}
        />
      ))}
      {viewMode === 'building' && (
        <>
          <BuildingEnvelope />
          <ConnectedVerticalCore />
        </>
      )}
      <NavigationPath3D
        navigation={navigation}
        selectedFloorId={selectedFloorId}
        viewMode={viewMode}
      />
      <mesh
        position={[0, viewMode === 'building' ? -0.38 : baseY - 0.18, 0]}
        receiveShadow
      >
        <planeGeometry args={[80, 80]} />
        <meshStandardMaterial
          color={viewMode === 'building' ? '#101a26' : '#dce4e9'}
          roughness={0.96}
        />
      </mesh>
    </group>
  );
}

export function LibraryScene({
  selectedFloorId,
  navigation,
  selectedRackId = '',
  selectedShelfId = '',
  selectedBookId = '',
  selectedVolumeId = '',
  selectedSection = '',
  viewMode = 'building',
  onControlsReady,
  onRackSelect,
  onSelectBook,
}) {
  return (
    <Canvas
      shadows
      dpr={[1, 1.6]}
      camera={{
        position: [10, 8, 11],
        fov: 36,
        near: 0.1,
        far: 100,
      }}
      gl={{ antialias: true, alpha: false }}
      onCreated={({ gl }) => gl.setClearColor('#0a1320')}
    >
      <ambientLight intensity={0.72} />
      <hemisphereLight args={['#d9f2ff', '#3e3931', 1.05]} />
      <directionalLight
        position={[7, 12, 6]}
        intensity={2.1}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-left={-12}
        shadow-camera-right={12}
        shadow-camera-top={12}
        shadow-camera-bottom={-12}
        shadow-bias={-0.0002}
      />
      <pointLight position={[-4, 6, -2]} color="#4ab4bf" intensity={1.4} distance={17} />
      <pointLight position={[5, 5, 3]} color="#f0c98b" intensity={1.15} distance={16} />
      <LibraryBuilding
        selectedFloorId={selectedFloorId}
        navigation={navigation}
        selectedRackId={selectedRackId}
        selectedShelfId={selectedShelfId}
        selectedBookId={selectedBookId}
        selectedVolumeId={selectedVolumeId}
        selectedSection={selectedSection}
        viewMode={viewMode}
        onRackSelect={onRackSelect}
        onSelectBook={onSelectBook}
      />
      <CameraControlsBridge
        selectedFloorId={selectedFloorId}
        viewMode={viewMode}
        onControlsReady={onControlsReady}
      />
    </Canvas>
  );
}
