import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';

import { sortItemsByDisplayOrder } from '../../core/utils/playlist';
import { stripLastExtension } from '../../core/utils/string';
import type { PartyPlaylistData, PlayerItem } from '../../types';

const ornamentDrop = (index: number, count: number, row: number) => {
  if (count === 1) return 0.55;
  const x = (2 * index) / (count - 1) - 1;
  const tilt = x * (row % 2 === 0 ? 0.12 : -0.12);
  const seed = Math.sin((index + 1) * 127.1 + (row + 1) * 311.7) * 43758.5453;
  const variation = (seed - Math.floor(seed) - 0.5) * 0.55;
  return Math.max(0, 0.2 + 0.7 * (1 - x * x) + tilt + variation);
};

const garlandCurves = [
  'M4 28 C53 72 98 62 126 32 S96 12 128 43 C176 88 272 66 302 37 S346 72 396 25',
  'M4 26 C65 87 90 18 123 40 C174 75 225 83 282 40 C312 17 269 4 282 33 S356 77 396 28',
  'M4 29 C56 80 90 26 126 51 S215 75 233 42 C252 7 211 14 232 44 S339 72 396 26',
];

const Garland = ({ row }: { row: number }) => {
  const curve = garlandCurves[row % garlandCurves.length];
  return (
    <svg className="new-year-garland" viewBox="0 0 400 72" preserveAspectRatio="none" aria-hidden="true">
      <path className="new-year-ribbon" d="M4 33 C53 9 75 71 132 48 S203 29 240 49 S300 65 336 35 S372 48 396 32" />
      <path className="new-year-ribbon-shadow" d="M4 35 C53 11 75 73 132 50 S203 31 240 53 S300 69 336 39 S372 52 396 36" />
      <path className="new-year-ribbon-highlight" d="M4 31 C53 7 75 69 132 46 S203 27 240 49 S300 65 336 35 S372 48 396 32" />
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
  const [overviewOpen, setOverviewOpen] = useState(false);
  const [treeWidth, setTreeWidth] = useState(540);
  const [badgePosition, setBadgePosition] = useState({
    left: 8,
    top: 8,
    maxHeight: 240,
    maxWidth: 320,
    hidden: false,
  });
  const treeRef = useRef<HTMLElement | null>(null);
  const badgeRef = useRef<HTMLDivElement | null>(null);
  const ornamentRefs = useRef(new Map<string, HTMLButtonElement>());

  useLayoutEffect(() => {
    const tree = treeRef.current;
    if (!tree) return;

    const updateTreeWidth = () => setTreeWidth(tree.clientWidth);
    updateTreeWidth();
    const observer =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(updateTreeWidth);
    observer?.observe(tree);
    window.addEventListener('resize', updateTreeWidth);

    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', updateTreeWidth);
    };
  }, []);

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
  const rowGap = Math.max(2, treeWidth * 0.015);
  const getTierScale = (index: number, count: number) => {
    if (count === 1) return 0.65;
    if (count === 2) return 0.5 + 0.5 * index;
    return 0.3 + (0.7 * index) / (count - 1);
  };
  const getRowCapacity = (index: number, count: number) => {
    const branchWidth = treeWidth * getTierScale(index, count);
    const ornamentWidth = Math.max(44, Math.min(64, treeWidth * 0.145));
    return Math.max(
      1,
      Math.min(6, Math.floor((branchWidth + rowGap) / (ornamentWidth + rowGap))),
    );
  };
  let rowCount = tracks.length < 4 ? Math.max(1, tracks.length) : 4;
  let capacities = Array.from({ length: rowCount }, (_, index) =>
    getRowCapacity(index, rowCount),
  );
  while (capacities.reduce((total, size) => total + size, 0) < tracks.length) {
    rowCount += 1;
    capacities = Array.from({ length: rowCount }, (_, index) => getRowCapacity(index, rowCount));
  }
  const sizes = Array.from({ length: rowCount }, () => 0);
  if (tracks.length < rowCount) {
    const firstTrackRow = rowCount - tracks.length;
    for (let index = 0; index < tracks.length; index += 1) {
      sizes[firstTrackRow + index] = 1;
    }
  } else {
    sizes.fill(1);
    let remaining = tracks.length - rowCount;
    if (rowCount > 1 && remaining > 0 && capacities[1] > 1) {
      sizes[1] += 1;
      remaining -= 1;
    }
    if (rowCount > 2) {
      const added = Math.min(2, remaining, capacities[2] - 1);
      sizes[2] += added;
      remaining -= added;
    }
    for (let index = rowCount - 1; index >= 0 && remaining > 0; index -= 1) {
      const available = capacities[index] - sizes[index];
      const added = Math.min(available, remaining);
      sizes[index] += added;
      remaining -= added;
    }
  }
  let cursor = 0;
  const balancedRows = sizes.map((size) => {
    const next = tracks.slice(cursor, cursor + size);
    cursor += size;
    return next;
  });
  const apexBranchCount = 8;
  const bodyBranchCount = Math.max(4, rowCount * 3 + 1);
  const backdropBranchCount = apexBranchCount + bodyBranchCount;
  const firstBranchPosition = rowCount === 1 ? 0.3 : rowCount === 2 ? 0.2 : 0.16;
  const firstApexPosition = 0.015;
  const lastBranchPosition = rowCount === 1 ? 0.85 : (rowCount - 0.5) / rowCount;
  const backdropBranches = Array.from({ length: backdropBranchCount }, (_, index) => {
    const isApex = index < apexBranchCount;
    const apexProgress = index / (apexBranchCount - 1);
    const bodyProgress = (index - apexBranchCount) / (bodyBranchCount - 1);
    const rowPosition = isApex
      ? firstApexPosition + apexProgress * (firstBranchPosition - 0.01 - firstApexPosition)
      : firstBranchPosition + bodyProgress * (lastBranchPosition - firstBranchPosition);
    const maxScale = rowCount === 1 ? 0.85 : 1;
    const branchScale = 0.04 + (maxScale - 0.04) * Math.pow(rowPosition / lastBranchPosition, 0.85);
    return {
      position: `${rowPosition * 100}%`,
      width: `${branchScale * 100}%`,
      angle: `${Math.sin(index * 1.35) * 1.4}deg`,
      flip: index % 2 === 0 ? 1 : -1,
      layer: backdropBranchCount - index,
    };
  });
  let number = 0;
  const trackNumbers = new Map<string, number>();
  for (const { item, disabled } of tracks) {
    if (!disabled) trackNumbers.set(item.id, ++number);
  }
  const selectedTrack = tracks.find(({ item }) => item.id === expandedId);

  useLayoutEffect(() => {
    const tree = treeRef.current;
    const badge = badgeRef.current;
    const ornament = expandedId ? ornamentRefs.current.get(expandedId) : undefined;

    if (!tree || !badge || !ornament || !selectedTrack) return;

    const updateBadgePosition = () => {
      const treeBounds = tree.getBoundingClientRect();
      const ornamentBounds = ornament.getBoundingClientRect();
      const badgeBounds = badge.getBoundingClientRect();
      const scrollContainer = tree.closest('.party-display-main');
      const scrollBounds = scrollContainer?.getBoundingClientRect();
      const visibleLeft = Math.max(treeBounds.left, scrollBounds?.left ?? 0, 0);
      const visibleRight = Math.min(
        treeBounds.right,
        scrollBounds?.right ?? window.innerWidth,
        window.innerWidth,
      );
      const maxWidth = Math.max(40, visibleRight - visibleLeft - 16);
      const badgeWidth = Math.min(badgeBounds.width, maxWidth);
      const minLeft = visibleLeft - treeBounds.left + 8;
      const maxLeft = visibleRight - treeBounds.left - badgeWidth - 8;
      const desiredLeft =
        ornamentBounds.left - treeBounds.left + ornamentBounds.width / 2 - badgeWidth / 2;
      const left = Math.max(minLeft, Math.min(desiredLeft, maxLeft));
      const visibleTop = Math.max(treeBounds.top, scrollBounds?.top ?? 0, 0);
      const visibleBottom = Math.min(
        treeBounds.bottom,
        scrollBounds?.bottom ?? window.innerHeight,
        window.innerHeight,
      );
      const availableAbove = Math.max(0, ornamentBounds.top - visibleTop - 6);
      const availableBelow = Math.max(0, visibleBottom - ornamentBounds.bottom - 6);
      const placeBelow = availableBelow >= availableAbove;
      const availableHeight = placeBelow ? availableBelow : availableAbove;
      const hidden = availableHeight < 32;
      const maxHeight = Math.max(0, availableHeight);
      const badgeHeight = Math.min(badgeBounds.height, maxHeight);
      const top = placeBelow
        ? ornamentBounds.bottom - treeBounds.top + 6
        : ornamentBounds.top - treeBounds.top - badgeHeight - 6;

      setBadgePosition({
        left: Math.max(minLeft, left),
        top,
        maxHeight,
        maxWidth,
        hidden,
      });
    };

    updateBadgePosition();
    const observer =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(updateBadgePosition);
    observer?.observe(tree);
    observer?.observe(ornament);
    observer?.observe(badge);
    window.addEventListener('resize', updateBadgePosition);
    window.addEventListener('scroll', updateBadgePosition, true);

    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', updateBadgePosition);
      window.removeEventListener('scroll', updateBadgePosition, true);
    };
  }, [expandedId, selectedTrack]);

  return (
    <>
      <section
        ref={treeRef}
        className={`new-year-tree ${className}`}
        data-theme={themeId}
        aria-label="Плейлист на ёлке"
      >
        <div className="new-year-tree-hint">
          Нажмите на шар, чтобы увидеть название. Нажмите повторно или Escape, чтобы закрыть.
        </div>
        {selectedTrack && (
          <div
            ref={badgeRef}
            className="new-year-ornament-name"
            role="textbox"
            aria-readonly="true"
            aria-live="polite"
            aria-atomic="true"
            aria-label="Название выбранного трека"
            tabIndex={0}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.preventDefault();
                setExpandedId(null);
              }
            }}
            style={
              {
                '--badge-left': `${badgePosition.left}px`,
                '--badge-top': `${badgePosition.top}px`,
                '--badge-max-height': `${badgePosition.maxHeight}px`,
                '--badge-max-width': `${badgePosition.maxWidth}px`,
                visibility: badgePosition.hidden ? 'hidden' : 'visible',
              } as React.CSSProperties
            }
          >
            {stripLastExtension(selectedTrack.item.name) || selectedTrack.item.name}
          </div>
        )}
        <div className="new-year-tree-star" aria-hidden="true">
          ★
        </div>
        {tracks.length === 0 ? (
          <div className="new-year-tree-empty">Плейлист пока пуст</div>
        ) : (
          <div
            className={`new-year-tree-list${rowCount === 1 ? ' new-year-tree-list--one-row' : rowCount === 2 ? ' new-year-tree-list--two-rows' : ''}`}
          >
            <div className="new-year-tree-branches" aria-hidden="true">
              {backdropBranches.map((branch, index) => (
                <span
                  className={`new-year-tree-branch${index < apexBranchCount ? ' new-year-tree-branch--apex' : ''}`}
                  key={index}
                  style={
                    {
                      '--branch-position': branch.position,
                      '--branch-width': branch.width,
                      '--branch-angle': branch.angle,
                      '--branch-flip': branch.flip,
                      '--branch-layer': branch.layer,
                    } as React.CSSProperties
                  }
                />
              ))}
            </div>
            <svg className="new-year-apex-decor" viewBox="0 0 100 70" aria-hidden="true">
              <path className="new-year-ribbon" d="M34 30 C40 25 43 42 51 39 S61 30 66 35" />
              <path className="new-year-ribbon-highlight" d="M34 29 C40 24 43 41 51 38 S61 29 66 34" />
              <path className="new-year-beads" d="M30 43 Q50 61 70 43" />
              <path className="new-year-light-halo" d="M30 43 Q50 61 70 43" />
              <path className="new-year-lights" d="M30 43 Q50 61 70 43" />
              <path className="new-year-lights new-year-lights--warm" d="M30 43 Q50 61 70 43" />
              <circle className="new-year-apex-bauble" cx="39" cy="48" r="2.6" />
              <circle className="new-year-apex-bauble" cx="62" cy="48" r="2.6" />
            </svg>
            {balancedRows.map((row, rowIndex) => {
              return (
                <div
                  className="new-year-tier"
                  key={rowIndex}
                  style={{ '--tier-width': `${getTierScale(rowIndex, rowCount) * 100}%` } as React.CSSProperties}
                >
                  <Garland row={rowIndex} />
                  <div className="new-year-ornament-row">
                    {row.map(({ item, disabled }, index) => {
                      const trackNumber = trackNumbers.get(item.id);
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
                          ref={(element) => {
                            if (element) ornamentRefs.current.set(item.id, element);
                            else ornamentRefs.current.delete(item.id);
                          }}
                          className={`new-year-ornament new-year-ornament--${state}`}
                          style={
                            {
                              '--drop': ornamentDrop(index, row.length, rowIndex),
                            } as React.CSSProperties
                          }
                          type="button"
                          aria-expanded={expanded}
                          aria-label={`${title}, ${state === 'current' ? 'сейчас играет' : state === 'played' ? 'проигран' : state === 'disabled' ? 'отменён' : `трек ${trackNumber}`}`}
                          aria-keyshortcuts={expanded ? 'Escape' : undefined}
                          onClick={() =>
                            setExpandedId((active) => (active === item.id ? null : item.id))
                          }
                          onKeyDown={(event) => {
                            if (expanded && event.key === 'Escape') {
                              event.preventDefault();
                              setExpandedId(null);
                            }
                          }}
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
                </div>
              );
            })}
          </div>
        )}
      </section>
      {tracks.length > 0 && (
        <details
          className="new-year-track-overview"
          data-theme={themeId}
          onToggle={(event) => setOverviewOpen(event.currentTarget.open)}
        >
          <summary>Вся программа ({tracks.length})</summary>
          {overviewOpen && (
            <ul>
              {tracks.map(({ item, disabled }) => (
                <li key={item.id}>
                  <span className="new-year-track-overview-number" aria-hidden="true">
                    {disabled ? '×' : trackNumbers.get(item.id)}
                  </span>
                  {!disabled && (
                    <span className="new-year-track-overview-sr-only">
                      Трек {trackNumbers.get(item.id)}
                    </span>
                  )}
                  <span className="new-year-track-overview-label">
                    {stripLastExtension(item.name) || item.name || 'Трек'}
                    {disabled && <span className="new-year-track-overview-state">Отменён</span>}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </details>
      )}
    </>
  );
};
