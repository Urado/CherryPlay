import React, { useMemo, useState } from 'react';

import { sortItemsByDisplayOrder } from '../../core/utils/playlist';
import { stripLastExtension } from '../../core/utils/string';
import type { PartyPlaylistData, PlayerItem } from '../../types';

const garlandCurves = [
  'M4 28 C53 72 98 62 126 32 S96 12 128 43 C176 88 272 66 302 37 S346 72 396 25',
  'M4 26 C65 87 90 18 123 40 C174 75 225 83 282 40 C312 17 269 4 282 33 S356 77 396 28',
  'M4 29 C56 80 90 26 126 51 S215 75 233 42 C252 7 211 14 232 44 S339 72 396 26',
];

const ornamentDrop = (index: number, count: number, row: number) => {
  if (count === 1) return 0;
  const x = (2 * index) / (count - 1) - 1;
  const wave = Math.sin(2.5 * Math.PI * x) * (row % 2 === 0 ? 1 : -1);
  return 1 - 0.82 * x * x + 0.18 * wave;
};

const revealTrackName = (name: HTMLDivElement | null) => {
  name?.scrollIntoView?.({ block: 'nearest' });
};

const Garland = ({ row }: { row: number }) => {
  const curve = garlandCurves[row % garlandCurves.length];
  return (
    <svg
      className="new-year-garland"
      viewBox="0 0 400 72"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path
        className="new-year-ribbon"
        d="M4 33 C53 9 75 71 132 48 S203 29 240 51 S300 67 336 37 S372 50 396 34"
      />
      <path
        className="new-year-ribbon-shadow"
        d="M4 35 C53 11 75 73 132 50 S203 31 240 53 S300 69 336 39 S372 52 396 36"
      />
      <path
        className="new-year-ribbon-highlight"
        d="M4 31 C53 7 75 69 132 46 S203 27 240 49 S300 65 336 35 S372 48 396 32"
      />
      <path className="new-year-beads" d={curve} />
      <path className="new-year-light-halo" d={curve} />
      <path className="new-year-lights" d={curve} />
      <path className="new-year-lights new-year-lights--warm" d={curve} />
    </svg>
  );
};

export interface NewYearPlaylistViewProps {
  playlist: PartyPlaylistData;
  currentTrackId?: string | null;
  playedTrackIds?: string[];
  disabledTrackIds?: string[];
  disabledGroupIds?: string[];
  isSessionActive?: boolean;
  className?: string;
  themeId?: string;
}

export const PlaylistView: React.FC<NewYearPlaylistViewProps> = ({
  playlist,
  currentTrackId = null,
  playedTrackIds = [],
  disabledTrackIds = [],
  disabledGroupIds = [],
  className = '',
  themeId = 'new-year',
}) => {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const tracks = useMemo(() => {
    const result: Array<{ item: PlayerItem; disabled: boolean }> = [];
    const visit = (items: PlayerItem[], groupDisabled: boolean): void => {
      for (const item of sortItemsByDisplayOrder(items)) {
        const disabled =
          groupDisabled ||
          (item.type === 'group'
            ? disabledGroupIds.includes(item.id)
            : disabledTrackIds.includes(item.id));
        if (item.type === 'track') result.push({ item, disabled });
        else if (item.items) visit(item.items, disabled);
      }
    };
    visit(playlist.items, false);
    return result;
  }, [playlist.items, disabledGroupIds, disabledTrackIds]);
  const sizes: number[] = [];
  for (let remaining = tracks.length; remaining > 0; ) {
    const size = Math.min(sizes.length + 1, 6, remaining);
    sizes.push(size);
    remaining -= size;
  }
  sizes.sort((a, b) => a - b);
  if (sizes.length < 3) sizes.unshift(0);
  while (sizes.length < 4) sizes.push(0);
  let cursor = 0;
  const balancedRows = sizes.map((size) => {
    const next = tracks.slice(cursor, cursor + size);
    cursor += size;
    return next;
  });
  let number = 0;
  return (
    <section
      className={`new-year-tree ${className}`}
      data-theme={themeId}
      aria-label="Плейлист на ёлке"
    >
      <div className="new-year-tree-star" aria-hidden="true">
        ★
      </div>
      {tracks.length === 0 ? (
        <div className="new-year-tree-empty">Плейлист пока пуст</div>
      ) : (
        <div className="new-year-tree-list">
          {balancedRows.map((row, rowIndex) => {
            const selected = row.find(({ item }) => item.id === expandedId);
            return (
              <div
                className="new-year-tier"
                key={rowIndex}
                style={
                  {
                    '--tier-width': `${30 + 14 * Math.min(rowIndex, 5)}%`,
                  } as React.CSSProperties
                }
              >
                <Garland row={rowIndex} />
                <div className="new-year-ornament-row">
                  {row.map(({ item, disabled }, index) => {
                    const trackNumber = disabled ? undefined : ++number;
                    const current = item.id === currentTrackId;
                    const played = playedTrackIds.includes(item.id);
                    const state = disabled
                      ? 'disabled'
                      : current
                        ? 'current'
                        : played
                          ? 'played'
                          : 'upcoming';
                    const expanded = expandedId === item.id;
                    const title = stripLastExtension(item.name) || item.name || 'Трек';
                    return (
                      <button
                        key={item.id}
                        className={`new-year-ornament new-year-ornament--${state}`}
                        style={
                          {
                            '--drop': ornamentDrop(index, row.length, rowIndex),
                          } as React.CSSProperties
                        }
                        type="button"
                        aria-expanded={expanded}
                        aria-label={`${title}, ${state === 'current' ? 'сейчас играет' : state === 'played' ? 'проигран' : state === 'disabled' ? 'отменён' : `трек ${trackNumber}`}`}
                        onClick={() =>
                          setExpandedId((active) => (active === item.id ? null : item.id))
                        }
                      >
                        <span className="new-year-ornament-hook" />
                        <span className="new-year-ornament-glass">
                          <span className="new-year-ornament-mark">
                            {state === 'current'
                              ? '▶'
                              : state === 'played'
                                ? '✓'
                                : state === 'disabled'
                                  ? '×'
                                  : trackNumber}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
                {selected && (
                  <div
                    key={selected.item.id}
                    ref={revealTrackName}
                    className="new-year-ornament-name"
                  >
                    {stripLastExtension(selected.item.name) || selected.item.name}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      <div className="new-year-tree-legend" aria-label="Обозначения">
        <span>▶ играет</span>
        <span>✓ сыгран</span>
        <span>№ впереди</span>
      </div>
    </section>
  );
};
