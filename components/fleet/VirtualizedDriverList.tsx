'use client';

import { useRef } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { DriverList, DriverRowContent } from '@/components/fleet/DriverList';
import type { Driver } from '@/types/fleet';

interface VirtualizedDriverListProps {
  drivers: Driver[];
}

/** First guess at a row's height; rows are measured once they are mounted. */
const ESTIMATED_ROW_HEIGHT = 64;

/**
 * VirtualizedDriverList — driver list that only mounts the rows in view, so
 * large fleets stay smooth to scroll.
 */
export function VirtualizedDriverList({ drivers }: VirtualizedDriverListProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  // eslint-disable-next-line react-hooks/incompatible-library -- React Compiler skips this component, which is safe
  const virtualizer = useVirtualizer({
    count: drivers.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ESTIMATED_ROW_HEIGHT,
    getItemKey: (index) => drivers[index].id,
    overscan: 10,
  });

  if (drivers.length === 0) {
    return <DriverList drivers={drivers} />;
  }

  return (
    <section
      aria-label="Driver list"
      className="rounded-md border border-gray-200 bg-white"
    >
      <header className="border-b border-gray-200 px-4 py-3">
        <h2 className="text-base font-semibold text-gray-900">
          Active Drivers
        </h2>
      </header>

      <div
        ref={scrollRef}
        role="region"
        aria-label="Scrollable driver list"
        tabIndex={0}
        className="max-h-[30rem] overflow-y-auto"
      >
        <ul
          role="list"
          className="relative"
          style={{ height: virtualizer.getTotalSize() }}
        >
          {virtualizer.getVirtualItems().map((item) => (
            <li
              key={item.key}
              ref={virtualizer.measureElement}
              data-index={item.index}
              aria-setsize={drivers.length}
              aria-posinset={item.index + 1}
              className="absolute left-0 top-0 flex w-full flex-col gap-1 border-b border-gray-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
              style={{ transform: `translateY(${item.start}px)` }}
            >
              <DriverRowContent driver={drivers[item.index]} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
