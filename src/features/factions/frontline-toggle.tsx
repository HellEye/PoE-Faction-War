import { useStrengthViewStore } from './strength-view-store';

export function FrontlineToggle({ className = '' }: { className?: string }) {
  const frontlineOnly = useStrengthViewStore(s => s.frontlineOnly);
  const setFrontlineOnly = useStrengthViewStore(s => s.setFrontlineOnly);

  return (
    <button
      type="button"
      role="switch"
      aria-checked={frontlineOnly}
      onClick={() => setFrontlineOnly(!frontlineOnly)}
      className={`inline-flex items-center gap-2 text-sm ${className}`}
    >
      <span
        className={`relative inline-flex h-5 w-9 shrink-0 rounded-full border transition-colors ${
          frontlineOnly ? 'border-primary bg-primary' : 'bg-muted'
        }`}
      >
        <span
          className={`absolute top-0.5 size-3.5 rounded-full bg-background shadow transition-transform ${
            frontlineOnly ? 'translate-x-[1.125rem]' : 'translate-x-0.5'
          }`}
        />
      </span>
      Frontline only
    </button>
  );
}
