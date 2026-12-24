import { ClientOnly, createFileRoute } from '@tanstack/react-router';
import { CastleMapPage } from '../features/map/castle-map-page';
import { validateMapSearch } from '../features/map/castle-link';

export const Route = createFileRoute('/')({
  validateSearch: validateMapSearch,
  component: HomePage,
});

function HomePage() {
  const { castle } = Route.useSearch();
  return (
    <ClientOnly fallback={<p className="p-8 text-muted-foreground">Loading…</p>}>
      <CastleMapPage focusCastleId={castle ?? null} />
    </ClientOnly>
  );
}
