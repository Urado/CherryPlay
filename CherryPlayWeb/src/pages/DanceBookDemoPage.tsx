import { PartyDisplay, mergePartyViewerStatus, usePartyThemeVars } from '@cherryplay/components';
import type {
  PartyDisplayData,
  PartyPlaylistData,
  PlaybackState,
  PlayerItem,
} from '@cherryplay/components';
import { useMemo, useState } from 'react';

import { DanceBookPanel, DanceBookTrackAccessory } from '../components/DanceBookPanel';
import './PartyView.css';

const DEMO_PARTY_ID = 'dance-book-demo-v1';
const DEMO_ITEM_ID = 'dance-book-demo-waltz-v1';

const demoItems: PlayerItem[] = [
  {
    id: DEMO_ITEM_ID,
    type: 'track',
    name: 'Медленный вальс — демо',
    duration: 180,
    displayOrder: 1,
    level: 0,
  },
  {
    id: 'dance-book-demo-tango-v1',
    type: 'track',
    name: 'Танго — демо',
    duration: 210,
    displayOrder: 2,
    level: 0,
  },
  {
    id: 'dance-book-demo-group-v1',
    type: 'group',
    name: 'Блок с отменённым танцем',
    displayOrder: 3,
    level: 0,
    items: [
      {
        id: 'dance-book-demo-cancelled-v1',
        type: 'track',
        name: 'Квикстеп — отменён',
        duration: 190,
        displayOrder: 1,
        level: 1,
      },
    ],
  },
];

const cancelledTrackId = 'dance-book-demo-cancelled-v1';

export const DanceBookDemoPage = () => {
  const [isRemoved, setIsRemoved] = useState(false);
  const visibleItems = useMemo(
    () => (isRemoved ? demoItems.filter((item) => item.id !== DEMO_ITEM_ID) : demoItems),
    [isRemoved],
  );
  const playlist = useMemo<PartyPlaylistData>(
    () => ({ items: visibleItems, totalDuration: 580, totalTracks: isRemoved ? 2 : 3 }),
    [visibleItems, isRemoved],
  );
  const playbackState = useMemo<PlaybackState>(
    () => ({
      currentTrackId: null,
      status: 'idle',
      position: 0,
      duration: 0,
      volume: 0.8,
      mode: 'preparation',
      playedTrackIds: [],
      disabledTrackIds: [cancelledTrackId],
      disabledGroupIds: [],
      lastUpdatedAt: new Date(0).toISOString(),
    }),
    [],
  );
  const displayData = useMemo<PartyDisplayData>(
    () => ({
      partyId: DEMO_PARTY_ID,
      partyName: 'Демо бальной книжки',
      themeId: 'basic',
      playlist,
      playbackState,
      showPlayer: false,
      isSessionActive: false,
      viewerStatus: mergePartyViewerStatus({
        serverStatus: 'scheduled',
        connectionStatus: 'connected',
        apiReachable: true,
        playlist,
        playbackState,
      }),
    }),
    [playlist, playbackState],
  );
  const themeVars = usePartyThemeVars('basic', {});

  return (
    <main className="party-view" data-theme="basic" style={themeVars}>
      <div className="party-view-container">
        <div className="party-view-header">
          <div className="party-view-demo-badge">Локальное демо</div>
        </div>
        <div className="party-view-content">
          <PartyDisplay
            data={displayData}
            renderTrackAccessory={(item, isCancelled) => (
              <DanceBookTrackAccessory
                partyId={DEMO_PARTY_ID}
                themeId="basic"
                item={item}
                isCancelled={isCancelled}
              />
            )}
            renderPlaylistEnd={
              <DanceBookPanel
                partyId={DEMO_PARTY_ID}
                themeId="basic"
                items={visibleItems}
                playbackState={playbackState}
                isSnapshotCurrent
              />
            }
          />
          <div className="dance-book-demo-controls">
            <p>
              Изолированная демонстрационная программа. Эти действия не меняют реальные вечеринки.
            </p>
            <button type="button" onClick={() => setIsRemoved((current) => !current)}>
              {isRemoved ? 'Восстановить тот же пункт' : 'Убрать пункт из демо программы'}
            </button>
          </div>
        </div>
      </div>
    </main>
  );
};
