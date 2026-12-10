import {
  schema,
  table,
  t,
  SenderError,
  type InferSchema,
  type ReducerCtx,
} from 'spacetimedb/server';
import { ScheduleAt, type Identity, type Timestamp } from 'spacetimedb';
import { decide, voteWeight, type Vote } from './consensus';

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
    // Key into trust_tier_weight. Banned users' reports are accepted but never counted.
    trustTier: t.string(),
    // Replaces the tier weight for this user when set.
    trustOverride: t.option(t.f64()),
    banned: t.bool(),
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
    maxVoteShare: t.f64(),
    // Appended with a default so existing deployments migrate without a wipe.
    reportsPerMinute: t.u32().default(10),
  }
);

// Fixed-window counter of report changes (submit or retract) per identity.
// Private: only the reducer reads it.
const rateLimit = table(
  { name: 'rate_limit' },
  {
    identity: t.identity().primaryKey(),
    windowStartedAt: t.timestamp(),
    count: t.u32(),
  }
);

// Base vote weight per trust tier. Guests (no signed-in user) use the 'guest' tier.
const trustTierWeight = table(
  { name: 'trust_tier_weight', public: true },
  {
    tier: t.string().primaryKey(),
    weight: t.f64(),
  }
);

// Feeds the activity page. Reason is 'admin', 'consensus' or 'revert'.
const castleEvent = table(
  {
    name: 'castle_event',
    public: true,
    indexes: [{ accessor: 'byCastle', algorithm: 'btree', columns: ['castleId'] }],
  },
  {
    id: t.u64().primaryKey().autoInc(),
    castleId: t.u32(),
    oldFaction: t.option(t.u8()),
    newFaction: t.option(t.u8()),
    at: t.timestamp(),
    reason: t.string(),
  }
);

// Public on purpose: admin actions are visible to everyone.
const auditLog = table(
  { name: 'audit_log', public: true },
  {
    id: t.u64().primaryKey().autoInc(),
    at: t.timestamp(),
    actor: t.identity(),
    action: t.string(),
    target: t.string(),
    summary: t.string(),
  }
);

// Static bonuses of the few maps associated with a castle. Admin-editable.
const castleMap = table(
  {
    name: 'castle_map',
    public: true,
    indexes: [{ accessor: 'byCastle', algorithm: 'btree', columns: ['castleId'] }],
  },
  {
    id: t.u64().primaryKey().autoInc(),
    castleId: t.u32(),
    name: t.string(),
    bonusText: t.string(),
    tags: t.array(t.string()),
    sort: t.u32(),
  }
);

