import { ClientOnly, createFileRoute } from '@tanstack/react-router';
import { CastleMapPage } from '../features/map/castle-map-page';
import { validateMapSearch } from '../features/map/castle-link';

export const Route = createFileRoute('/')({
  validateSearch: validateMapSearch,
  component: HomePage,
});

function HomePage() {
  const { castle } = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <ClientOnly fallback={<p className="p-8 text-muted-foreground">Loading…</p>}>
      <CastleMapPage
        selectedCastleId={castle ?? null}
        onSelectCastle={id =>
          // Replace rather than push so each map click doesn't add a history entry.
          navigate({ search: id === null ? {} : { castle: id }, replace: true })
        }
      />
    </ClientOnly>
  );
}
