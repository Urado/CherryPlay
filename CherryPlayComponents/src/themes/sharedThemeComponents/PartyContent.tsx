import React from 'react';

export const PartyContent: React.FC<React.PropsWithChildren> = ({ children }) => (
  <div className="party-display-container">{children}</div>
);
