import '@testing-library/jest-dom';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React, { useRef, useState } from 'react';

import {
  LibraryWorkflowWindowHost,
  useLibraryWorkflowWindow,
} from '../../../src/app/components/LibraryWorkflowWindowHost';

const WorkflowControls: React.FC = () => {
  const { openLibraryWorkflow } = useLibraryWorkflowWindow();

  return (
    <>
      <button type="button" onClick={() => openLibraryWorkflow('scan', 'library')}>
        Open scan
      </button>
      <button type="button">Workspace action</button>
    </>
  );
};

const WorkflowDraft: React.FC = () => {
  const [draft, setDraft] = useState('');

  return (
    <div>
      <label>
        Scan draft
        <input value={draft} onChange={(event) => setDraft(event.target.value)} />
      </label>
    </div>
  );
};

const TestApplication: React.FC = () => {
  const contentContainerRef = useRef<HTMLDivElement>(null);

  return (
    <LibraryWorkflowWindowHost
      contentContainerRef={contentContainerRef}
      renderContent={(mode, workspaceId, { onClose }) =>
        mode && workspaceId ? (
          <div>
            <WorkflowDraft />
            <button type="button" onClick={onClose}>
              Hide workflow
            </button>
          </div>
        ) : null
      }
    >
      <div ref={contentContainerRef}>
        <WorkflowControls />
        <main aria-label="Main workspace">Workspace content</main>
      </div>
    </LibraryWorkflowWindowHost>
  );
};

test('opens as a non-modal window while the main workspace remains interactive', async () => {
  const user = userEvent.setup();
  render(<TestApplication />);

  await user.click(screen.getByRole('button', { name: 'Open scan' }));

  const window = screen.getByRole('region', { name: 'Импорт и сканирование медиатеки' });
  expect(window).toBeInTheDocument();
  expect(window).not.toHaveAttribute('aria-modal', 'true');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Workspace action' }));
  expect(screen.getByRole('main', { name: 'Main workspace' })).toBeInTheDocument();
});

test('keeps the active workflow draft when the floating window is hidden and reopened', async () => {
  const user = userEvent.setup();
  render(<TestApplication />);

  await user.click(screen.getByRole('button', { name: 'Open scan' }));
  const draft = screen.getByRole('textbox', { name: 'Scan draft' });
  await user.type(draft, 'pending scan');

  await user.click(screen.getByRole('button', { name: 'Hide workflow' }));
  expect(
    screen.queryByRole('region', { name: 'Импорт и сканирование медиатеки' }),
  ).not.toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Open scan' }));
  expect(screen.getByRole('textbox', { name: 'Scan draft' })).toHaveValue('pending scan');
});

test('supports moving the floating window from its accessible grip', async () => {
  const user = userEvent.setup();
  render(<TestApplication />);

  await user.click(screen.getByRole('button', { name: 'Open scan' }));
  const grip = screen.getByRole('button', {
    name: 'Переместить окно импорта и сканирования медиатеки',
  });
  const window = screen.getByRole('region', { name: 'Импорт и сканирование медиатеки' });
  const initialLeft = window.style.left;
  const initialTop = window.style.top;

  act(() => {
    grip.focus();
  });
  await user.keyboard('{ArrowRight}');

  await waitFor(() => {
    expect(window.style.left).not.toBe(initialLeft);
  });
  expect(window.style.top).toBe(initialTop);
});
