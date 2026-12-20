// Intent first, strict evidence conjunctions. Near-miss orders are explicit
// UNSUPPORTED/CLARIFY — never silently substituted with a template app.
const has = (s, re) => re.test(s);
function customTitle(order, fallback) {
  const m = /call(?:ed)? it ["']?([A-Za-z0-9][A-Za-z0-9 _-]{1,40})["']?/i.exec(order);
  return m ? m[1].trim() : fallback;
}
const slugify = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'app';

const KINDS = [
  {
    kind: 'garage-ledger', title: 'Garage Ledger',
    evidence: (s) => has(s, /\b(vehicle|car|truck|garage)\b/i) && has(s, /\b(fuel|maintenance|service|repair)\b/i) && has(s, /\b(odometer|mpg|gallons|mileage)\b/i) && !has(s, /\b(book|booking|reserve|appointment|schedule)\b/i),
    entities: [{ name: 'ServiceEntry', fields: ['vehicle', 'date', 'type', 'odometer', 'gallons', 'cost', 'notes'] }],
    actions: ['create-entry', 'list-entries', 'update-entry', 'delete-entry', 'search', 'filter', 'totals', 'mpg', 'export-csv'],
    roles: [{ name: 'owner', permissions: ['entries:read', 'entries:write'] }],
    validation: ['date required', 'odometer >= 0', 'gallons >= 0', 'cost >= 0', 'type in fuel|service|repair|other'],
    acceptance: ['add persists across restart', 'edit and delete work', 'search/filter work', 'MPG and totals computed from stored rows', 'CSV export matches rows', 'invalid update rejected'],
  },
  {
    kind: 'lantern-catch', title: 'Lantern Catch',
    evidence: (s) => has(s, /\blanterns?\b/i) && has(s, /\bcatch\b/i) && has(s, /\b(falling|storm|canvas|game|score|lives)\b/i),
    entities: [{ name: 'Score', fields: ['player', 'score', 'level', 'createdAt'] }],
    actions: ['play', 'pause', 'resume', 'restart', 'settings', 'save-score', 'leaderboard'],
    roles: [{ name: 'player', permissions: ['game:play', 'scores:write', 'scores:read'] }],
    validation: ['score >= 0 integer', 'player name 1-40 chars'],
    acceptance: ['canvas game starts/pauses/restarts', 'catching changes score', 'storm orb costs a life', 'score persists in database', 'no ledger form present'],
  },
  {
    kind: 'trailhead-booking', title: 'Trailhead Gear Booking',
    evidence: (s) => has(s, /\b(trailhead|gear)\b/i) && has(s, /\b(book|booking|reserve|reservation|rental)\b/i) && has(s, /\b(inventory|stock|quantity|available)\b/i),
    entities: [
      { name: 'User', fields: ['email', 'passwordHash', 'role'] },
      { name: 'GearItem', fields: ['name', 'stock', 'pricePerDay'] },
      { name: 'Booking', fields: ['userId', 'itemId', 'date', 'quantity', 'status'] },
    ],
    actions: ['sign-up', 'sign-in', 'sign-out', 'list-gear', 'book', 'cancel-booking', 'my-bookings'],
    roles: [{ name: 'customer', permissions: ['gear:read', 'bookings:own'] }],
    validation: ['email shape', 'password >= 8 chars', 'quantity >= 1', 'date not in past', 'quantity <= available stock'],
    acceptance: ['wrong password refused', 'overbooking refused', 'cancel restores stock', 'accounts isolated', 'passwords hashed at rest', 'no first-user admin'],
  },
];

export function parseIntent(order) {
  if (order && typeof order === 'object') return parseStructuredSpec(order);
  if (typeof order !== 'string' || order.trim().length < 8) {
    return { ok: false, error: 'UNSUPPORTED_INTENT', detail: 'Order is empty or too short to derive entities/actions.' };
  }
  const hits = KINDS.filter((k) => k.evidence(order));
  if (hits.length !== 1) {
    return {
      ok: false, error: hits.length ? 'CLARIFY_INTENT' : 'UNSUPPORTED_INTENT',
      detail: hits.length === 0
        ? 'No domain schema matched with full evidence (entity + action + qualifier). Refusing to substitute a template app; provide a structured spec for a custom CRUD app.'
        : `Ambiguous intent matched ${hits.map((h) => h.kind).join(', ')}; Director must disambiguate.`,
    };
  }
  const k = hits[0];
  const title = customTitle(order, k.title);
  return { ok: true, order, kind: k.kind, title, slug: slugify(title), entities: k.entities, actions: k.actions, roles: k.roles, validation: k.validation, acceptance: k.acceptance, unknowns: [] };
}

// Generic any-app CRUD only from a Director-confirmed structured spec.
// Names are verbatim; invalid spec is CLARIFY, never silently repaired.
export function parseStructuredSpec(spec) {
  const bad = (d) => ({ ok: false, error: 'CLARIFY_INTENT', detail: d });
  if (!spec || typeof spec.title !== 'string' || !spec.title.trim()) return bad('Structured spec requires title.');
  if (!Array.isArray(spec.entities) || spec.entities.length < 1 || spec.entities.length > 6) return bad('Structured spec requires 1-6 entities.');
  const types = ['text', 'number', 'date', 'boolean', 'email'];
  for (const e of spec.entities) {
    if (!e || !/^[A-Za-z][A-Za-z0-9 _-]{0,40}$/.test(e.name || '')) return bad('Entity name invalid: ' + (e && e.name));
    if (!Array.isArray(e.fields) || e.fields.length < 1 || e.fields.length > 12) return bad('Entity ' + e.name + ' requires 1-12 fields.');
    for (const f of e.fields) {
      if (!f || !/^[a-z][a-zA-Z0-9_]{0,30}$/.test(f.name || '') || !types.includes(f.type)) return bad('Field invalid in ' + e.name + ': ' + JSON.stringify(f));
    }
  }
  const title = spec.title.trim();
  return {
    ok: true, order: JSON.stringify(spec), kind: 'generic-crud', title, slug: slugify(title),
    entities: spec.entities, actions: ['create', 'list', 'update', 'delete', 'search', 'export-csv'],
    roles: spec.auth ? [{ name: 'customer', permissions: ['records:own'] }] : [{ name: 'owner', permissions: ['records:read', 'records:write'] }],
    validation: ['required fields enforced', 'field types enforced', 'unknown fields rejected'],
    acceptance: ['create/list/update/delete/search work', 'validation rejects bad records', 'data persists across restart', 'CSV export matches rows'],
    auth: !!spec.auth, unknowns: [],
  };
}
