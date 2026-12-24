import { ClientOnly, createFileRoute } from '@tanstack/react-router';
import { useMemo } from 'react';
import { SiteHeader } from '../components/site-header';
import { useLeagueData } from '../features/map/use-league-data';
import { castlesForStrengthView, computeFactionStrength } from '../features/factions/faction-strength';
import { FactionStrengthOverviewView } from '../features/factions/faction-strength-overview';
import { FrontlineToggle } from '../features/factions/frontline-toggle';
import { useStrengthViewStore } from '../features/factions/strength-view-store';

export const Route = createFileRoute('/factions')({
  component: FactionsPage,
});

function FactionsPage() {
  return (
    <ClientOnly fallback={<p className="p-8 text-muted-foreground">Loading…</p>}>
      <FactionOverview />
    </ClientOnly>
  );
}

function FactionOverview() {
  const { factions, castles, stateByIndex, ready } = useLeagueData();
  const frontlineOnly = useStrengthViewStore(s => s.frontlineOnly);
  const overview = useMemo(
    () => computeFactionStrength(castlesForStrengthView(castles, frontlineOnly), stateByIndex, factions),
    [castles, stateByIndex, factions, frontlineOnly]
  );

  return (
    <main className="mx-auto max-w-6xl p-6">
      <SiteHeader current="factions" />
      <div className="mb-6 flex items-center justify-between gap-4">
        <h1 className="text-xl font-semibold">Faction strength</h1>
        <FrontlineToggle />
      </div>
      {!ready ? (
        <p className="text-muted-foreground">Loading factions…</p>
      ) : castles.length === 0 ? (
        <p className="text-muted-foreground">No castles yet.</p>
      ) : (
        <FactionStrengthOverviewView overview={overview} frontlineOnly={frontlineOnly} />
      )}
    </main>
  );
}
