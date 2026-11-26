import '@testing-library/jest-dom';
import { act, render, screen, within } from '@testing-library/react';
import { StrictMode } from 'react';

import type { LibraryTagType } from '../../../src/workspaces/library/libraryData';
import { LibraryTrackRow } from '../../../src/workspaces/library/LibraryTrackRow';

const track = {
  id: 'tagged-track',
  title: 'Dancing song',
  artist: 'Test artist',
  audioFileFormats: ['WAV'],
  tags: ['Tango', 'Slow', 'Waltz', 'Rumba', 'Quickstep', 'Salsa'],
};

const tagTypesByName: Record<string, LibraryTagType> = {
  Tango: 'dance',
  Slow: 'general',
  Waltz: 'dance',
  Rumba: 'general',
  Quickstep: 'general',
  Salsa: 'dance',
};

const columnWidths = new Map([
  ['Танец', 90],
  ['Теги', 130],
]);

class TestResizeObserver {
  private readonly observedElements = new Set<Element>();

  constructor(private readonly callback: ResizeObserverCallback) {}

  observe(target: Element) {
    this.observedElements.add(target);
  }

  disconnect() {
    this.observedElements.clear();
  }

  notify() {
    const entries = [...this.observedElements].map((target) => {
      const bounds = target.getBoundingClientRect();
      return {
        target,
        contentRect: bounds,
      } as ResizeObserverEntry;
    });

    this.callback(entries, this as unknown as ResizeObserver);
  }
}

const activeObservers = new Set<TestResizeObserver>();
const OriginalResizeObserver = globalThis.ResizeObserver;

beforeAll(() => {
  Object.defineProperty(globalThis, 'ResizeObserver', {
    configurable: true,
    value: class extends TestResizeObserver {
      constructor(callback: ResizeObserverCallback) {
        super((entries, observer) => callback(entries, observer));
        activeObservers.add(this);
      }

      disconnect() {
        super.disconnect();
        activeObservers.delete(this);
      }
    },
  });

  jest.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function () {
    const element = this as HTMLElement;
    const label = element.textContent?.replace('Измерение', '').trim() ?? '';
    const width = element.classList.contains('library-track-row__tag-column')
      ? (columnWidths.get(element.getAttribute('aria-label') ?? '') ?? 0)
      : element.classList.contains('library-tag-chip')
        ? label.length * 6 + 30
        : element.classList.contains('library-tag-picker__trigger--icon')
          ? 24
          : element.classList.contains('library-tag-picker__trigger')
            ? 32
            : 0;

    return {
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      right: width,
      bottom: 24,
      width,
      height: 24,
      toJSON: () => ({}),
    };
  });
});

afterAll(() => {
  jest.restoreAllMocks();
  activeObservers.clear();
  if (OriginalResizeObserver) {
    Object.defineProperty(globalThis, 'ResizeObserver', {
      configurable: true,
      value: OriginalResizeObserver,
    });
  } else {
    Reflect.deleteProperty(globalThis, 'ResizeObserver');
  }
});

test('preserves tag overflow while one responsive column is temporarily unmeasurable', () => {
  render(
    <StrictMode>
      <LibraryTrackRow
        track={track}
        availableTags={track.tags}
        tagTypesByName={tagTypesByName}
        isSelected={false}
        onSelect={jest.fn()}
        onToggleTag={jest.fn()}
      />
    </StrictMode>,
  );

  const generalTagsColumn = screen.getByRole('group', { name: 'Теги' });
  const getGeneralOverflowButton = () =>
    within(generalTagsColumn).getByRole('button', { name: /Ещё .* тегов/ });
  expect(generalTagsColumn).toHaveTextContent('Slow');
  expect(getGeneralOverflowButton()).toHaveAccessibleName('Ещё 2 тегов');

  act(() => {
    columnWidths.set('Теги', 0);
    [...activeObservers].forEach((observer) => observer.notify());
  });

  expect(generalTagsColumn).toHaveTextContent('Slow');
  expect(getGeneralOverflowButton()).toHaveAccessibleName('Ещё 2 тегов');

  act(() => {
    columnWidths.set('Теги', 130);
    [...activeObservers].forEach((observer) => observer.notify());
  });

  expect(getGeneralOverflowButton()).toHaveAccessibleName('Ещё 2 тегов');
});
