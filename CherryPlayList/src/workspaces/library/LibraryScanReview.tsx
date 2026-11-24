import { Button } from '@cherryplay/components';
import React, { useEffect, useMemo, useState } from 'react';

import type { LibraryScanPlan } from '../../../Domains/Library/libraryScanPlan';

import type { LibraryScanPreview } from './libraryDomainStore';
import { LibraryWorkflowDialog } from './LibraryWorkflowDialog';

interface Progress {
  processed: number;
  total: number;
  currentPath: string;
}

interface Props {
  preview: LibraryScanPreview | null;
  scanning: boolean;
  applying: boolean;
  progress: Progress;
  error: string | null;
  onCancelScan: () => void;
  onClose: () => void;
  onApply: (plan: LibraryScanPlan) => void;
}

const clonePlan = (plan: LibraryScanPlan): LibraryScanPlan => ({
  tags: plan.tags.map((tag) => ({ ...tag })),
  tracks: plan.tracks.map((change) => ({
    ...change,
    fileRefs: [...change.fileRefs],
    tagNames: [...change.tagNames],
  })),
});

const changeTitle = (kind: string): string => {
  if (kind === 'changed-path') return 'Изменившийся файл';
  if (kind === 'attach-path') return 'Новый путь к записи';
  return 'Новая запись';
};

export const LibraryScanReview: React.FC<Props> = ({
  preview,
  scanning,
  applying,
  progress,
  error,
  onCancelScan,
  onClose,
  onApply,
}) => {
  const [draftPlan, setDraftPlan] = useState<LibraryScanPlan | null>(null);
  const basePlan = preview?.plan ?? null;

  useEffect(() => {
    setDraftPlan(basePlan ? clonePlan(basePlan) : null);
  }, [basePlan]);

  const tagsByName = useMemo(
    () => new Map((basePlan?.tags ?? []).map((tag) => [tag.name.toLocaleLowerCase(), tag])),
    [basePlan],
  );
  const plan = draftPlan ?? basePlan;

  const toggleTag = (trackIndex: number, tagName: string, selected: boolean) => {
    setDraftPlan((current) => {
      if (!current) return current;
      return {
        ...current,
        tracks: current.tracks.map((change, index) => {
          if (index !== trackIndex) return change;
          const tagNames = selected
            ? [...change.tagNames, tagName]
            : change.tagNames.filter(
                (name) => name.toLocaleLowerCase() !== tagName.toLocaleLowerCase(),
              );
          return { ...change, tagNames: Array.from(new Set(tagNames)) };
        }),
      };
    });
  };

  const setResolution = (trackIndex: number, resolution: 'new-track' | 'same-track') => {
    setDraftPlan((current) => {
      if (!current) return current;
      return {
        ...current,
        tracks: current.tracks.map((change, index) =>
          index === trackIndex ? { ...change, resolution } : change,
        ),
      };
    });
  };

  const progressContent = scanning
    ? {
        message: progress.total
          ? `Обработано ${progress.processed} из ${progress.total}`
          : 'Подсчёт файлов…',
        processed: progress.processed,
        total: progress.total,
        ariaLabel: progress.total > 0 ? 'Прогресс сканирования' : 'Сканирование папок',
        currentPath: progress.currentPath,
        action: (
          <Button variant="secondary" size="sm" onClick={onCancelScan} disabled={applying}>
            Отменить сканирование
          </Button>
        ),
      }
    : undefined;

  const footer = !scanning ? (
    <>
      <Button variant="secondary" size="sm" disabled={applying} onClick={onClose}>
        Отмена
      </Button>
      {preview && preview.plan.tracks.length > 0 ? (
        <Button
          variant="primary"
          size="sm"
          disabled={applying}
          onClick={() => plan && onApply(plan)}
        >
          {applying ? 'Применение…' : 'Применить'}
        </Button>
      ) : (
        <Button variant="primary" size="sm" disabled={applying} onClick={onClose}>
          Готово
        </Button>
      )}
    </>
  ) : undefined;

  return (
    <LibraryWorkflowDialog
      open={scanning || Boolean(preview)}
      title={scanning ? 'Сканирование библиотеки' : 'Проверка изменений'}
      headerContent={
        !scanning && preview ? (
          <p>
            Найдено аудиофайлов: {preview.fileCount}. Изменений: {plan?.tracks.length ?? 0}.
          </p>
        ) : undefined
      }
      progress={progressContent}
      error={error}
      errors={
        preview
          ? {
              label: 'Ошибки сканирования',
              heading: 'Не удалось прочитать',
              items: preview.scanErrors.map(({ path, error: message }) => ({ path, message })),
            }
          : undefined
      }
      footer={footer}
      onEscape={() => {
        if (applying) return;
        if (scanning) onCancelScan();
        else onClose();
      }}
    >
      {!scanning && plan && plan.tracks.length === 0 && (
        <p className="library-scan-review__empty">Новых изменений нет.</p>
      )}
      {!scanning && plan && plan.tracks.length > 0 && (
        <div className="library-scan-review__changes">
          {plan.tracks.map((change, trackIndex) => {
            const suggestions = basePlan?.tracks[trackIndex]?.tagNames ?? [];
            const radioName = `library-scan-resolution-${trackIndex}`;
            return (
              <fieldset
                className="library-scan-review__change"
                key={change.existingTrackId ?? change.fileRefs[0] ?? trackIndex}
              >
                <legend>{changeTitle(change.kind)}</legend>
                <ul className="library-scan-review__paths">
                  {change.fileRefs.map((fileRef) => (
                    <li key={fileRef}>
                      <code>{fileRef}</code>
                    </li>
                  ))}
                </ul>
                {change.kind === 'changed-path' && (
                  <div className="library-scan-review__resolutions">
                    <label>
                      <input
                        type="radio"
                        name={radioName}
                        checked={(change.resolution ?? 'new-track') === 'new-track'}
                        onChange={() => setResolution(trackIndex, 'new-track')}
                      />
                      Новый трек
                    </label>
                    <label>
                      <input
                        type="radio"
                        name={radioName}
                        checked={change.resolution === 'same-track'}
                        onChange={() => setResolution(trackIndex, 'same-track')}
                      />
                      Тот же трек
                    </label>
                  </div>
                )}
                {suggestions.length > 0 && (
                  <div className="library-scan-review__tags">
                    <span>Теги из папок</span>
                    {suggestions.map((tagName) => {
                      const tag = tagsByName.get(tagName.toLocaleLowerCase());
                      const checked = change.tagNames.some(
                        (name) => name.toLocaleLowerCase() === tagName.toLocaleLowerCase(),
                      );
                      return (
                        <label key={tagName}>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(event) =>
                              toggleTag(trackIndex, tagName, event.target.checked)
                            }
                          />
                          {tagName}
                          {tag && <small>{tag.type}</small>}
                        </label>
                      );
                    })}
                  </div>
                )}
              </fieldset>
            );
          })}
        </div>
      )}
    </LibraryWorkflowDialog>
  );
};
