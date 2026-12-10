import {
  schema,
  table,
  t,
  SenderError,
  type InferSchema,
  type ReducerCtx,
} from 'spacetimedb/server';

const faction = table(
  { name: 'faction', public: true },
  {
    id: t.u8().primaryKey(),
    name: t.string(),
    color: t.string(),
  }
);

const castle = table(
  { name: 'castle', public: true },
  {
    id: t.u32().primaryKey(),
    name: t.string(),
    x: t.f64(),
    y: t.f64(),
    influenceRadius: t.option(t.f64()),
    notes: t.string(),
  }
);

const castleState = table(
  { name: 'castle_state', public: true },
  {
    castleId: t.u32().primaryKey(),
    ownerFaction: t.option(t.u8()),
    since: t.option(t.timestamp()),
    lastConfirmedAt: t.option(t.timestamp()),
    confidence: t.string(),
    contested: t.bool(),
    locked: t.bool(),
    pendingFaction: t.option(t.u8()),
    pendingProgress: t.f64(),
  }
);

const admin = table(
  { name: 'admin' },
  {
    identity: t.identity().primaryKey(),
    role: t.string(),
  }
);

const appUser = table(
  { name: 'app_user', public: true },
  {
    id: t.u64().primaryKey().autoInc(),
    displayName: t.string(),
    createdAt: t.timestamp(),
  }
);

// One app_user can have several identities (dev, and later OAuth providers).
const userIdentity = table(
  {
    name: 'user_identity',
    indexes: [
      { accessor: 'byProviderSubject', algorithm: 'btree', columns: ['provider', 'subject'] },
    ],
  },
  {
    id: t.u64().primaryKey().autoInc(),
    provider: t.string(),
    subject: t.string(),
    userId: t.u64().index('btree'),
  }
);

// Which app_user a connection identity is currently acting as.
const userSession = table(
  { name: 'user_session' },
  {
    identity: t.identity().primaryKey(),
    userId: t.u64(),
    signedInAt: t.timestamp(),
  }
);

const CastleInput = t.object('CastleInput', {
  id: t.u32(),
  name: t.string(),
  x: t.f64(),
  y: t.f64(),
  notes: t.string(),
});

const spacetimedb = schema({
  faction,
  castle,
  castleState,
  admin,
  appUser,
  userIdentity,
  userSession,
});
export default spacetimedb;

// Per-caller views: each client only sees its own user and admin row.
export const myUser = spacetimedb.view(
  { name: 'my_user', public: true },
  t.option(appUser.rowType),
  ctx => {
    const session = ctx.db.userSession.identity.find(ctx.sender);
    if (!session) return undefined;
    return ctx.db.appUser.id.find(session.userId) ?? undefined;
  }
);

export const myAdmin = spacetimedb.view(
  { name: 'my_admin', public: true },
  t.option(admin.rowType),
  ctx => ctx.db.admin.identity.find(ctx.sender) ?? undefined
);

const FACTIONS = [
  { id: 1, name: 'Ezomyte', color: '#3b82f6' },
  { id: 2, name: 'Maraketh', color: '#f59e0b' },
  { id: 3, name: 'Karui', color: '#10b981' },
];

export const init = spacetimedb.init(ctx => {
  for (const f of FACTIONS) {
    ctx.db.faction.insert(f);
  }
  // The publisher is the first admin; ctx.sender is the module owner in init.
  ctx.db.admin.insert({ identity: ctx.sender, role: 'owner' });
});

type Ctx = ReducerCtx<InferSchema<typeof spacetimedb>>;

function requireAdmin(ctx: Ctx) {
  if (!ctx.db.admin.identity.find(ctx.sender)) {
    throw new SenderError('Only admins can do this');
  }
}

export const upsertCastles = spacetimedb.reducer(
  { castles: t.array(CastleInput) },
  (ctx, { castles }) => {
    requireAdmin(ctx);
    for (const c of castles) {
      const existing = ctx.db.castle.id.find(c.id);
      if (existing) {
        ctx.db.castle.id.update({ ...existing, name: c.name, x: c.x, y: c.y, notes: c.notes });
      } else {
        ctx.db.castle.insert({
          id: c.id,
          name: c.name,
          x: c.x,
          y: c.y,
          influenceRadius: undefined,
          notes: c.notes,
        });
      }
      if (!ctx.db.castleState.castleId.find(c.id)) {
        ctx.db.castleState.insert({
          castleId: c.id,
          ownerFaction: undefined,
          since: undefined,
          lastConfirmedAt: undefined,
          confidence: 'unknown',
          contested: false,
          locked: false,
          pendingFaction: undefined,
          pendingProgress: 0,
        });
      }
    }
  }
);

export const setCastleOwner = spacetimedb.reducer(
  { castleId: t.u32(), factionId: t.option(t.u8()), confidence: t.string() },
  (ctx, { castleId, factionId, confidence }) => {
    requireAdmin(ctx);
    const state = ctx.db.castleState.castleId.find(castleId);
    if (!state) {
      throw new SenderError(`Unknown castle ${castleId}`);
    }
    ctx.db.castleState.castleId.update({
      ...state,
      ownerFaction: factionId,
      since: ctx.timestamp,
      lastConfirmedAt: ctx.timestamp,
      confidence,
      pendingFaction: undefined,
      pendingProgress: 0,
    });
  }
);

// Dev stub: creates a user with a `dev` identity. OAuth providers will create
// identities with their own provider name and subject, linked to the same table.
export const adminCreateUser = spacetimedb.reducer(
  { displayName: t.string() },
  (ctx, { displayName }) => {
    requireAdmin(ctx);
    const name = displayName.trim();
    if (!name) {
      throw new SenderError('Display name is required');
    }
    const user = ctx.db.appUser.insert({ id: 0n, displayName: name, createdAt: ctx.timestamp });
    ctx.db.userIdentity.insert({
      id: 0n,
      provider: 'dev',
      subject: user.id.toString(),
      userId: user.id,
    });
  }
);

// Dev stub: unauthenticated on purpose so testers can switch between users.
// Replace with real auth before exposing the app publicly.
export const devSignIn = spacetimedb.reducer({ userId: t.u64() }, (ctx, { userId }) => {
  if (!ctx.db.appUser.id.find(userId)) {
    throw new SenderError(`Unknown user ${userId}`);
  }
  const session = { identity: ctx.sender, userId, signedInAt: ctx.timestamp };
  if (ctx.db.userSession.identity.find(ctx.sender)) {
    ctx.db.userSession.identity.update(session);
  } else {
    ctx.db.userSession.insert(session);
  }
});

export const devSignOut = spacetimedb.reducer(ctx => {
  ctx.db.userSession.identity.delete(ctx.sender);
});
