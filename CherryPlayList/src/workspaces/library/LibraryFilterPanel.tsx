import { Button, Disclosure, FormInput } from '@cherryplay/components';
import { Chip } from '@shared/components';
import { useId, useState } from 'react';

import type { LibraryTrackFilter, LibraryTempoRange } from '../../../Domains/Library/trackFilter';

import type { LibraryTagType } from './libraryData';
import { LibraryTagSet } from './LibraryTagSet';
import './LibraryFilterPanel.css';

interface LibraryFilterPanelProps {
  filters: LibraryTrackFilter;
  hasAdvancedFilters: boolean;
  hasActiveFilters: boolean;
  timeSignatures: readonly string[];
  tags: readonly string[];
  tagTypesByName: Readonly<Record<string, LibraryTagType>>;
  onChange: (filters: LibraryTrackFilter) => void;
  onReset: () => void;
}

interface TempoRangeFieldsProps {
  label: 'BPM' | 'TPM';
  range?: LibraryTempoRange;
  onChange: (range?: LibraryTempoRange) => void;
}

const tagGroups = [
  { title: 'Танцы', pickerLabel: 'Выбрать танцы', type: 'dance', key: 'danceTags' },
  {
    title: 'Остальные теги',
    pickerLabel: 'Выбрать остальные теги',
    type: 'general',
    key: 'otherTags',
  },
] as const;

const toggleValue = (values: readonly string[], value: string): string[] =>
  values.includes(value) ? values.filter((item) => item !== value) : [...values, value];

const TempoRangeFields = ({ label, range, onChange }: TempoRangeFieldsProps) => {
  const id = useId();
  const invalid = range?.min !== undefined && range.max !== undefined && range.min > range.max;

  return (
    <div className="library-filter-panel__range">
      {(['min', 'max'] as const).map((bound) => (
        <FormInput
          key={bound}
          id={id + '-' + bound}
          className="library-filter-panel__range-input"
          label={label + (bound === 'min' ? ' от' : ' до')}
          type="number"
          step="any"
          value={range?.[bound] ?? ''}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? id + '-error' : undefined}
          onChange={(event) => {
            const number = event.currentTarget.valueAsNumber;
            const next = { ...range, [bound]: Number.isFinite(number) ? number : undefined };
            onChange(next.min === undefined && next.max === undefined ? undefined : next);
          }}
        />
      ))}
      {invalid && (
        <p id={id + '-error'} className="library-filter-panel__range-error">
          Нижняя граница больше верхней
        </p>
      )}
    </div>
  );
};

export const LibraryFilterPanel = ({
  filters,
  hasAdvancedFilters,
  hasActiveFilters,
  timeSignatures,
  tags,
  tagTypesByName,
  onChange,
  onReset,
}: LibraryFilterPanelProps) => {
  const [expanded, setExpanded] = useState(false);
  const selectedTimeSignatures = filters.timeSignatures ?? [];
  const availableTimeSignatures = [...new Set([...timeSignatures, ...selectedTimeSignatures])];

  return (
    <Disclosure
      title="Фильтры"
      className="library-filter-panel"
      expanded={expanded}
      onExpandedChange={setExpanded}
      summary={hasAdvancedFilters ? 'Активны' : undefined}
      headerTrailing={
        expanded && (
          <Button variant="ghost" size="sm" disabled={!hasActiveFilters} onClick={onReset}>
            Очистить фильтры
          </Button>
        )
      }
    >
      {expanded && (
        <div className="library-filter-panel__groups">
          <fieldset className="library-filter-panel__group library-filter-panel__group--tempo">
            <legend>Темп и размер</legend>
            <div className="library-filter-panel__ranges">
              <TempoRangeFields
                label="BPM"
                range={filters.bpm}
                onChange={(bpm) => onChange({ ...filters, bpm })}
              />
              <TempoRangeFields
                label="TPM"
                range={filters.tpm}
                onChange={(tpm) => onChange({ ...filters, tpm })}
              />
            </div>
            <div className="library-filter-panel__meters" role="group" aria-label="Размер">
              <span className="library-filter-panel__meter-label" aria-hidden="true">
                Размер
              </span>
              {availableTimeSignatures.length === 0 && (
                <span className="library-filter-panel__meter-label">Нет указанных размеров</span>
              )}
              {availableTimeSignatures.map((signature) => (
                <label className="library-filter-panel__meter-option" key={signature}>
                  <input
                    type="checkbox"
                    checked={selectedTimeSignatures.includes(signature)}
                    onChange={() =>
                      onChange({
                        ...filters,
                        timeSignatures: toggleValue(selectedTimeSignatures, signature),
                      })
                    }
                  />
                  {signature}
                </label>
              ))}
            </div>
          </fieldset>
          {tagGroups.map(({ title, pickerLabel, type, key }) => {
            const selectedTags = filters[key] ?? [];
            const toggleTag = (tag: string) =>
              onChange({ ...filters, [key]: toggleValue(selectedTags, tag) });

            return (
              <fieldset className="library-filter-panel__group" key={key}>
                <legend>{title}</legend>
                <LibraryTagSet
                  className="library-tag-set--wrapped"
                  type={type}
                  tags={selectedTags}
                  renderTag={(tag) => (
                    <Chip
                      label={tag}
                      onRemove={() => toggleTag(tag)}
                      removeLabel={`Убрать «${tag}» из фильтра`}
                    />
                  )}
                  editor={{
                    label: pickerLabel,
                    availableTags: tags,
                    tagTypesByName,
                    onAdd: toggleTag,
                    suggestionMode: 'browse',
                  }}
                />
              </fieldset>
            );
          })}
        </div>
      )}
    </Disclosure>
  );
};
