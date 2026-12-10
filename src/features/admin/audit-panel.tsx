import { useTable } from 'spacetimedb/react';
import { tables } from '../../module_bindings';

const MAX_ROWS = 200;

export function AuditPanel() {
  const [entries, ready] = useTable(tables.auditLog);

  if (!ready) return <p className="text-muted-foreground">Loading…</p>;

  const recent = [...entries].sort((a, b) => (a.id > b.id ? -1 : a.id < b.id ? 1 : 0)).slice(0, MAX_ROWS);

  return (
    <section className="flex flex-col gap-2">
      {recent.length === 0 ? (
        <p className="text-muted-foreground">No admin actions yet.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-left text-sm">
            <thead className="bg-muted/50 text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">When</th>
                <th className="px-3 py-2 font-medium">Actor</th>
                <th className="px-3 py-2 font-medium">Action</th>
                <th className="px-3 py-2 font-medium">Target</th>
                <th className="px-3 py-2 font-medium">Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {recent.map(e => (
                <tr key={e.id.toString()}>
                  <td className="whitespace-nowrap px-3 py-2">{e.at.toDate().toLocaleString()}</td>
                  <td className="px-3 py-2 font-mono text-xs">{e.actor.toHexString().slice(0, 10)}</td>
                  <td className="px-3 py-2">{e.action}</td>
                  <td className="px-3 py-2">{e.target}</td>
                  <td className="px-3 py-2">{e.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
