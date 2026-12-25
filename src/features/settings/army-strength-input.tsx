import { useArmyStrengthStore } from './army-strength-store';

export function ArmyStrengthInput() {
  const armyStrength = useArmyStrengthStore(s => s.armyStrength);
  const setArmyStrength = useArmyStrengthStore(s => s.setArmyStrength);

  return (
    <section className="flex flex-col gap-3">
      <div>
        <h2 className="font-medium">Your army strength</h2>
        <p className="text-sm text-muted-foreground">
          Shows how long until an enemy castle's army falls to yours. Saved in this browser.
        </p>
      </div>
      <div className="flex items-center gap-3">
        <input
          type="number"
          inputMode="numeric"
          min={1}
          step={1}
          placeholder="e.g. 1300000"
          aria-label="Your army strength"
          value={armyStrength ?? ''}
          onChange={event => {
            const { value } = event.target;
            if (value === '') {
              setArmyStrength(null);
              return;
            }
            const parsed = Number(value);
            if (Number.isInteger(parsed) && parsed > 0) setArmyStrength(parsed);
          }}
          className="w-48 rounded-md border bg-background px-3 py-1.5 text-sm tabular-nums"
        />
        {armyStrength !== null && (
          <button
            type="button"
            onClick={() => setArmyStrength(null)}
            className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            Clear
          </button>
        )}
      </div>
    </section>
  );
}
