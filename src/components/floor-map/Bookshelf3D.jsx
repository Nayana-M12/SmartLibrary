import React from 'react';
import { formatRackCode } from './navigationGraph';
import { Html } from '@react-three/drei';
import { SHELF_LEVELS } from './floorLayouts';
import {
  createBookLayout,
  SHELF_BOARD_THICKNESS,
  SHELF_Y_POSITIONS,
} from './bookshelfGeometry';
import { rackSceneDimensions, toScenePosition } from './library3dUtils';

const BOOK_COLORS = [
  '#bc7650',
  '#4d8390',
  '#c09a5b',
  '#617b60',
  '#8b647e',
  '#7188a3',
  '#ba604c',
  '#597d78',
  '#8d7a53',
];

function shelfNumber(shelfId) {
  return shelfId.replace(/^S/i, 'S-0');
}

export function Bookshelf3D({
  floorId,
  rack,
  sectionName,
  books = [],
  selected = false,
  sectionHighlighted = false,
  selectedShelfId = '',
  selectedBookId = '',
  selectedVolumeId = '',
  dimmed = false,
  onRackSelect,
  onSelectBook,
}) {
  const [x, y, z] = toScenePosition(
    { x: rack.x + rack.w / 2, y: rack.y + rack.h / 2 },
    floorId,
    0.02,
  );
  const { length, depth } = rackSceneDimensions(rack);
  const sideX = length / 2 - 0.045;
  const materialOpacity = dimmed ? 0.19 : 1;
  const isSelected = (book) =>
    Boolean(
      book &&
      selectedBookId &&
      String(book.id || book.bookId) === String(selectedBookId),
    );
  const handleRackClick = (event) => {
    event.stopPropagation();
    onRackSelect?.({ floorId, rack });
  };

  return (
    <group
      position={[x, y, z]}
      onClick={handleRackClick}
      onPointerOver={(event) => {
        event.stopPropagation();
        event.object.userData.previousCursor = document.body.style.cursor;
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={(event) => {
        event.stopPropagation();
        document.body.style.cursor =
          event.object.userData.previousCursor || '';
      }}
    >
      <mesh position={[0, 0.09, 0]} castShadow receiveShadow>
        <boxGeometry args={[length, 0.12, depth]} />
        <meshStandardMaterial
          color={selected ? '#b98750' : '#75563d'}
          roughness={0.72}
          transparent={dimmed}
          opacity={materialOpacity}
        />
      </mesh>
      <mesh position={[0, 1.92, 0]} castShadow receiveShadow>
        <boxGeometry args={[length, 0.1, depth]} />
        <meshStandardMaterial
          color="#75563d"
          roughness={0.68}
          transparent={dimmed}
          opacity={materialOpacity}
        />
      </mesh>
      <mesh
        position={[0, 0.99, depth / 2 - 0.025]}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[length, 1.82, 0.05]} />
        <meshStandardMaterial
          color={sectionHighlighted ? '#735a43' : '#644b38'}
          roughness={0.76}
          metalness={0.08}
          transparent={dimmed}
          opacity={materialOpacity}
        />
      </mesh>
      {[-sideX, sideX].map((side) => (
        <mesh key={side} position={[side, 0.99, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.075, 1.94, depth]} />
          <meshStandardMaterial
            color={selected ? '#a57b4e' : '#96724e'}
            roughness={0.62}
            transparent={dimmed}
            opacity={materialOpacity}
          />
        </mesh>
      ))}
      {selected && (
        <mesh position={[0, 0.99, 0]}>
          <boxGeometry args={[length + 0.12, 1.98, depth + 0.1]} />
          <meshBasicMaterial
            color="#22d3ee"
            wireframe
            transparent
            opacity={0.72}
          />
        </mesh>
      )}

      {SHELF_LEVELS.map((shelf, shelfIndex) => {
        const shelfY = SHELF_Y_POSITIONS[shelfIndex];
        const isTargetShelf = selected && selectedShelfId === shelf.id;
        const shelfBooks = books.filter(
          (book) =>
            String(book.shelf || '').toUpperCase() === shelf.id.toUpperCase(),
        );
        const bookLayout = createBookLayout(
          rack.id,
          shelf.id,
          length,
          depth,
        );
        const bookSlots = new Map();
        shelfBooks.forEach((book, bookIndex) => {
          const slot = Math.min(
            bookLayout.length - 1,
            Math.floor(((bookIndex + 1) * bookLayout.length) / (shelfBooks.length + 1)),
          );
          bookSlots.set(slot, book);
        });

        return (
          <group key={shelf.id}>
            <mesh position={[0, shelfY, 0]} castShadow receiveShadow>
              <boxGeometry
                args={[
                  length - 0.06,
                  SHELF_BOARD_THICKNESS,
                  depth - 0.025,
                ]}
              />
              <meshStandardMaterial
                color={isTargetShelf ? '#fbbf24' : '#bc976a'}
                emissive={isTargetShelf ? '#f59e0b' : '#000000'}
                emissiveIntensity={isTargetShelf ? 1.8 : 0}
                roughness={0.48}
                transparent={dimmed}
                opacity={materialOpacity}
              />
            </mesh>
            <mesh
              position={[-length / 2 + 0.18, shelfY + 0.055, -depth / 2 - 0.014]}
            >
              <boxGeometry args={[0.3, 0.1, 0.025]} />
              <meshStandardMaterial
                color={isTargetShelf ? '#854d0e' : '#263c43'}
                emissive={isTargetShelf ? '#ca8a04' : '#000000'}
                emissiveIntensity={isTargetShelf ? 0.75 : 0}
                roughness={0.45}
                transparent={dimmed}
                opacity={materialOpacity}
              />
            </mesh>
            <Html
              position={[-length / 2 + 0.18, shelfY + 0.055, -depth / 2 - 0.032]}
              center
              distanceFactor={9}
              style={{ pointerEvents: 'none', opacity: dimmed ? 0.2 : 1 }}
            >
              <span
                className={`library-shelf-edge-label${isTargetShelf ? ' is-selected' : ''}`}
              >
                {shelfNumber(shelf.id)}
              </span>
            </Html>

            {bookLayout.map((bookPose, bookIndex) => {
              const book = bookSlots.get(bookIndex);
              const selectedBook = isSelected(book);
              const volumeId = `${rack.id}:${shelf.id}:${bookIndex}`;
              const selectedVolume = selectedVolumeId === volumeId;
              const layFlat = !book && bookIndex % 13 === 0;
              const frontZ = bookPose.z - bookPose.depth / 2 - 0.006;
              const bodyColor = selectedBook
                ? '#facc15'
                : selectedVolume
                  ? '#67e8f9'
                  : BOOK_COLORS[bookPose.colorIndex];
              return (
                <group
                  key={`${shelf.id}-book-${bookIndex}`}
                  position={[
                    bookPose.x,
                    layFlat
                      ? bookPose.y - bookPose.height / 2
                      : bookPose.y,
                    bookPose.z,
                  ]}
                  rotation={[0, 0, bookPose.rotation]}
                  onClick={(event) => {
                    event.stopPropagation();
                    if (book) {
                      onSelectBook?.(book);
                    } else if (!book) {
                      onRackSelect?.({
                        floorId,
                        rack,
                        shelfId: shelf.id,
                        volumeId,
                        volumeLabel: `Illustrative volume ${String(bookIndex + 1).padStart(2, '0')}`,
                      });
                    }
                  }}
                >
                  {layFlat ? (
                    <>
                      {[0.019, 0.058].map((stackY, stackIndex) => (
                        <mesh
                          key={stackY}
                          position={[0, stackY, 0]}
                          castShadow
                        >
                          <boxGeometry
                            args={[
                              bookPose.width * 0.88,
                              0.035,
                              bookPose.depth * (stackIndex ? 0.78 : 0.88),
                            ]}
                          />
                          <meshStandardMaterial
                            color={BOOK_COLORS[(bookPose.colorIndex + stackIndex) % BOOK_COLORS.length]}
                            roughness={0.78}
                            transparent={dimmed}
                            opacity={materialOpacity}
                          />
                        </mesh>
                      ))}
                    </>
                  ) : (
                    <mesh castShadow>
                      <boxGeometry
                        args={[bookPose.width, bookPose.height, bookPose.depth]}
                      />
                      <meshStandardMaterial
                        color={bodyColor}
                        emissive={
                          selectedBook
                            ? '#eab308'
                            : selectedVolume
                              ? '#0891b2'
                              : '#000000'
                        }
                        emissiveIntensity={selectedBook || selectedVolume ? 0.7 : 0}
                        roughness={0.78}
                        transparent={dimmed}
                        opacity={materialOpacity}
                      />
                    </mesh>
                  )}
                  {!layFlat && bookIndex % 3 === 0 && (
                    <mesh position={[0, -bookPose.height * 0.29, frontZ - bookPose.z]}>
                      <boxGeometry
                        args={[
                          bookPose.width * 0.72,
                          0.018,
                          0.009,
                        ]}
                      />
                      <meshStandardMaterial
                        color="#e0be78"
                        metalness={0.38}
                        roughness={0.38}
                        transparent={dimmed}
                        opacity={materialOpacity}
                      />
                    </mesh>
                  )}
                  {(selectedBook || selectedVolume) && (
                    <>
                      <mesh>
                        <boxGeometry
                          args={[
                            bookPose.width + 0.008,
                            bookPose.height + 0.018,
                            bookPose.depth + 0.018,
                          ]}
                        />
                        <meshBasicMaterial
                          color={selectedBook ? '#22d3ee' : '#fde047'}
                          wireframe
                          transparent
                          opacity={0.9}
                        />
                      </mesh>
                      <Html
                        position={[0, bookPose.height / 2 + 0.13, frontZ - bookPose.z]}
                        center
                        distanceFactor={8}
                        style={{ pointerEvents: 'none' }}
                      >
                        <span className="library-selected-book-badge">
                          {selectedBook ? 'FOUND BOOK' : 'SELECTED VOLUME'}
                        </span>
                      </Html>
                    </>
                  )}
                </group>
              );
            })}
          </group>
        );
      })}

      <Html
        position={[0, 2.07, 0]}
        center
        distanceFactor={8}
        occlude
        style={{ pointerEvents: 'none', opacity: dimmed ? 0.25 : 1 }}
      >
        <div
          className={`library-rack-sign${selected ? ' is-selected' : ''}${sectionHighlighted ? ' is-section-highlighted' : ''}`}
        >
          <strong>{formatRackCode(rack.code)}</strong>
          {sectionName && <small>{sectionName}</small>}
        </div>
      </Html>
    </group>
  );
}
