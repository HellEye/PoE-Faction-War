// Client-side faction presentation. Keyed by faction name from the DB.
// Add entries here once icon assets are available; factions without an
// icon fall back to a colored dot using the DB `color`.
export const factionIcons: Partial<Record<string, string>> = {};

export function getFactionIcon(name: string): string | undefined {
  return factionIcons[name];
}
