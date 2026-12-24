import { isProjectGroup, type ProjectItem } from '@core/types/project';

type GroupDisplayItem<T> = {
  type: 'track' | 'group';
  items?: T[];
  displayOrder: number;
  level: number;
};

export const expandDisabledGroupTracks = (
  items: ProjectItem[],
  disabledTrackIds: string[],
  disabledGroupIds: string[],
): string[] => {
  const tracks = new Set(disabledTrackIds);
  const groups = new Set(disabledGroupIds);
  const visit = (entries: ProjectItem[], disabled: boolean) => {
    entries.forEach((item) => {
      if (isProjectGroup(item)) visit(item.items, disabled || groups.has(item.id));
      else if (disabled) tracks.add(item.id);
    });
  };
  visit(items, false);
  return [...tracks];
};

export const applyPartyGroupDisplayDepth = <T extends GroupDisplayItem<T>>(
  items: T[],
  depth: number | undefined,
): T[] => {
  const limit =
    typeof depth === 'number' && Number.isInteger(depth) && depth >= 0 && depth <= 10 ? depth : 3;
  const measuredDepths = new Map<T, number>();
  const measure = (item: T): number => {
    const measured = measuredDepths.get(item);
    if (measured !== undefined) return measured;
    if (item.type === 'track') {
      measuredDepths.set(item, 0);
      return 0;
    }
    let childDepth = 0;
    for (const child of item.items ?? []) {
      childDepth = Math.max(childDepth, measure(child));
    }
    const itemDepth = childDepth + 1;
    measuredDepths.set(item, itemDepth);
    return itemDepth;
  };
  const transform = (entries: T[], level: number): T[] => {
    const expanded = [...entries]
      .sort((a, b) => a.displayOrder - b.displayOrder)
      .flatMap((item): T[] => {
        if (item.type === 'group' && (limit === 0 || measure(item) > limit)) {
          return transform(item.items ?? [], level);
        }
        return [{
          ...item,
          level,
          ...(item.type === 'group' ? { items: transform(item.items ?? [], level + 1) } : {}),
        }];
      });
    return expanded.map((item, displayOrder) => ({ ...item, displayOrder }));
  };
  return transform(items, 0);
};