// Hunting grounds and other per-castle notes shown to players. Admin-editable.
const castleInfo = table(
  { name: 'castle_info', public: true },
  {
    castleId: t.u32().primaryKey(),
    info: t.string(),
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
  trustTierWeight,
  castleEvent,
  auditLog,
  castleMap,
  castleInfo,
  rateLimit,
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

const TRUST_TIERS = [
  { tier: 'guest', weight: 0.25 },
  { tier: 'untrusted', weight: 0.25 },
  { tier: 'new', weight: 0.5 },
  { tier: 'normal', weight: 1 },
  { tier: 'trusted', weight: 3 },
  { tier: 'creator', weight: 5 },
];

const CONSENSUS_CONFIG = {
  quorum: 3,
  ttlHours: 48,
  marginRatio: 1.5,
  maxVoteShare: 0.5,
  reportsPerMinute: 10,
};
const MICROS_PER_HOUR = 3_600n * 1_000_000n;
const MICROS_PER_MINUTE = 60n * 1_000_000n;
const TICK_INTERVAL_MICROS = 5n * 60n * 1_000_000n;

// TODO(auth): hardcoded shared password, remove when OAuth lands (see PLAN.md §7).
const ADMIN_PASSWORD = 'password123';

export const init = spacetimedb.init(ctx => {
  for (const f of FACTIONS) {
    ctx.db.faction.insert(f);
  }
  for (const t of TRUST_TIERS) {
    ctx.db.trustTierWeight.insert(t);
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
type StateRow = {
  castleId: number;
  ownerFaction: number | undefined;
  since: Timestamp | undefined;
  lastConfirmedAt: Timestamp | undefined;
  confidence: string;
  contested: boolean;
  locked: boolean;
  pendingFaction: number | undefined;
  pendingProgress: number;
};

function requireAdmin(ctx: Ctx) {
  if (!ctx.db.admin.identity.find(ctx.sender)) {
    throw new SenderError('Only admins can do this');
  }
}

function audit(ctx: Ctx, action: string, target: string, summary: string) {
  ctx.db.auditLog.insert({
    id: 0n,
    at: ctx.timestamp,
    actor: ctx.sender,
    action,
    target,
    summary,
  });
}

function factionName(ctx: Ctx, id: number | undefined): string {
  if (id === undefined) return 'none';
  return ctx.db.faction.id.find(id)?.name ?? String(id);
}

function requireCastle(ctx: Ctx, castleId: number) {
  const row = ctx.db.castle.id.find(castleId);
  if (!row) throw new SenderError(`Unknown castle ${castleId}`);
  return row;
}

// Records an owner change and resets pending progress. Admin-driven changes
// set `since` so reports made before now stop counting.
function applyOwner(
  ctx: Ctx,
  state: StateRow,
  factionId: number | undefined,
  reason: string,
  confidence: string,
  locked: boolean
) {
  if (state.ownerFaction !== factionId) {
    ctx.db.castleEvent.insert({
      id: 0n,
      castleId: state.castleId,
      oldFaction: state.ownerFaction,
      newFaction: factionId,
      at: ctx.timestamp,
      reason,
    });
  }
  ctx.db.castleState.castleId.update({
    ...state,
    ownerFaction: factionId,
    since: ctx.timestamp,
    lastConfirmedAt: ctx.timestamp,
    confidence,
    locked,
    pendingFaction: undefined,
    pendingProgress: 0,
  });
}

export const adminLogin = spacetimedb.reducer({ password: t.string() }, (ctx, { password }) => {
  if (password !== ADMIN_PASSWORD) {
    throw new SenderError('Wrong password');
  }
  if (!ctx.db.admin.identity.find(ctx.sender)) {
    ctx.db.admin.insert({ identity: ctx.sender, role: 'admin' });
  }
  audit(ctx, 'admin.login', 'admin', 'Signed in as admin');
});

export const adminLogout = spacetimedb.reducer(ctx => {
  if (!ctx.db.admin.identity.find(ctx.sender)) return;
  ctx.db.admin.identity.delete(ctx.sender);
  audit(ctx, 'admin.logout', 'admin', 'Signed out of admin');
});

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
    audit(ctx, 'castle.upsert', `${castles.length} castle(s)`, 'Bulk upsert of castles');
  }
);

export const adminUpdateCastle = spacetimedb.reducer(
  {
    id: t.u32(),
    name: t.string(),
    x: t.f64(),
    y: t.f64(),
    notes: t.string(),
    influenceRadius: t.option(t.f64()),
  },
  (ctx, args) => {
    requireAdmin(ctx);
    const existing = requireCastle(ctx, args.id);
    const name = args.name.trim();
    if (!name) throw new SenderError('Castle name is required');
    ctx.db.castle.id.update({
      ...existing,
      name,
      x: args.x,
      y: args.y,
      notes: args.notes,
      influenceRadius: args.influenceRadius,
    });
    audit(ctx, 'castle.update', `castle ${args.id}`, `Edited ${name}`);
  }
);

export const adminSetCastleOwner = spacetimedb.reducer(
  {
    castleId: t.u32(),
    factionId: t.option(t.u8()),
    confidence: t.string(),
    locked: t.bool(),
  },
  (ctx, { castleId, factionId, confidence, locked }) => {
    requireAdmin(ctx);
    const state = ctx.db.castleState.castleId.find(castleId);
    if (!state) throw new SenderError(`Unknown castle ${castleId}`);
    const before = factionName(ctx, state.ownerFaction);
    applyOwner(ctx, state, factionId, 'admin', confidence, locked);
    audit(
      ctx,
      'castle.owner',
      `castle ${castleId}`,
      `${before} -> ${factionName(ctx, factionId)}${locked ? ' (locked)' : ''}`
    );
  }
);

// Undoes the last `steps` owner changes by restoring the owner from before
// the Nth most recent castle_event. Events are kept, so history stays intact.
export const adminRevertCastle = spacetimedb.reducer(
  { castleId: t.u32(), steps: t.u32() },
  (ctx, { castleId, steps }) => {
    requireAdmin(ctx);
    const state = ctx.db.castleState.castleId.find(castleId);
    if (!state) throw new SenderError(`Unknown castle ${castleId}`);
    if (steps < 1) throw new SenderError('Steps must be at least 1');
    const history = [...ctx.db.castleEvent.byCastle.filter(castleId)].sort((a, b) =>
      a.id > b.id ? -1 : a.id < b.id ? 1 : 0
    );
    const target = history[steps - 1];
    if (!target) {
      throw new SenderError(`Castle ${castleId} has no change ${steps} step(s) back`);
    }
    const before = factionName(ctx, state.ownerFaction);
    applyOwner(ctx, state, target.oldFaction, 'revert', state.confidence, state.locked);
    audit(
      ctx,
      'castle.revert',
      `castle ${castleId}`,
      `${before} -> ${factionName(ctx, target.oldFaction)} (${steps} step(s) back)`
    );
  }
);

export const adminSetCastleInfo = spacetimedb.reducer(
  { castleId: t.u32(), info: t.string() },
  (ctx, { castleId, info }) => {
    requireAdmin(ctx);
    requireCastle(ctx, castleId);
    const text = info.trim();
    if (text) {
      const row = { castleId, info: text };
      if (ctx.db.castleInfo.castleId.find(castleId)) {
        ctx.db.castleInfo.castleId.update(row);
      } else {
        ctx.db.castleInfo.insert(row);
      }
    } else {
      ctx.db.castleInfo.castleId.delete(castleId);
    }
    audit(ctx, 'castle.info', `castle ${castleId}`, text ? 'Updated info' : 'Cleared info');
  }
);

export const adminUpsertCastleMap = spacetimedb.reducer(
  {
    id: t.u64(),
    castleId: t.u32(),
    name: t.string(),
    bonusText: t.string(),
    tags: t.array(t.string()),
    sort: t.u32(),
  },
  (ctx, args) => {
    requireAdmin(ctx);
    requireCastle(ctx, args.castleId);
    const name = args.name.trim();
    if (!name) throw new SenderError('Map name is required');
    const row = {
      castleId: args.castleId,
      name,
      bonusText: args.bonusText.trim(),
      tags: args.tags,
      sort: args.sort,
    };
    if (args.id === 0n) {
      ctx.db.castleMap.insert({ id: 0n, ...row });
      audit(ctx, 'map.create', `castle ${args.castleId}`, `Added map ${name}`);
      return;
    }
    if (!ctx.db.castleMap.id.find(args.id)) {
      throw new SenderError(`Unknown map ${args.id}`);
    }
    ctx.db.castleMap.id.update({ id: args.id, ...row });
    audit(ctx, 'map.update', `map ${args.id}`, `Edited map ${name}`);
  }
);

export const adminDeleteCastleMap = spacetimedb.reducer({ id: t.u64() }, (ctx, { id }) => {
  requireAdmin(ctx);
  const existing = ctx.db.castleMap.id.find(id);
  if (!existing) throw new SenderError(`Unknown map ${id}`);
  ctx.db.castleMap.id.delete(id);
  audit(ctx, 'map.delete', `map ${id}`, `Deleted map ${existing.name}`);
});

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
    const user = ctx.db.appUser.insert({
      id: 0n,
      displayName: name,
      createdAt: ctx.timestamp,
      trustTier: 'normal',
      trustOverride: undefined,
      banned: false,
    });
    ctx.db.userIdentity.insert({
      id: 0n,
      provider: 'dev',
      subject: user.id.toString(),
      userId: user.id,
    });
    audit(ctx, 'user.create', `user ${user.id}`, `Created ${name}`);
  }
);

export const adminSetUserTrust = spacetimedb.reducer(
  { userId: t.u64(), tier: t.string(), override: t.option(t.f64()) },
  (ctx, { userId, tier, override }) => {
    requireAdmin(ctx);
    const user = ctx.db.appUser.id.find(userId);
    if (!user) throw new SenderError(`Unknown user ${userId}`);
    if (!ctx.db.trustTierWeight.tier.find(tier)) {
      throw new SenderError(`Unknown trust tier ${tier}`);
    }
    if (override !== undefined && (!Number.isFinite(override) || override < 0)) {
      throw new SenderError('Override must be a non-negative number');
    }
    ctx.db.appUser.id.update({ ...user, trustTier: tier, trustOverride: override });
    recomputeAll(ctx);
    audit(
      ctx,
      'user.trust',
      `user ${userId}`,
      `${user.displayName}: ${tier}${override !== undefined ? ` (override ${override})` : ''}`
    );
  }
);

export const adminSetUserBanned = spacetimedb.reducer(
  { userId: t.u64(), banned: t.bool() },
  (ctx, { userId, banned }) => {
    requireAdmin(ctx);
    const user = ctx.db.appUser.id.find(userId);
    if (!user) throw new SenderError(`Unknown user ${userId}`);
    ctx.db.appUser.id.update({ ...user, banned });
    recomputeAll(ctx);
    audit(ctx, banned ? 'user.ban' : 'user.unban', `user ${userId}`, user.displayName);
  }
);

export const adminSetTierWeight = spacetimedb.reducer(
  { tier: t.string(), weight: t.f64() },
  (ctx, { tier, weight }) => {
    requireAdmin(ctx);
    const row = ctx.db.trustTierWeight.tier.find(tier);
    if (!row) throw new SenderError(`Unknown trust tier ${tier}`);
    if (!Number.isFinite(weight) || weight < 0) {
      throw new SenderError('Weight must be a non-negative number');
    }
    ctx.db.trustTierWeight.tier.update({ ...row, weight });
    recomputeAll(ctx);
    audit(ctx, 'tier.weight', tier, `Weight ${row.weight} -> ${weight}`);
  }
);

export const adminUpdateConfig = spacetimedb.reducer(
  {
    quorum: t.u32(),
    ttlHours: t.u32(),
    marginRatio: t.f64(),
    maxVoteShare: t.f64(),
    reportsPerMinute: t.u32(),
  },
  (ctx, args) => {
    requireAdmin(ctx);
    if (args.quorum < 1) throw new SenderError('Quorum must be at least 1');
    if (args.ttlHours < 1) throw new SenderError('TTL must be at least 1 hour');
    if (!(args.marginRatio > 0)) throw new SenderError('Margin ratio must be positive');
    if (!(args.maxVoteShare > 0 && args.maxVoteShare <= 1)) {
      throw new SenderError('Max vote share must be in (0, 1]');
    }
    if (args.reportsPerMinute < 1) throw new SenderError('Reports per minute must be at least 1');
    ctx.db.consensusConfig.id.update({ id: 0, ...args });
    recomputeAll(ctx);
    audit(
      ctx,
      'config.update',
      'consensus',
      `quorum ${args.quorum}, ttl ${args.ttlHours}h, margin ${args.marginRatio}, max share ${args.maxVoteShare}, ${args.reportsPerMinute} report changes/min`
    );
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

type ConsensusConfig = typeof CONSENSUS_CONFIG;

function loadConfig(ctx: Ctx): ConsensusConfig {
  return ctx.db.consensusConfig.id.find(0) ?? CONSENSUS_CONFIG;
}

function findOwnReport(ctx: Ctx, castleId: number) {
  return [...ctx.db.report.byCastleReporter.filter([castleId, ctx.sender])][0];
}

// Banned users' reports are kept but weigh 0. Signed-in users are capped by
// maxVoteShare, so one account can never reach quorum alone.
function voterWeight(ctx: Ctx, reporter: Identity, config: ConsensusConfig): number {
  const tierWeight = (tier: string) => ctx.db.trustTierWeight.tier.find(tier)?.weight ?? 0;
  const session = ctx.db.userSession.identity.find(reporter);
  if (!session) {
    return voteWeight(tierWeight('guest'), config.maxVoteShare, config.quorum);
  }
  const user = ctx.db.appUser.id.find(session.userId);
  if (!user || user.banned) return 0;
  const base = user.trustOverride ?? tierWeight(user.trustTier);
  return voteWeight(base, config.maxVoteShare, config.quorum);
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
    votes.push({ faction: r.claimedFaction, weight: voterWeight(ctx, r.reporter, config) });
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

function recomputeAll(ctx: Ctx) {
  for (const state of [...ctx.db.castleState.iter()]) {
    recomputeCastle(ctx, state.castleId);
  }
}

// Fixed one-minute window per identity, shared by submit and retract so
// flipping a report back and forth still counts against the budget.
function consumeReportBudget(ctx: Ctx) {
  const limit = loadConfig(ctx).reportsPerMinute;
  const now = ctx.timestamp;
  const row = ctx.db.rateLimit.identity.find(ctx.sender);
  const windowOpen =
    row !== null &&
    now.microsSinceUnixEpoch - row.windowStartedAt.microsSinceUnixEpoch < MICROS_PER_MINUTE;
  if (!row || !windowOpen) {
    const fresh = { identity: ctx.sender, windowStartedAt: now, count: 1 };
    if (row) ctx.db.rateLimit.identity.update(fresh);
    else ctx.db.rateLimit.insert(fresh);
    return;
  }
  if (row.count >= limit) {
    throw new SenderError(`Too many report changes; try again in a minute (limit ${limit}/min)`);
  }
  ctx.db.rateLimit.identity.update({ ...row, count: row.count + 1 });
}

// Reporting is open to guests, who count for less (see trust_tier_weight 'guest').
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
    consumeReportBudget(ctx);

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
  consumeReportBudget(ctx);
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
    recomputeAll(ctx);
  }
);
