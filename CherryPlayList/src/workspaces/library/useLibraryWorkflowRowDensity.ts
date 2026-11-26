import React, { useCallback, useLayoutEffect, useState } from 'react';

export type LibraryWorkflowRowDensity = 'wide' | 'info' | 'existing' | 'added';

export const useLibraryWorkflowRowDensity = (): {
  density: LibraryWorkflowRowDensity;
  containerRef: React.RefCallback<HTMLDivElement>;
} => {
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const [density, setDensity] = useState<LibraryWorkflowRowDensity>('added');
  const containerRef = useCallback((node: HTMLDivElement | null) => setContainer(node), []);

  useLayoutEffect(() => {
    if (!container) return;

    const updateDensity = (width: number) => {
      const nextDensity =
        width >= 620 ? 'wide' : width >= 500 ? 'info' : width >= 400 ? 'existing' : 'added';
      setDensity((current) => (current === nextDensity ? current : nextDensity));
    };

    updateDensity(container.getBoundingClientRect().width);
    if (typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) updateDensity(entry.contentRect.width);
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [container]);

  return { density, containerRef };
};
