export type LibraryWorkflowProgressStage = 'files' | 'bpm' | 'apply';

interface ProgressPresentation {
  message: string;
  ariaLabel: string;
}

export const getLibraryWorkflowProgressPresentation = (
  stage: LibraryWorkflowProgressStage,
  processed: number,
  total: number,
): ProgressPresentation => {
  if (stage === 'apply') return { message: 'Добавление файлов…', ariaLabel: 'Импорт файлов' };

  const ariaLabel = stage === 'bpm' ? 'Анализ BPM' : 'Поиск аудиофайлов';
  const message = total
    ? `${ariaLabel}: ${processed} из ${total}`
    : stage === 'bpm'
      ? 'Подготовка анализа BPM…'
      : 'Подсчёт файлов…';

  return { message, ariaLabel };
};
