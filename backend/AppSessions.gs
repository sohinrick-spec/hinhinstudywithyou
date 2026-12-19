const APP_SESSION_PREFIX_ = 'app-session:';
const APP_SESSION_TTL_MS_ = 30 * 24 * 60 * 60 * 1000;

function appSessionKey_(token) {
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) return null;
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, token);
  return APP_SESSION_PREFIX_ + Utilities.base64EncodeWebSafe(digest);
}

// Every deletion goes through here so a revoked session leaves the cache too.
function dropAppSession_(properties, key) {
  if (!key) return;
  properties.deleteProperty(key);
  try { CacheService.getScriptCache().remove(key); } catch (_) { /* optional cache */ }
}

function verifyAppSession_(token) {
  const key = appSessionKey_(token);
  if (!key) return null;
  const cache = CacheService.getScriptCache();
  let saved = null;
  try { saved = cache.get(key); } catch (_) { /* optional cache */ }
  if (!saved) {
    saved = PropertiesService.getScriptProperties().getProperty(key);
    try { if (saved) cache.put(key, saved, 300); } catch (_) { /* optional cache */ }
  }
  const identity = saved ? JSON.parse(saved) : null;
  if (!identity || identity.expiresAt <= Date.now() ||
      !identity.email.endsWith('@' + SCHOOL_EMAIL_DOMAIN_.toLowerCase())) return null;
  return { ...identity, isTeacher: TEACHER_EMAILS_.includes(identity.email) };
}

// Called inside the same script lock as protected writes.
function createAppSession_(user, token, previousToken) {
  const key = appSessionKey_(token);
  const properties = PropertiesService.getScriptProperties();
  if (!key || properties.getProperty(key)) {
    return jsonOut({ result: 'error', message: '無法建立登入工作階段。' });
  }

  const now = Date.now();
  const previousKey = appSessionKey_(previousToken);
  const active = Object.entries(properties.getProperties()).filter(([name, value]) => {
    if (!name.startsWith(APP_SESSION_PREFIX_)) return false;
    const session = JSON.parse(value);
    if (session.expiresAt <= now || (name === previousKey && session.sub === user.sub)) {
      dropAppSession_(properties, name);
      return false;
    }
    return true;
  });
  const accountSessions = active.filter(([, value]) => JSON.parse(value).sub === user.sub);
  if (active.length >= 1000 && accountSessions.length < 4) {
    return jsonOut({ result: 'error', message: '暫時無法保存登入狀態。' });
  }
  accountSessions.sort((a, b) => JSON.parse(a[1]).expiresAt - JSON.parse(b[1]).expiresAt);
  accountSessions.slice(0, Math.max(0, accountSessions.length - 3))
    .forEach(([name]) => dropAppSession_(properties, name));

  const expiresAt = now + APP_SESSION_TTL_MS_;
  properties.setProperty(key, JSON.stringify({ sub: user.sub, name: user.name, email: user.email, expiresAt }));
  return jsonOut({ result: 'success', name: user.name, expiresAt });
}
