import { useTable } from 'spacetimedb/react';
import { tables } from '../../module_bindings';

export function useSession() {
  const [users, usersReady] = useTable(tables.myUser);
  const [admins, adminsReady] = useTable(tables.myAdmin);
  return {
    user: users[0] ?? null,
    isAdmin: admins.length > 0,
    ready: usersReady && adminsReady,
  };
}
