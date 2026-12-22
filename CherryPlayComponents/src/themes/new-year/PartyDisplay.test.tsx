/**
 * @vitest-environment jsdom
 */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { PartyDisplay } from '../../components/PartyDisplay/PartyDisplay';
import type { PartyDisplayData, PlayerItem } from '../../types';

const track = (id: string, name: string, displayOrder: number): PlayerItem => ({
  id,
  name,
  type: 'track',
  displayOrder,
  level: 0,
});

const partyData: PartyDisplayData<'new-year'> = {
  partyId: 'party-1',
  partyName: 'Новый год',
  themeId: 'new-year',
  isSessionActive: true,
  viewerStatus: { id: 'live', label: 'Вечеринка идёт', ariaLabel: 'Вечеринка идёт' },
  playlist: {
    items: [
      {
        id: 'group-1',
        name: 'Праздничная группа',
        type: 'group',
        displayOrder: 1,
        level: 0,
        items: [track('first', 'Первая песня.mp3', 1), track('second', 'Вторая песня.mp3', 2)],
      },
      track('third', 'Третья песня.mp3', 2),
      {
        id: 'excluded-group',
        name: 'Исключённая группа',
        type: 'group',
        displayOrder: 3,
        level: 0,
        items: [track('excluded', 'Исключённая песня.mp3', 1)],
      },
    ],
    totalDuration: 180,
    totalTracks: 4,
  },
  playbackState: {
    currentTrackId: 'first',
    status: 'playing',
    position: 30,
    duration: 120,
    volume: 1,
    mode: 'session',
    playedTrackIds: ['second'],
    disabledTrackIds: [],
    disabledGroupIds: ['excluded-group'],
    lastUpdatedAt: '2026-01-01T00:00:00Z',
  },
};

describe('new year party display', () => {
  afterEach(() => {
    cleanup();
  });

  it('reveals one ornament title at a time and collapses it on the next click', () => {
    render(<PartyDisplay data={partyData} showPlayer={false} />);

    const first = screen.getByRole('button', { name: 'Первая песня, сейчас играет' });
    fireEvent.click(first);
    expect(screen.getByText('Первая песня')).toBeTruthy();
    expect(first.getAttribute('aria-expanded')).toBe('true');

    fireEvent.click(screen.getByRole('button', { name: 'Вторая песня, проигран' }));
    expect(screen.queryByText('Первая песня')).toBeNull();
    expect(screen.getByText('Вторая песня')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Вторая песня, проигран' }));
    expect(screen.queryByText('Вторая песня')).toBeNull();
  });

  it('preserves track order, excluded group state and current playback progress', () => {
    const view = render(<PartyDisplay data={partyData} />);

    const tree = screen.getByRole('region', { name: 'Плейлист на ёлке' });
    const ornaments = within(tree).getAllByRole('button');
    expect(ornaments.map((ornament) => ornament.getAttribute('aria-label'))).toEqual([
      'Первая песня, сейчас играет',
      'Вторая песня, проигран',
      'Третья песня, трек 3',
      'Исключённая песня, отменён',
    ]);
    expect(
      screen.getByRole('progressbar', { name: 'Прогресс трека' }).getAttribute('aria-valuenow'),
    ).toBe('25');

    view.rerender(
      <PartyDisplay
        data={{ ...partyData, playbackState: { ...partyData.playbackState!, position: 150 } }}
      />,
    );
    expect(
      screen.getByRole('progressbar', { name: 'Прогресс трека' }).getAttribute('aria-valuenow'),
    ).toBe('100');
  });

  it('hides the playback display when showPlayer is false', () => {
    render(<PartyDisplay data={partyData} showPlayer={false} />);

    expect(screen.queryByRole('region', { name: 'Текущий трек' })).toBeNull();
  });
});
