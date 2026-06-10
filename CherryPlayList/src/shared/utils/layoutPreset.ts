import type { Layout, Zone } from '../../core/types/layout';
import type { LayoutPreset } from '../stores/layoutStore';

function getLayoutZoneSignature(zone: Zone): string {
  if (zone.type === 'workspace') {
    return `workspace:${zone.workspaceType}`;
  }

  return `${zone.direction}(${zone.zones.map(getLayoutZoneSignature).join(',')})`;
}

const LAYOUT_PRESET_SIGNATURES: Record<LayoutPreset, string> = {
  simple: 'horizontal(workspace:playlist,workspace:fileBrowser)',
  complex:
    'horizontal(workspace:playlist,workspace:test7,vertical(horizontal(workspace:test1,workspace:test2,workspace:test5),horizontal(workspace:test3,workspace:test4,workspace:test6),horizontal(workspace:test8)))',
  collections:
    'horizontal(workspace:playlist,vertical(horizontal(workspace:collection,workspace:collection),workspace:fileBrowser))',
  'collections-vertical':
    'horizontal(workspace:playlist,vertical(workspace:collection,workspace:collection),workspace:fileBrowser)',
  player: 'horizontal(workspace:player,workspace:fileBrowser)',
  party: 'horizontal(workspace:player,vertical(workspace:party,workspace:partyDisplay))',
  'aimp-party': 'horizontal(workspace:aimp,vertical(workspace:party,workspace:partyDisplay))',
};

export function getLayoutPresetFromLayout(layout: Layout): LayoutPreset | null {
  const signature = getLayoutZoneSignature(layout.rootZone);

  for (const [preset, expectedSignature] of Object.entries(LAYOUT_PRESET_SIGNATURES) as Array<
    [LayoutPreset, string]
  >) {
    if (signature === expectedSignature) {
      return preset;
    }
  }

  return null;
}
