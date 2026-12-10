import type { Identity } from 'spacetimedb';
import { DbConnection, type ErrorContext } from '../module_bindings';

const HOST = import.meta.env.VITE_SPACETIMEDB_HOST ?? 'ws://localhost:3000';
const DB_NAME = import.meta.env.VITE_SPACETIMEDB_DB_NAME ?? 'poe-faction-war-dev';
const TOKEN_KEY = `${HOST}/${DB_NAME}/auth_token`;
// The module is also evaluated during SSR, where localStorage does not exist.
const savedToken = typeof window !== 'undefined' ? localStorage.getItem(TOKEN_KEY) : null;

export const connectionBuilder = DbConnection.builder()
  .withUri(HOST)
  .withDatabaseName(DB_NAME)
  .withToken(savedToken ?? undefined)
  .withAutomaticReconnect()
  .onConnect((_conn: DbConnection, identity: Identity, token: string) => {
    localStorage.setItem(TOKEN_KEY, token);
    console.info('Connected to SpacetimeDB as', identity.toHexString());
  })
  .onConnectError((_ctx: ErrorContext, err: Error) => {
    console.error('SpacetimeDB connection error:', err);
  });
