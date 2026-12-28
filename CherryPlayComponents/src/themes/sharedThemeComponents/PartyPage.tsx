import React from 'react';

interface PartyPageProps {
  themeId: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}

export const PartyPage: React.FC<PartyPageProps> = ({ themeId, style, children }) => (
  <div className="party-display" data-theme={themeId} style={style}>
    <main className="party-display-main">{children}</main>
  </div>
);
