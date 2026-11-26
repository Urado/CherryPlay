import '@testing-library/jest-dom';
import { fireEvent, render, screen, within } from '@testing-library/react';

import { VirtualScanRows } from '../../../src/workspaces/library/VirtualScanRows';

test('renders the end of a long list after scrolling and keeps a focused row mounted', () => {
  let scrollTop = 0;
  const bounds = jest.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const top = (this as HTMLElement).style.position === 'relative' ? -scrollTop : 0;
    const height = this.hasAttribute('data-virtual-key') ? 72 : 200;
    return { x: 0, y: top, top, bottom: top + height, left: 0, right: 500, width: 500, height, toJSON: () => ({}) };
  });
  const { container } = render(
    <div className="library-workflow-dialog__body">
      <VirtualScanRows>{Array.from({ length: 100 }, (_, index) => (
        <button key={String(index)}>Трек {index}</button>
      ))}</VirtualScanRows>
    </div>,
  );
  const scroll = container.querySelector('.library-workflow-dialog__body');
  if (!(scroll instanceof HTMLElement)) throw new Error('Scroll region missing');
  Object.defineProperty(scroll, 'clientHeight', { value: 200 });
  const first = screen.getByRole('button', { name: 'Трек 0' });
  first.focus();
  scrollTop = 7100;
  fireEvent.scroll(scroll);
  expect(screen.getByRole('button', { name: 'Трек 99' })).toBeInTheDocument();
  expect(first).toHaveFocus();
  expect(within(scroll).getAllByRole('button').length).toBeLessThan(30);
  bounds.mockRestore();
});
