import {
  schema,
  table,
  t,
  SenderError,
  type InferSchema,
  type ReducerCtx,
} from 'spacetimedb/server';
import { ScheduleAt } from 'spacetimedb';
import { decide, type Vote } from './consensus';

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

// Private on purpose: other players' votes stay hidden. Clients read their own via my_reports.
const report = table(
  {
    name: 'report',
    indexes: [
      { accessor: 'byCastleReporter', algorithm: 'btree', columns: ['castleId', 'reporter'] },
    ],
  },
  {
    id: t.u64().primaryKey().autoInc(),
    castleId: t.u32().index('btree'),
    reporter: t.identity().index('btree'),
    claimedFaction: t.u8(),
    createdAt: t.timestamp(),
  }
);

const consensusConfig = table(
  { name: 'consensus_config', public: true },
  {
    id: t.u8().primaryKey(),
    quorum: t.u32(),
    ttlHours: t.u32(),
    marginRatio: t.f64(),
    guestWeight: t.f64(),
  }
);

// Feeds the activity page. Reason is 'admin' or 'consensus'.
const castleEvent = table(
  { name: 'castle_event', public: true },
  {
    id: t.u64().primaryKey().autoInc(),
    castleId: t.u32(),
    oldFaction: t.option(t.u8()),
    newFaction: t.option(t.u8()),
    at: t.timestamp(),
    reason: t.string(),
  }
);

