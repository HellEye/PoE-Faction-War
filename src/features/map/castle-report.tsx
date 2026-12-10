import { useState } from 'react';
import { useReducer, useTable } from 'spacetimedb/react';
import { reducers, tables } from '../../module_bindings';
import { FactionMark } from '../../components/faction-mark';

type Faction = { id: number; name: string; color: string };

type CastleReportProps = {
  castleId: number;
  factions: readonly Faction[];
  pendingFaction: Faction | undefined;
  pendingProgress: number;
};

export function CastleReport({ castleId, factions, pendingFaction, pendingProgress }: CastleReportProps) {
  const [myReports] = useTable(tables.myReports);
  const submitReport = useReducer(reducers.submitReport);
  const retractReport = useReducer(reducers.retractReport);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const myReport = myReports.find(r => r.castleId === castleId);
  const myFaction = factions.find(f => f.id === myReport?.claimedFaction);

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-4 flex flex-col gap-3 border-t pt-4">
      {pendingFaction && (
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <FactionMark name={pendingFaction.name} color={pendingFaction.color} />
              Pending {pendingFaction.name}
            </span>
            <span>{Math.round(pendingProgress * 100)}%</span>
          </div>
          <div
            className="h-2 overflow-hidden rounded-full bg-muted"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(pendingProgress * 100)}
          >
            <div
              className="h-full"
              style={{ width: `${Math.round(pendingProgress * 100)}%`, backgroundColor: pendingFaction.color }}
            />
          </div>
        </div>
      )}

      <div className="flex flex-col gap-2">
        <p className="text-xs text-muted-foreground">
          {myFaction ? (
            <>Your report: <span className="font-medium text-foreground">{myFaction.name}</span></>
          ) : (
            'Report who holds this castle. Guest reports count for less.'
          )}
        </p>
        <div className="flex flex-wrap gap-2">
          {factions.map(faction => (
            <button
              key={faction.id}
              type="button"
              disabled={busy}
              aria-pressed={myReport?.claimedFaction === faction.id}
              onClick={() => run(() => submitReport({ castleId, factionId: faction.id }))}
              className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-xs hover:bg-muted disabled:opacity-50 ${
                myReport?.claimedFaction === faction.id ? 'border-foreground font-medium' : ''
              }`}
            >
              <FactionMark name={faction.name} color={faction.color} />
              {faction.name}
            </button>
          ))}
        </div>
        {myReport && (
          <button
            type="button"
            disabled={busy}
            onClick={() => run(() => retractReport({ castleId }))}
            className="self-start text-xs text-muted-foreground underline hover:text-foreground disabled:opacity-50"
          >
            Retract my report
          </button>
        )}
        {error && <p className="text-xs text-red-600">{error}</p>}
      </div>
    </div>
  );
}
