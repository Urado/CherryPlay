import '@testing-library/jest-dom';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { LibraryWorkflowTrackRow } from '../../../src/workspaces/library/LibraryWorkflowTrackRow';

let width = 300;
let resizeCallbacks: Array<() => void> = [];
beforeEach(() => {
  resizeCallbacks = [];
  jest.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: Element,
  ) {
    const element = this as HTMLElement;
    const measuredWidth = element.classList.contains('library-workflow-track-row__chips')
      ? width
      : element.classList.contains('library-tag-chip')
        ? 70
        : 30;
    return {
      width: measuredWidth,
      height: 24,
      top: 0,
      bottom: 24,
      left: 0,
      right: measuredWidth,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    };
  });
  global.ResizeObserver = class {
    constructor(callback: ResizeObserverCallback) {
      resizeCallbacks.push(() => callback([], this));
    }
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});
afterEach(() => jest.restoreAllMocks());

test('collapses tags as space shrinks and restores them when space grows', async () => {
  width = 300;
  render(
    <LibraryWorkflowTrackRow
      fileRef="song.mp3"
      density="wide"
      tagNames={['Rock', 'Slow', 'Cover']}
      isActive={false}
      isPlaying={false}
      onPlay={jest.fn()}
      onPause={jest.fn()}
    />,
  );
  const group = screen.getByRole('group', { name: 'Добавляемые теги' });
  expect(within(group).getByText('Cover')).toBeVisible();
  act(() => {
    width = 120;
    resizeCallbacks.forEach((callback) => callback());
  });
  const overflow = within(group).getByRole('button', { name: /Показать ещё/ });
  await userEvent.setup().click(overflow);
  const tags = within(screen.getByRole('dialog', { name: 'Теги' }));
  expect(tags.getByText('Rock')).toBeVisible();
  expect(tags.getByText('Slow')).toBeVisible();
  expect(tags.getByText('Cover')).toBeVisible();
  expect(screen.queryByRole('dialog', { name: /Сведения о треке/ })).not.toBeInTheDocument();
  act(() => {
    width = 300;
    resizeCallbacks.forEach((callback) => callback());
  });
  expect(within(group).getByText('Cover')).toBeVisible();
});
