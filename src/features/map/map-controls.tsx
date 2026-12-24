import { useState, type ReactNode } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  RefreshCcw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

type PanDirection = 'up' | 'down' | 'left' | 'right';

type MapControlsProps = {
  onZoomIn: () => void;
  onZoomOut: () => void;
  onReset: () => void;
  onPan: (direction: PanDirection) => void;
};

export function MapControls({ onZoomIn, onZoomOut, onReset, onPan }: MapControlsProps) {
  const [folded, setFolded] = useState(false);

  return (
    <div className="absolute bottom-4 left-4 z-10 flex flex-col items-start gap-2 rounded-xl border bg-background/90 p-2 shadow-lg backdrop-blur">
      <button
        type="button"
        onClick={() => setFolded(value => !value)}
        aria-expanded={!folded}
        aria-label={folded ? 'Show map controls' : 'Hide map controls'}
        title={folded ? 'Show map controls' : 'Hide map controls'}
        className="flex size-8 items-center justify-center self-end rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        {folded ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
      </button>

      {!folded && (
        <>
          <div className="grid grid-cols-3 gap-1 self-center">
            <span />
            <ControlButton label="Pan up" onClick={() => onPan('up')}>
              <ArrowUp className="size-4" />
            </ControlButton>
            <span />
            <ControlButton label="Pan left" onClick={() => onPan('left')}>
              <ArrowLeft className="size-4" />
            </ControlButton>
            <ControlButton label="Reset view" onClick={onReset}>
              <RefreshCcw className="size-4" />
            </ControlButton>
            <ControlButton label="Pan right" onClick={() => onPan('right')}>
              <ArrowRight className="size-4" />
            </ControlButton>
            <span />
            <ControlButton label="Pan down" onClick={() => onPan('down')}>
              <ArrowDown className="size-4" />
            </ControlButton>
            <span />
          </div>

          <div className="flex w-full gap-1">
            <ControlButton label="Zoom in" onClick={onZoomIn} className="flex-1">
              <ZoomIn className="size-4" />
            </ControlButton>
            <ControlButton label="Zoom out" onClick={onZoomOut} className="flex-1">
              <ZoomOut className="size-4" />
            </ControlButton>
          </div>
        </>
      )}
    </div>
  );
}

function ControlButton({
  label,
  onClick,
  className = '',
  children,
}: {
  label: string;
  onClick: () => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`flex size-8 items-center justify-center rounded-md border bg-card hover:bg-muted ${className}`}
    >
      {children}
    </button>
  );
}
