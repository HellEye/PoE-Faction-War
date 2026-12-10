import { ClientOnly, createFileRoute } from '@tanstack/react-router';
import { CastleMapPage } from '../features/map/castle-map-page';

export const Route = createFileRoute('/')({
  component: HomePage,
});

function HomePage() {
  return (
    <ClientOnly fallback={<p className="p-8 text-muted-foreground">Loading…</p>}>
      <CastleMapPage />
    </ClientOnly>
  );
}