const consensusTickTimer = table(
  { name: 'consensus_tick_timer' },
  {
    scheduledId: t.u64().primaryKey().autoInc(),
    scheduledAt: t.scheduleAt(),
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
  report,
  consensusConfig,
  castleEvent,
  consensusTickTimer,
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

// The caller's own reports only, so other players' votes stay private.
export const myReports = spacetimedb.view(
  { name: 'my_reports', public: true },
  t.array(report.rowType),
  ctx => [...ctx.db.report.reporter.filter(ctx.sender)]
);

const FACTIONS = [
  { id: 1, name: 'Ezomyte', color: '#3b82f6' },
  { id: 2, name: 'Maraketh', color: '#f59e0b' },
  { id: 3, name: 'Karui', color: '#10b981' },
];

const CONSENSUS_CONFIG = { quorum: 3, ttlHours: 48, marginRatio: 1.5, guestWeight: 0.25 };
const MICROS_PER_HOUR = 3_600n * 1_000_000n;
const TICK_INTERVAL_MICROS = 5n * 60n * 1_000_000n;

export const init = spacetimedb.init(ctx => {
  for (const f of FACTIONS) {
    ctx.db.faction.insert(f);
  }
  // The publisher is the first admin; ctx.sender is the module owner in init.
  ctx.db.admin.insert({ identity: ctx.sender, role: 'owner' });
  ctx.db.consensusConfig.insert({ id: 0, ...CONSENSUS_CONFIG });
  ctx.db.consensusTickTimer.insert({
    scheduledId: 0n,
    scheduledAt: ScheduleAt.interval(TICK_INTERVAL_MICROS),
  });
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
    if (state.ownerFaction !== factionId) {
      ctx.db.castleEvent.insert({
        id: 0n,
        castleId,
        oldFaction: state.ownerFaction,
        newFaction: factionId,
        at: ctx.timestamp,
        reason: 'admin',
      });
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

type ConsensusConfig = {
  quorum: number;
  ttlHours: number;
  marginRatio: number;
  guestWeight: number;
};

function loadConfig(ctx: Ctx): ConsensusConfig {
  return ctx.db.consensusConfig.id.find(0) ?? CONSENSUS_CONFIG;
}

function findOwnReport(ctx: Ctx, castleId: number) {
  return [...ctx.db.report.byCastleReporter.filter([castleId, ctx.sender])][0];
}

// Reports made before the castle's last change don't count, so a flip
// doesn't get undone by votes that were already cast.
function recomputeCastle(ctx: Ctx, castleId: number) {
  const state = ctx.db.castleState.castleId.find(castleId);
  if (!state || state.locked) return;

  const config = loadConfig(ctx);
  const now = ctx.timestamp.microsSinceUnixEpoch;
  const ttl = BigInt(config.ttlHours) * MICROS_PER_HOUR;
  const since = state.since?.microsSinceUnixEpoch ?? 0n;

  const votes: Vote[] = [];
  for (const r of [...ctx.db.report.castleId.filter(castleId)]) {
    const at = r.createdAt.microsSinceUnixEpoch;
    if (now - at > ttl || at <= since) continue;
    const signedIn = ctx.db.userSession.identity.find(r.reporter) != null;
    votes.push({ faction: r.claimedFaction, weight: signedIn ? 1 : config.guestWeight });
  }

  const decision = decide(state.ownerFaction, votes, config);
  if (decision.kind === 'flip') {
    ctx.db.castleEvent.insert({
      id: 0n,
      castleId,
      oldFaction: state.ownerFaction,
      newFaction: decision.faction,
      at: ctx.timestamp,
      reason: 'consensus',
    });
    ctx.db.castleState.castleId.update({
      ...state,
      ownerFaction: decision.faction,
      since: ctx.timestamp,
      lastConfirmedAt: ctx.timestamp,
      confidence: decision.score >= 2 * config.quorum ? 'high' : 'medium',
      contested: decision.contested,
      pendingFaction: undefined,
      pendingProgress: 0,
    });
    return;
  }

  ctx.db.castleState.castleId.update({
    ...state,
    lastConfirmedAt: decision.confirmed ? ctx.timestamp : state.lastConfirmedAt,
    contested: decision.contested,
    pendingFaction: decision.pending?.faction,
    pendingProgress: decision.pending?.progress ?? 0,
  });
}

// Reporting is open to guests, who count for less (see consensus_config.guestWeight).
export const submitReport = spacetimedb.reducer(
  { castleId: t.u32(), factionId: t.u8() },
  (ctx, { castleId, factionId }) => {
    const state = ctx.db.castleState.castleId.find(castleId);
    if (!state) {
      throw new SenderError(`Unknown castle ${castleId}`);
    }
    if (!ctx.db.faction.id.find(factionId)) {
      throw new SenderError(`Unknown faction ${factionId}`);
    }
    if (state.locked) {
      throw new SenderError('This castle is locked');
    }

    const existing = findOwnReport(ctx, castleId);
    if (existing) {
      ctx.db.report.id.update({ ...existing, claimedFaction: factionId, createdAt: ctx.timestamp });
    } else {
      ctx.db.report.insert({
        id: 0n,
        castleId,
        reporter: ctx.sender,
        claimedFaction: factionId,
        createdAt: ctx.timestamp,
      });
    }
    recomputeCastle(ctx, castleId);
  }
);

export const retractReport = spacetimedb.reducer({ castleId: t.u32() }, (ctx, { castleId }) => {
  const existing = findOwnReport(ctx, castleId);
  if (!existing) return;
  ctx.db.report.id.delete(existing.id);
  recomputeCastle(ctx, castleId);
});

// Runs every TICK_INTERVAL_MICROS. Drops expired reports, then re-evaluates
// every castle so reports that aged out can release a pending flip.
export const runConsensusTick = spacetimedb.reducer(
  { onSchedule: consensusTickTimer },
  { timer: consensusTickTimer.rowType },
  (ctx, _timer) => {
    if (!ctx.sender.isEqual(ctx.databaseIdentity)) {
      throw new SenderError('Only the scheduler can run this');
    }
    const config = loadConfig(ctx);
    const now = ctx.timestamp.microsSinceUnixEpoch;
    const ttl = BigInt(config.ttlHours) * MICROS_PER_HOUR;
    for (const r of [...ctx.db.report.iter()]) {
      if (now - r.createdAt.microsSinceUnixEpoch > ttl) {
        ctx.db.report.id.delete(r.id);
      }
    }
    for (const state of [...ctx.db.castleState.iter()]) {
      recomputeCastle(ctx, state.castleId);
    }
  }
);
