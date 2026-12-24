import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { X } from 'lucide-react';
import { usePanelStore } from './panel-store';

export type FloatingPanel = {
  id: string;
  label: string;
  icon: LucideIcon;
  content: ReactNode;
};

/**
 * Panels float over the map. Each one is opened or closed from a bookmark tab on the right edge.
 * Add a panel by appending to the `panels` list passed in.
 */
export function FloatingPanels({ panels }: { panels: FloatingPanel[] }) {
  const openPanelIds = usePanelStore(s => s.openPanelIds);
  const togglePanel = usePanelStore(s => s.togglePanel);
  const openPanels = panels.filter(panel => openPanelIds[panel.id]);

  return (
    <>
      <div className="pointer-events-none absolute inset-y-3 right-14 z-10 flex w-[min(18rem,calc(100%-5rem))] flex-col gap-3">
        {openPanels.map(panel => (
          <section
            key={panel.id}
            className="pointer-events-auto flex min-h-0 flex-col overflow-hidden rounded-xl border bg-background/95 shadow-xl backdrop-blur"
          >
            <header className="flex shrink-0 items-center justify-between gap-2 border-b px-3 py-2">
              <h2 className="flex items-center gap-2 text-sm font-semibold">
                <panel.icon className="size-4 text-muted-foreground" />
                {panel.label}
              </h2>
              <button
                type="button"
                onClick={() => togglePanel(panel.id)}
                aria-label={`Close ${panel.label}`}
                className="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="size-4" />
              </button>
            </header>
            <div className="min-h-0 overflow-y-auto p-3 text-sm">{panel.content}</div>
          </section>
        ))}
      </div>

      <div className="absolute right-0 top-3 z-10 flex flex-col gap-2">
        {panels.map(panel => {
          const open = Boolean(openPanelIds[panel.id]);
          return (
            <button
              key={panel.id}
              type="button"
              onClick={() => togglePanel(panel.id)}
              aria-pressed={open}
              aria-label={panel.label}
              title={panel.label}
              className={`flex size-11 items-center justify-center rounded-l-lg border border-r-0 shadow-md transition-colors ${
                open
                  ? 'bg-background text-foreground'
                  : 'bg-background/80 text-muted-foreground hover:bg-background hover:text-foreground'
              }`}
            >
              <panel.icon className="size-5" />
            </button>
          );
        })}
      </div>
    </>
  );
}
