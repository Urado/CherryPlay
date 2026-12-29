import { createQrDisplay } from '../../components/PartyQrCode/createQrDisplay';

export const SpringQrDisplay = createQrDisplay(
  () => ({ foreground: '#173b2b', background: '#f5fff6', accent: '#4a9a63', frame: 'spring' }),
  new URL('./spring-cross-step-poster.jpg', import.meta.url).href,
);
