import { partyThemes } from '@cherryplay/components';
import { useParams } from 'react-router-dom';

import { PartyQrPageContent } from '../components/PartyQrPageContent';

export const ThemeQrPreviewPage = () => {
  const { themeId } = useParams();
  const theme = partyThemes.find((item) => item.id === themeId);

  if (!theme) {
    return <main>Тема не найдена.</main>;
  }

  const previewPath = `/themes/${theme.id}`;
  const previewUrl = new URL(previewPath, window.location.origin).toString();

  return (
    <PartyQrPageContent
      themeId={theme.id}
      backPath={previewPath}
      value={previewUrl}
      title="Демонстрационная вечеринка"
    />
  );
};
