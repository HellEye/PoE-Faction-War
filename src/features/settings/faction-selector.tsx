import { useLeagueData } from '../map/use-league-data';
import { FactionMark } from '../../components/faction-mark';
import { useFactionSelectionStore } from './faction-selection-store';

export function FactionSelector() {
  const { factions, ready } = useLeagueData();
  const ownFaction = useFactionSelectionStore(s => s.ownFaction);
  const setOwnFaction = useFactionSelectionStore(s => s.setOwnFaction);

  return (
    <section className="flex flex-col gap-3">
      <div>
        <h2 className="font-medium">Your faction</h2>
        <p className="text-sm text-muted-foreground">
          Used to find enemy castles on your frontline. Saved in this browser.
        </p>
      </div>
      {!ready ? (
        <p className="text-sm text-muted-foreground">Loading factions…</p>
      ) : factions.length === 0 ? (
        <p className="text-sm text-muted-foreground">No factions yet.</p>
      ) : (
        <div role="radiogroup" aria-label="Your faction" className="grid gap-2 sm:grid-cols-2">
          {factions.map(faction => {
            const selected = faction.name === ownFaction;
            return (
              <button
                key={faction.name}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setOwnFaction(faction.name)}
                className={`flex items-center gap-3 rounded-md border px-3 py-2 text-left text-sm transition-colors ${
                  selected ? 'border-foreground bg-foreground/5 font-medium' : 'hover:bg-muted'
                }`}
              >
                <FactionMark name={faction.name} color={faction.color} />
                {faction.name}
              </button>
            );
          })}
        </div>
      )}
      {ownFaction !== null && (
        <button
          type="button"
          onClick={() => setOwnFaction(null)}
          className="self-start text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          Clear selection
        </button>
      )}
    </section>
  );
}
