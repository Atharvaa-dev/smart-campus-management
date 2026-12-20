const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('node:crypto');
const cookie = require('cookie');
const { z } = require('zod');
const pool = require('./db');
const config = require('./config');
const { HttpError, validate } = require('./errors');

const { newPassword, passwordHelp } = require('./password-policy');
const router = express.Router();
// Keep existing credentials usable until their owner changes the password.
const loginSchema = z.object({
  identity: z.string().trim().min(1).max(254),
  password: z.string().min(1).max(200),
});
let dummyPasswordHash;

function getDummyPasswordHash() {
  // Avoid blocking every cold start with a synchronous bcrypt hash.
  return dummyPasswordHash ||= bcrypt.hash('smart-campus-invalid-user', config.BCRYPT_ROUNDS);
}

function clearSessionCookie(res, secure = false) {
  res.clearCookie('smart-campus.sid', {
    httpOnly: true,
    sameSite: 'Lax',
    secure,
    path: '/',
  });
}

async function createSession(userId, res, secure, verifiedHash) {
  const token = crypto.randomBytes(32).toString('base64url');
  const tokenHash = crypto.createHmac('sha256', config.SESSION_SECRET).update(token).digest('hex');
  // A password reset may have finished while bcrypt was verifying the login.
  const [result] = await pool.execute(
    `INSERT INTO user_sessions (user_id, token_hash, expires_at)
     SELECT ?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL 7 DAY) FROM users
     WHERE id = ? AND is_active = TRUE AND BINARY password_hash = ?`,
    [userId, tokenHash, userId, verifiedHash],
  );
  if (result.affectedRows !== 1) throw new HttpError(401, 'Account changed. Sign in again.');
  res.cookie('smart-campus.sid', token, {
    httpOnly: true,
    sameSite: 'Lax',
    secure,
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
  return token;
}

async function requireAuth(req, res, next) {
  const token = cookie.parse(req.headers.cookie || '')['smart-campus.sid'];
  if (!token) {
    clearSessionCookie(res, config.NODE_ENV === 'production');
    return next(new HttpError(401, 'Authentication required.'));
  }

  const tokenHash = crypto.createHmac('sha256', config.SESSION_SECRET).update(token).digest('hex');
  const [rows] = await pool.execute(
    `SELECT u.id, u.email, u.role, u.is_active, s.id AS student_id, s.student_number, s.full_name, s.course, s.semester, s.phone
     FROM user_sessions us
     JOIN users u ON u.id = us.user_id
     LEFT JOIN students s ON s.user_id = u.id
     WHERE us.token_hash = ? AND us.expires_at > UTC_TIMESTAMP() AND u.is_active = TRUE
     LIMIT 1`,
    [tokenHash],
  );

  if (!rows.length) {
    await pool.execute('DELETE FROM user_sessions WHERE token_hash = ?', [tokenHash]);
    clearSessionCookie(res, config.NODE_ENV === 'production');
    return next(new HttpError(401, 'Authentication required.'));
  }

  req.user = rows[0];
  next();
}

function requireRole(role) {
  return (req, res, next) => {
    if (!req.user) {
      return next(new HttpError(401, 'Authentication required.'));
    }
    if (req.user.role !== role) {
      return next(new HttpError(403, 'You do not have permission to access this resource.'));
    }
    next();
  };
}

function requireStudent(req, res, next) {
  if (!req.user || req.user.role !== 'student' || !req.user.student_id) {
    return next(new HttpError(403, 'This account has no student profile.'));
  }
  next();
}

router.post('/login', async (req, res) => {
  const started = performance.now();
  const { identity, password } = validate(loginSchema, req.body);
  const [users] = await pool.execute(
    `SELECT u.id, u.email, u.password_hash, u.role, u.is_active,
            s.id AS student_id, s.student_number, s.full_name, s.course, s.semester, s.phone
     FROM users u
     LEFT JOIN students s ON s.user_id = u.id
     WHERE u.email = ? OR s.student_number = ?
     LIMIT 1`,
    [identity.toLowerCase(), identity],
  );
  const lookupFinished = performance.now();
  const user = users[0];

  const passwordMatches = await bcrypt.compare(password, user?.password_hash || await getDummyPasswordHash());
  const verificationFinished = performance.now();
  if (!user || !passwordMatches) {
    throw new HttpError(401, 'The student ID/email or password is incorrect.');
  }

  if (!user.is_active) {
    throw new HttpError(403, 'This account has been disabled. Contact a campus administrator.');
  }

  await createSession(user.id, res, config.NODE_ENV === 'production', user.password_hash);
  const finished = performance.now();
  const timings = {
    lookupMs: Math.round(lookupFinished - started),
    passwordMs: Math.round(verificationFinished - lookupFinished),
    sessionMs: Math.round(finished - verificationFinished),
    totalMs: Math.round(finished - started),
  };
  // Timing contains no identity, password, session token or database URL.
  res.set('Server-Timing', `lookup;dur=${timings.lookupMs}, password;dur=${timings.passwordMs}, session;dur=${timings.sessionMs}, total;dur=${timings.totalMs}`);
  console.info('login_timing', timings);
  res.json({ data: publicUser(user) });
});

router.post('/password', requireAuth, async (req, res) => {
  const parsed = z.object({ currentPassword: z.string().min(1).max(200), newPassword }).safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, passwordHelp);
  const { currentPassword, newPassword: replacement } = parsed.data;
  const [[user]] = await pool.execute('SELECT password_hash FROM users WHERE id = ? AND is_active = TRUE', [req.user.id]);
  if (!user || !(await bcrypt.compare(currentPassword, user.password_hash))) {
    throw new HttpError(403, 'The current password is incorrect.');
  }
  if (currentPassword === replacement) throw new HttpError(400, 'Choose a different password.');
  const hash = await bcrypt.hash(replacement, config.BCRYPT_ROUNDS);
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [result] = await connection.execute(
      'UPDATE users SET password_hash = ? WHERE id = ? AND BINARY password_hash = ? AND is_active = TRUE',
      [hash, req.user.id, user.password_hash],
    );
    if (result.affectedRows !== 1) throw new HttpError(409, 'Account changed. Sign in again.');
    await connection.execute('DELETE FROM user_sessions WHERE user_id = ?', [req.user.id]);
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  clearSessionCookie(res, config.NODE_ENV === 'production');
  res.json({ data: { success: true } });
});

router.post('/logout', async (req, res) => {
  const token = cookie.parse(req.headers.cookie || '')['smart-campus.sid'];

  if (token) {
    await pool.execute(
      'DELETE FROM user_sessions WHERE token_hash = ? OR expires_at <= UTC_TIMESTAMP()',
      [crypto.createHmac('sha256', config.SESSION_SECRET).update(token).digest('hex')],
    );
  }

  clearSessionCookie(res, config.NODE_ENV === 'production');
  res.json({ data: { success: true } });
});

function publicUser(user) {
  const { id, email, role, student_id: studentId, student_number: studentNumber, full_name: name, course, semester, phone } = user;
  return { id, email, role, student: studentId ? { id: studentId, studentNumber, name, course, semester, phone } : null };
}

router.get('/me', requireAuth, (req, res) => {
  res.json({ data: publicUser(req.user) });
});

module.exports = router;
module.exports.router = router;
module.exports.clearSessionCookie = clearSessionCookie;
module.exports.createSession = createSession;
module.exports.requireAuth = requireAuth;
module.exports.requireRole = requireRole;
module.exports.requireStudent = requireStudent;

module.exports.publicUser = publicUser;
