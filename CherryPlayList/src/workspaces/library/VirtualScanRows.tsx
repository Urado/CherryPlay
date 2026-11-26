import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';

interface Props {
  children: React.ReactElement[];
  pinnedKey?: string | null;
}

const ESTIMATED_ROW_HEIGHT = 72;
const OVERSCAN = 8;

export const VirtualScanRows: React.FC<Props> = ({ children, pinnedKey }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const heightsRef = useRef(new Map<string, number>());
  const [viewport, setViewport] = useState({ top: 0, height: 600 });
  const [revision, setRevision] = useState(0);
  const [focusedKey, setFocusedKey] = useState<string | null>(null);
  const keys = children.map((child, index) => String(child.key ?? index));
  const offsets = [0];
  for (const key of keys) {
    offsets.push(
      offsets[offsets.length - 1] + (heightsRef.current.get(key) ?? ESTIMATED_ROW_HEIGHT),
    );
  }

  let start = 0;
  while (start < children.length && offsets[start + 1] < viewport.top) start += 1;
  let end = start;
  while (end < children.length && offsets[end] < viewport.top + viewport.height) end += 1;
  start = Math.max(0, start - OVERSCAN);
  end = Math.min(children.length, end + OVERSCAN);
  const visibleIndexes = Array.from({ length: end - start }, (_, index) => start + index);
  for (const key of [pinnedKey, focusedKey]) {
    const index = key ? keys.indexOf(key) : -1;
    if (index >= 0 && !visibleIndexes.includes(index)) visibleIndexes.push(index);
  }
  visibleIndexes.sort((left, right) => left - right);

  useEffect(() => {
    const container = containerRef.current;
    const scroll = container?.closest<HTMLElement>('.library-workflow-dialog__body');
    if (!container || !scroll) return;
    const update = () => {
      const bounds = container.getBoundingClientRect();
      const scrollBounds = scroll.getBoundingClientRect();
      const height = scroll.clientHeight || 600;
      const top = Math.max(0, scrollBounds.top - bounds.top);
      setViewport((current) =>
        current.top === top && current.height === height ? current : { top, height },
      );
    };
    update();
    scroll.addEventListener('scroll', update, { passive: true });
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
    observer?.observe(scroll);
    observer?.observe(container);
    return () => {
      scroll.removeEventListener('scroll', update);
      observer?.disconnect();
    };
  }, []);

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const measure = () => {
      let changed = false;
      container.querySelectorAll<HTMLElement>('[data-virtual-key]').forEach((element) => {
        const key = element.dataset.virtualKey;
        const height = element.getBoundingClientRect().height;
        if (key && height > 0 && heightsRef.current.get(key) !== height) {
          heightsRef.current.set(key, height);
          changed = true;
        }
      });
      if (changed) setRevision((current) => current + 1);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    container
      .querySelectorAll('[data-virtual-key]')
      .forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, [start, end, pinnedKey, focusedKey, children, revision]);

  return (
    <div
      ref={containerRef}
      style={{ position: 'relative', height: offsets[children.length] }}
      onFocusCapture={(event) => {
        const row = (event.target as HTMLElement).closest<HTMLElement>('[data-virtual-key]');
        if (row && containerRef.current?.contains(row))
          setFocusedKey(row.dataset.virtualKey ?? null);
      }}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocusedKey(null);
      }}
    >
      {visibleIndexes.map((index) => (
        <div
          key={keys[index]}
          data-virtual-key={keys[index]}
          style={{ position: 'absolute', top: offsets[index], width: '100%' }}
        >
          {children[index]}
        </div>
      ))}
    </div>
  );
};
