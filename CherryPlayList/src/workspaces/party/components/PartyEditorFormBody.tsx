import { getPopularTimeZones, getDefaultTimeZone } from '@cherryplay/components';
import React from 'react';

import {
  MAX_SHORT_DESCRIPTION_LENGTH,
  MAX_EXTERNAL_LINK_URL_LENGTH,
  MAX_EXTERNAL_LINK_TEXT_LENGTH,
} from '@shared/services/partyService';

import type { PartyEditorProps } from './PartyEditor';
import { PartyEditorField, PartyEditorGroup } from './PartyEditorGroup';
import { PartyLifecycleControls } from './PartyLifecycleControls';
import { PartyTrackDisplaySection } from './PartyTrackDisplaySection';

type PartyEditorFormBodyProps = Pick<
  PartyEditorProps,
  | 'partyName'
  | 'partyTitle'
  | 'partySubtitle'
  | 'eventDateTime'
  | 'eventEndDateTime'
  | 'description'
  | 'place'
  | 'city'
  | 'schedule'
  | 'timeZone'
  | 'shortDescription'
  | 'externalLinkUrl'
  | 'externalLinkText'
  | 'onPartyNameChange'
  | 'onPartyTitleChange'
  | 'onPartySubtitleChange'
  | 'onEventDateTimeChange'
  | 'onEventEndDateTimeChange'
  | 'onDescriptionChange'
  | 'onPlaceChange'
  | 'onCityChange'
  | 'onScheduleChange'
  | 'onTimeZoneChange'
  | 'onShortDescriptionChange'
  | 'onExternalLinkUrlChange'
  | 'onExternalLinkTextChange'
  | 'onDanceTagsChange'
  | 'partyTrackDisplay'
  | 'onPartyTrackDisplayChange'
  | 'linkedParty'
  | 'partyLifecycleState'
  | 'isTransitioningLifecycle'
  | 'onLifecycleTransition'
  | 'isCreating'
  | 'isPublishing'
  | 'serverError'
  | 'isCheckingParty'
  | 'onCopyUrl'
  | 'onRetry'
  | 'onCreateParty'
  | 'onPublish'
  | 'onOpenLinkParty'
  | 'isAuthenticated'
> & {
  danceTagsProp: string[];
  displayParty: { id: string; shortCode: string; url?: string } | null;
  renderDanceTagsField: () => React.ReactNode;
  renderThemeSection: () => React.ReactNode;
  renderCustomization: () => React.ReactNode;
};

