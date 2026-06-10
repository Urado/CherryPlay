import React from 'react';

import type { PartyLifecycleState } from '@shared/services/partyService';

import './PartyLifecycleControls.css';

const LIFECYCLE_STATUS_LABELS: Record<PartyLifecycleState, string> = {
  draft: 'Черновик',
  ready: 'Готова',
  completed: 'Завершена',
};

export interface PartyLifecycleControlsProps {
  partyLifecycleState: PartyLifecycleState;
  isTransitioning?: boolean;
  disabled?: boolean;
  onTransition: (targetState: PartyLifecycleState) => void;
}

export const PartyLifecycleControls: React.FC<PartyLifecycleControlsProps> = ({
  partyLifecycleState,
  isTransitioning = false,
  disabled = false,
  onTransition,
}) => {
  const isDisabled = disabled || isTransitioning;

  return (
    <div className="party-lifecycle" aria-label="Состояние вечеринки">
      <div className="party-lifecycle-toolbar">
        <div className="party-lifecycle-status">
          <span className="party-lifecycle-status__label">Статус</span>
          <span className={`party-lifecycle-badge party-lifecycle-badge--${partyLifecycleState}`}>
            {LIFECYCLE_STATUS_LABELS[partyLifecycleState]}
          </span>
        </div>

        <div className="party-lifecycle-actions">
          {partyLifecycleState === 'draft' && (
            <button
              type="button"
              className="party-lifecycle-btn party-lifecycle-btn--primary"
              disabled={isDisabled}
              onClick={() => onTransition('ready')}
            >
              {isTransitioning ? 'Сохранение...' : 'В каталог (готова)'}
            </button>
          )}

          {partyLifecycleState === 'ready' && (
            <>
              <button
                type="button"
                className="party-lifecycle-btn"
                disabled={isDisabled}
                onClick={() => onTransition('draft')}
              >
                {isTransitioning ? 'Сохранение...' : 'В черновик'}
              </button>
              <button
                type="button"
                className="party-lifecycle-btn"
                disabled={isDisabled}
                onClick={() => onTransition('completed')}
              >
                {isTransitioning ? 'Сохранение...' : 'Завершить'}
              </button>
            </>
          )}

          {partyLifecycleState === 'completed' && (
            <button
              type="button"
              className="party-lifecycle-btn"
              disabled={isDisabled}
              onClick={() => onTransition('ready')}
              title="Вернуть вечеринку в состояние «Готова»"
            >
              {isTransitioning ? 'Сохранение...' : 'Вернуть в «Готова»'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
