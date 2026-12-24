/**
 * In-memory, development-only reference implementation of device activation.
 * No real user, device, database, or network credentials. Do not import this
 * from a Next.js route or production firmware; see the phase-one design note.
 */
import { createHash, createHmac, randomBytes, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';

const digest = value => createHash('sha256').update(value).digest();
const equal = (left, right) => timingSafeEqual(left, right);
const minute = 60_000;

export class PairingError extends Error {
  constructor(code) {
    super(code);
    this.name = 'PairingError';
    this.code = code;
  }
}

function fail(code) { throw new PairingError(code); }
function validId(value) { return typeof value === 'string' && value.length > 0 && value.length <= 128; }

export function createPairingReference({
  mayAssign,
  mayRevoke,
  now = Date.now,
  ttlMs = 10 * minute,
  maxAttempts = 5,
  attemptWindowMs = 10 * minute,
} = {}) {
  if (typeof mayAssign !== 'function' || typeof mayRevoke !== 'function') throw new TypeError('Authorization policy is required');
  if (![ttlMs, maxAttempts, attemptWindowMs].every(v => Number.isSafeInteger(v) && v > 0)) throw new TypeError('Invalid limits');
  const devices = new Map();
  const sessions = new Map();
  const assignments = new Map();
  const attempts = new Map();
  const key = randomBytes(32);
  const codeHash = value => createHmac('sha256', key).update(value).digest();
  const knownActor = actorId => { if (!validId(actorId)) fail('AUTH_REQUIRED'); };
  const checkDevice = (deviceId, credential) => {
    const saved = devices.get(deviceId);
    if (!saved || typeof credential !== 'string' || !equal(saved, digest(credential))) fail('DEVICE_AUTH_REQUIRED');
  };
  function current(session) {
    if (session.state === 'pending' || session.state === 'claimed') {
      if (now() >= session.expiresAt) session.state = 'expired';
    }
    return session.state;
  }
  function getDeviceSession(deviceId, credential, sessionId) {
    checkDevice(deviceId, credential);
    const s = sessions.get(sessionId);
    if (!s || s.deviceId !== deviceId) fail('SESSION_NOT_FOUND');
    current(s);
    return s;
  }
  function rateCheck(actorId) {
    const t = now();
    const recent = (attempts.get(actorId) ?? []).filter(at => t - at < attemptWindowMs);
    if (recent.length >= maxAttempts) fail('RATE_LIMITED');
    recent.push(t);
    attempts.set(actorId, recent);
  }
  function view(s) {
    return { sessionId: s.id, state: current(s), expiresAt: s.expiresAt };
  }
  function invalidateDeviceSessions(deviceId) {
    for (const s of sessions.values()) {
      if (s.deviceId === deviceId && ['pending', 'claimed'].includes(current(s))) s.state = 'cancelled';
    }
  }

  return Object.freeze({
    // Test-harness provisioning only, intentionally not an HTTP endpoint.
    provisionTestDevice(deviceId = randomUUID()) {
      if (!validId(deviceId) || devices.has(deviceId)) fail('DEVICE_EXISTS');
      const credential = randomBytes(32).toString('base64url');
      devices.set(deviceId, digest(credential));
      return { deviceId, credential };
    },
    start({ deviceId, credential }) {
      checkDevice(deviceId, credential);
      if (assignments.has(deviceId)) fail('ALREADY_REGISTERED');
      // A new code invalidates all earlier open codes for this device.
      invalidateDeviceSessions(deviceId);
      let pin;
      let pinHash;
      for (let i = 0; i < 100; i++) {
        pin = String(randomInt(0, 1_000_000)).padStart(6, '0');
        pinHash = codeHash('pin:' + pin);
        if (![...sessions.values()].some(s => ['pending', 'claimed'].includes(current(s)) && equal(s.pinHash, pinHash))) break;
        pin = undefined;
      }
      if (pin === undefined) fail('CODE_UNAVAILABLE');
      const token = randomBytes(32).toString('base64url');
      const s = { id: randomUUID(), deviceId, state: 'pending', expiresAt: now() + ttlMs, pinHash, tokenHash: codeHash('token:' + token), actorId: null, profileId: null };
      sessions.set(s.id, s);
      return { ...view(s), pin, token };
    },
    status({ deviceId, credential, sessionId }) {
      return view(getDeviceSession(deviceId, credential, sessionId));
    },
    // Actor ID must come from a verified, server-side auth session in the real
    // integration. The harness supplies synthetic trusted actor IDs.
    claim({ actorId, profileId, pin, token }) {
      knownActor(actorId);
      rateCheck(actorId);
      if (!validId(profileId)) fail('CLAIM_REJECTED');
      const byPin = typeof pin === 'string' && /^\d{6}$/.test(pin) && token === undefined;
      const byToken = typeof token === 'string' && /^[A-Za-z0-9_-]{43}$/.test(token) && pin === undefined;
      if (!byPin && !byToken) fail('CLAIM_REJECTED');
      const hash = codeHash(byPin ? 'pin:' + pin : 'token:' + token);
      const s = [...sessions.values()].find(row => current(row) === 'pending' && equal(byPin ? row.pinHash : row.tokenHash, hash));
      // Do not reveal whether a code exists to an unauthorized account.
      if (!s || mayAssign({ actorId, profileId, deviceId: s.deviceId }) !== true) fail('CLAIM_REJECTED');
      s.state = 'claimed';
      s.actorId = actorId;
      s.profileId = profileId;
      // No device credential or private profile record is returned to claimant.
      return { state: 'claimed', expiresAt: s.expiresAt };
    },
    // Confirmation is deliberately separate from web claim. Require proof from
    // the original device and fresh authorization at commit time.
    confirm({ deviceId, credential, sessionId }) {
      const s = getDeviceSession(deviceId, credential, sessionId);
      if (assignments.has(deviceId)) fail('ALREADY_REGISTERED');
      if (s.state !== 'claimed') fail('NOT_CONFIRMABLE');
      if (mayAssign({ actorId: s.actorId, profileId: s.profileId, deviceId }) !== true) {
        s.state = 'cancelled';
        fail('CLAIM_REJECTED');
      }
      const record = Object.freeze({ deviceId, profileId: s.profileId, registeredAt: now() });
      assignments.set(deviceId, record);
      s.state = 'confirmed';
      return { ...record };
    },
    cancel({ deviceId, credential, sessionId }) {
      const s = getDeviceSession(deviceId, credential, sessionId);
      if (!['pending', 'claimed'].includes(s.state)) fail('NOT_CANCELLABLE');
      s.state = 'cancelled';
      return view(s);
    },
    registration({ deviceId, credential }) {
      checkDevice(deviceId, credential);
      const record = assignments.get(deviceId);
      return record ? { ...record } : null;
    },
    revoke({ actorId, deviceId }) {
      knownActor(actorId);
      const record = assignments.get(deviceId);
      if (!record || mayRevoke({ actorId, ...record }) !== true) fail('REVOKE_REJECTED');
      assignments.delete(deviceId);
      invalidateDeviceSessions(deviceId);
      return { state: 'unregistered' };
    },
  });
}