export const PartyEditorFormBody: React.FC<PartyEditorFormBodyProps> = (props) => {
  const {
    partyName,
    partyTitle = '',
    partySubtitle = '',
    eventDateTime,
    eventEndDateTime = '',
    description = '',
    place = '',
    city = '',
    schedule = '',
    timeZone = '',
    shortDescription = '',
    externalLinkUrl = '',
    externalLinkText = '',
    onPartyNameChange,
    onPartyTitleChange,
    onPartySubtitleChange,
    onEventDateTimeChange,
    onEventEndDateTimeChange,
    onDescriptionChange,
    onPlaceChange,
    onCityChange,
    onScheduleChange,
    onTimeZoneChange,
    onShortDescriptionChange,
    onExternalLinkUrlChange,
    onExternalLinkTextChange,
    partyTrackDisplay,
    onPartyTrackDisplayChange,
    linkedParty,
    partyLifecycleState,
    isTransitioningLifecycle,
    onLifecycleTransition,
    isCreating,
    isPublishing,
    serverError,
    isCheckingParty,
    onCopyUrl,
    onRetry,
    onCreateParty,
    onPublish,
    onOpenLinkParty,
    isAuthenticated = true,
    onDanceTagsChange,
    displayParty,
    renderDanceTagsField,
    renderThemeSection,
    renderCustomization,
  } = props;

  const hasCatalogSection =
    Boolean(onShortDescriptionChange) ||
    Boolean(onExternalLinkUrlChange && onExternalLinkTextChange) ||
    Boolean(onDanceTagsChange);

  return (
    <div className="party-editor-shell">
      {serverError && !linkedParty && !isCheckingParty && (
        <div className="party-editor-alert party-editor-alert--error" role="alert">
          <strong>Нет соединения с сервером</strong>
          <p>{serverError}</p>
          {onRetry && (
            <button
              type="button"
              className="party-editor-alert__action"
              onClick={onRetry}
              disabled={isCheckingParty}
            >
              Переподключиться
            </button>
          )}
        </div>
      )}

      <div className="party-editor-grid">
        <PartyEditorGroup
          id="party-editor-group-main"
          title="Основное"
          description="Название и строки на экране. Превью — в зоне Party Display."
        >
          <div className="party-editor-fields party-editor-fields--stack">
            <PartyEditorField label="Название вечеринки" fullWidth>
              <input
                type="text"
                className="party-editor-input"
                value={partyName}
                onChange={(e) => onPartyNameChange(e.target.value)}
                placeholder="Внутреннее название"
              />
            </PartyEditorField>
            <PartyEditorField label="Заголовок на экране" hint="Если пусто — название">
              <input
                type="text"
                className="party-editor-input"
                value={partyTitle}
                onChange={(e) => onPartyTitleChange?.(e.target.value)}
                placeholder="Крупный заголовок"
              />
            </PartyEditorField>
            <PartyEditorField label="Подзаголовок" fullWidth>
              <input
                type="text"
                className="party-editor-input"
                value={partySubtitle}
                onChange={(e) => onPartySubtitleChange?.(e.target.value)}
                placeholder="Строка под заголовком"
              />
            </PartyEditorField>
          </div>
          {partyTrackDisplay && onPartyTrackDisplayChange && (
            <div className="party-editor-subsection">
              <PartyTrackDisplaySection
                embedded
                value={partyTrackDisplay}
                onChange={onPartyTrackDisplayChange}
              />
            </div>
          )}
        </PartyEditorGroup>

        <PartyEditorGroup
          id="party-editor-group-event"
          title="Мероприятие"
          description="Время, место и описание."
        >
          <div className="party-editor-fields">
            {onTimeZoneChange && (
              <PartyEditorField label="Таймзона" fullWidth>
                <select
                  className="party-editor-input"
                  value={timeZone || getDefaultTimeZone()}
                  onChange={(e) => onTimeZoneChange(e.target.value)}
                >
                  {getPopularTimeZones().map((tz) => (
                    <option key={tz.value} value={tz.value}>
                      {tz.label}
                    </option>
                  ))}
                </select>
              </PartyEditorField>
            )}
            <PartyEditorField label="Начало" hint="Местное время">
              <input
                type="datetime-local"
                className="party-editor-input"
                value={eventDateTime}
                onChange={(e) => onEventDateTimeChange(e.target.value)}
              />
            </PartyEditorField>
            {onEventEndDateTimeChange && (
              <PartyEditorField label="Окончание" hint="Необязательно">
                <input
                  type="datetime-local"
                  className="party-editor-input"
                  value={eventEndDateTime}
                  onChange={(e) => onEventEndDateTimeChange(e.target.value)}
                />
              </PartyEditorField>
            )}
            {onPlaceChange && (
              <PartyEditorField label="Место">
                <input
                  type="text"
                  className="party-editor-input"
                  value={place}
                  onChange={(e) => onPlaceChange(e.target.value)}
                  placeholder="Площадка"
                />
              </PartyEditorField>
            )}
            {onCityChange && (
              <PartyEditorField label="Город">
                <input
                  type="text"
                  className="party-editor-input"
                  value={city}
                  onChange={(e) => onCityChange(e.target.value)}
                  placeholder="Город"
                />
              </PartyEditorField>
            )}
            {onScheduleChange && (
              <PartyEditorField label="Расписание" fullWidth>
                <textarea
                  className="party-editor-input"
                  value={schedule}
                  onChange={(e) => onScheduleChange(e.target.value)}
                  placeholder="Расписание"
                  rows={2}
                />
              </PartyEditorField>
            )}
            {onDescriptionChange && (
              <PartyEditorField label="Полное описание" fullWidth>
                <textarea
                  className="party-editor-input"
                  value={description}
                  onChange={(e) => onDescriptionChange(e.target.value)}
                  placeholder="Описание для страницы"
                  rows={3}
                />
              </PartyEditorField>
            )}
          </div>
        </PartyEditorGroup>

        {hasCatalogSection && (
          <PartyEditorGroup
            id="party-editor-group-catalog"
            title="Каталог"
            description="Карточка в списке вечеринок на сайте."
          >
            <div className="party-editor-fields">
              {onShortDescriptionChange && (
                <PartyEditorField label="Краткое описание" fullWidth>
                  <textarea
                    className="party-editor-input"
                    value={shortDescription}
                    onChange={(e) =>
                      onShortDescriptionChange(
                        e.target.value.slice(0, MAX_SHORT_DESCRIPTION_LENGTH),
                      )
                    }
                    placeholder="До 200 символов"
                    rows={2}
                    maxLength={MAX_SHORT_DESCRIPTION_LENGTH}
                  />
                  <span className="party-editor-char-count">
                    {shortDescription.length}/{MAX_SHORT_DESCRIPTION_LENGTH}
                  </span>
                </PartyEditorField>
              )}
              {onExternalLinkUrlChange && onExternalLinkTextChange && (
                <>
                  <PartyEditorField label="Ссылка (URL)">
                    <input
                      type="url"
                      className="party-editor-input"
                      value={externalLinkUrl}
                      onChange={(e) =>
                        onExternalLinkUrlChange(
                          e.target.value.slice(0, MAX_EXTERNAL_LINK_URL_LENGTH),
                        )
                      }
                      placeholder="https://..."
                      maxLength={MAX_EXTERNAL_LINK_URL_LENGTH}
                    />
                  </PartyEditorField>
                  <PartyEditorField label="Подпись ссылки">
                    <input
                      type="text"
                      className="party-editor-input"
                      value={externalLinkText}
                      onChange={(e) =>
                        onExternalLinkTextChange(
                          e.target.value.slice(0, MAX_EXTERNAL_LINK_TEXT_LENGTH),
                        )
                      }
                      placeholder="Текст кнопки"
                      maxLength={MAX_EXTERNAL_LINK_TEXT_LENGTH}
                    />
                  </PartyEditorField>
                </>
              )}
              {onDanceTagsChange ? renderDanceTagsField() : null}
            </div>
          </PartyEditorGroup>
        )}

        <PartyEditorGroup
          id="party-editor-group-design"
          title="Дизайн"
          description="Тема и цвета публичной страницы."
          wide
        >
          <div className="party-editor-fields party-editor-fields--single">
            {renderThemeSection()}
            {renderCustomization() ? (
              <div className="party-editor-field party-editor-field--full">
                {renderCustomization()}
              </div>
            ) : null}
          </div>
        </PartyEditorGroup>

        <PartyEditorGroup
          id="party-editor-group-manage"
          title="Управление"
          description="Плейлист на сервер, статус в каталоге и ссылка для гостей."
          wide
        >
          <div className="party-editor-manage">
            <div className="party-editor-manage__actions">
              {onPublish && (
                <button
                  type="button"
                  className="party-editor-manage__btn party-editor-manage__btn--primary"
                  onClick={onPublish}
                  disabled={isCreating || isPublishing}
                >
                  {isPublishing || isCreating
                    ? 'Публикация...'
                    : linkedParty
                      ? 'Сохранить на сервер'
                      : 'Опубликовать плейлист'}
                </button>
              )}
              <button
                type="button"
                className="party-editor-manage__btn"
                onClick={onCreateParty}
                disabled={!isAuthenticated || isCreating || !partyName.trim()}
                title={!isAuthenticated ? 'Требуется авторизация' : undefined}
              >
                {isCreating ? 'Создание...' : 'Создать вечеринку'}
              </button>
              {onOpenLinkParty && isAuthenticated && (
                <button
                  type="button"
                  className="party-editor-manage__btn"
                  onClick={onOpenLinkParty}
                  title="Привязать плейлист к вечеринке на сервере"
                >
                  Привязать
                </button>
              )}
            </div>

            {isCheckingParty && (
              <div className="party-editor-checking party-editor-manage__checking">
                <div className="party-editor-checking-message">Проверка соединения...</div>
              </div>
            )}

            {linkedParty && partyLifecycleState && onLifecycleTransition && (
              <PartyLifecycleControls
                partyLifecycleState={partyLifecycleState}
                isTransitioning={isTransitioningLifecycle}
                disabled={isCreating || isPublishing}
                onTransition={onLifecycleTransition}
              />
            )}

            {displayParty && (
              <div className="party-editor-linked-card">
                <div className="party-editor-linked-card__head">
                  <span className="party-editor-linked-card__code">/{displayParty.shortCode}</span>
                  {displayParty.url && (
                    <a
                      href={displayParty.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="party-editor-linked-card__open"
                    >
                      Открыть страницу
                    </a>
                  )}
                </div>
                <div className="party-editor-linked-card__url">
                  <input
                    type="text"
                    readOnly
                    value={displayParty.url ?? ''}
                    className="party-editor-input party-editor-linked-card__input"
                    aria-label="URL вечеринки"
                  />
                  <button type="button" className="party-editor-manage__btn" onClick={onCopyUrl}>
                    Копировать
                  </button>
                </div>
              </div>
            )}
          </div>
        </PartyEditorGroup>
      </div>
    </div>
  );
};
