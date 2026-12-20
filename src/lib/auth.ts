import type { AuthProviderProps } from 'react-oidc-context';

// Public client ID from the SpacetimeAuth portal. It must match AUTH_CLIENT_ID in spacetimedb/src/index.ts.
export const AUTH_CLIENT_ID = 'client_035CUVJlJ53SoZTrmbmzMg';
export const AUTH_AUTHORITY = 'https://auth.spacetimedb.com/oidc';

// Needs the browser because the redirect URI is built from the current origin.
export function authConfig(): AuthProviderProps {
  return {
    authority: AUTH_AUTHORITY,
    client_id: AUTH_CLIENT_ID,
    redirect_uri: `${window.location.origin}/callback`,
    scope: 'openid profile email',
    response_type: 'code',
    // Reload after sign-in so the SpacetimeDB connection is built with the token.
    onSigninCallback: () => window.location.replace('/'),
  };
}
