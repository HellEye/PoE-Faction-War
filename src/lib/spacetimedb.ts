import type { Identity } from 'spacetimedb';
import { DbConnection, type ErrorContext } from '../module_bindings';

const HOST = import.meta.env.VITE_SPACETIMEDB_HOST ?? 'ws://localhost:3000';
const DB_NAME = import.meta.env.VITE_SPACETIMEDB_DB_NAME ?? 'poe-faction-war-dev';

// Pass the SpacetimeAuth ID token, or nothing for an anonymous connection.
export function buildConnection(token?: string) {
  return DbConnection.builder()
    .withUri(HOST)
    .withDatabaseName(DB_NAME)
    .withToken(token)
    .withAutomaticReconnect()
    .onConnect((_conn: DbConnection, identity: Identity) => {
      console.info('Connected to SpacetimeDB as', identity.toHexString());
    })
    .onConnectError((_ctx: ErrorContext, err: Error) => {
      console.error('SpacetimeDB connection error:', err);
    });
}
