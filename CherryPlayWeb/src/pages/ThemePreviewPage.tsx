import { PartyDisplay, partyThemes, partyViewerStatusFromId } from '@cherryplay/components';
import type { PartyDisplayData } from '@cherryplay/components';
import { useParams } from 'react-router-dom';

import { DanceBookPanel, DanceBookTrackAccessory } from '../components/DanceBookPanel';

const demoData: Omit<PartyDisplayData, 'themeId'> = {
  partyId: 'demo',
  partyName: 'Демонстрационная вечеринка',
  subtitle: 'Вечер музыки и хорошего настроения',
  playlist: {
    items: [
      {
        id: '11',
        type: 'track',
        name: 'Coldplay - Viva la Vida',
        duration: 210,
        displayOrder: 0,
        level: 0,
      },
      {
        id: '12',
        type: 'track',
        name: 'The Weeknd - Blinding Lights',
        duration: 220,
        displayOrder: 1,
        level: 0,
      },
      {
        id: '13',
        type: 'track',
        name: 'Adele - Rolling in the Deep',
        duration: 230,
        displayOrder: 2,
        level: 0,
      },
      {
        id: '14',
        type: 'track',
        name: 'Elton John - Rocket Man',
        duration: 240,
        displayOrder: 3,
        level: 0,
      },
      {
        id: '15',
        type: 'track',
        name: 'Ed Sheeran - Shape of You',
        duration: 250,
        displayOrder: 4,
        level: 0,
      },
      {
        id: '16',
        type: 'track',
        name: 'Rihanna - Diamonds',
        duration: 260,
        displayOrder: 5,
        level: 0,
      },
      {
        id: '17',
        type: 'track',
        name: 'Harry Styles - As It Was',
        duration: 190,
        displayOrder: 6,
        level: 0,
      },
      {
        id: '18',
        type: 'track',
        name: 'Taylor Swift - Shake It Off',
        duration: 200,
        displayOrder: 7,
        level: 0,
      },
      {
        id: '19',
        type: 'track',
        name: 'Maroon 5 - Sugar',
        duration: 215,
        displayOrder: 8,
        level: 0,
      },
      {
        id: '20',
        type: 'track',
        name: 'Justin Timberlake - Cant Stop the Feeling',
        duration: 225,
        displayOrder: 9,
        level: 0,
      },
      {
        id: '21',
        type: 'track',
        name: 'Beyonce - Halo',
        duration: 235,
        displayOrder: 10,
        level: 0,
      },
      {
        id: '22',
        type: 'track',
        name: 'OneRepublic - Counting Stars',
        duration: 245,
        displayOrder: 11,
        level: 0,
      },
      {
        id: 'group',
        type: 'group',
        name: 'Танцевальный блок',
        displayOrder: 12,
        level: 0,
        items: [
          {
            id: '1',
            type: 'track',
            name: 'ABBA - Dancing Queen',
            duration: 231,
            displayOrder: 0,
            level: 1,
          },
          {
            id: '2',
            type: 'track',
            name: 'Queen - Dont Stop Me Now',
            duration: 210,
            displayOrder: 1,
            level: 1,
          },
          {
            id: '3',
            type: 'track',
            name: 'Daft Punk - Get Lucky',
            duration: 248,
            displayOrder: 2,
            level: 1,
          },
          {
            id: '4',
            type: 'track',
            name: 'Madonna - Like a Prayer',
            duration: 242,
            displayOrder: 3,
            level: 1,
          },
          {
            id: '5',
            type: 'track',
            name: 'Michael Jackson - Billie Jean',
            duration: 233,
            displayOrder: 4,
            level: 1,
          },
          {
            id: '6',
            type: 'track',
            name: 'Bruno Mars - Treasure',
            duration: 218,
            displayOrder: 5,
            level: 1,
          },
          {
            id: '7',
            type: 'track',
            name: 'Dua Lipa - Levitating',
            duration: 240,
            displayOrder: 6,
            level: 1,
          },
          {
            id: '8',
            type: 'track',
            name: 'Bee Gees - Stayin Alive',
            duration: 224,
            displayOrder: 7,
            level: 1,
          },
          {
            id: '9',
            type: 'track',
            name: 'Kylie Minogue - Love at First Sight',
            duration: 245,
            displayOrder: 8,
            level: 1,
          },
          {
            id: '10',
            type: 'track',
            name: 'Earth Wind and Fire - September',
            duration: 215,
            displayOrder: 9,
            level: 1,
          },
        ],
      },
    ],
    totalDuration: 5026,
    totalTracks: 22,
  },
  playbackState: {
    currentTrackId: '15',
    status: 'playing',
    position: 65,
    duration: 250,
    volume: 0.8,
    mode: 'session',
    playedTrackIds: ['11', '12', '13', '14'],
    disabledTrackIds: ['18', '5'],
    disabledGroupIds: [],
    lastUpdatedAt: '2026-01-01T00:00:00Z',
  },
  showPlayer: true,
  isSessionActive: true,
  viewerStatus: partyViewerStatusFromId('live'),
};

export const ThemePreviewPage = () => {
  const { themeId } = useParams();
  const theme = partyThemes.find((item) => item.id === themeId);

  if (!theme) {
    return <main>Тема не найдена.</main>;
  }

  return (
    <main>
      <PartyDisplay
        data={{ ...demoData, themeId: theme.id }}
        renderTrackAccessory={(item, isCancelled) => (
          <DanceBookTrackAccessory partyId={demoData.partyId} themeId={theme.id} item={item} isCancelled={isCancelled} />
        )}
        renderPlaylistEnd={
          <DanceBookPanel partyId={demoData.partyId} themeId={theme.id} items={demoData.playlist.items} playbackState={demoData.playbackState ?? null} isSnapshotCurrent />
        }
      />
    </main>
  );
};
