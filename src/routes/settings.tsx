import { ClientOnly, createFileRoute } from '@tanstack/react-router';
import { SiteHeader } from '../components/site-header';
import { FactionSelector } from '../features/settings/faction-selector';

export const Route = createFileRoute('/settings')({
  component: SettingsPage,
});

function SettingsPage() {
  return (
    <main className="mx-auto max-w-3xl p-6">
      <SiteHeader current="settings" />
      <h1 className="mb-6 text-xl font-semibold">Settings</h1>
      <ClientOnly fallback={<p className="text-muted-foreground">Loading…</p>}>
        <FactionSelector />
      </ClientOnly>
    </main>
  );
}
