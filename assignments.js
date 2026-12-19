const express = require('express');
const { z } = require('zod');
const pool = require('./db');
const { requireAuth, requireRole, requireStudent } = require('./auth');
const { HttpError, validate } = require('./errors');

const router = express.Router();
const statusSchema = z.object({
  studentNumber: z.string().trim().min(1).max(32),
  status: z.enum(['pending', 'in_progress', 'submitted']),
});
const studentSubmissionSchema = z.object({
  submissionText: z.string().trim().min(1).max(5000),
});
const createSchema = z.object({
  subjectCode: z.string().trim().min(1).max(24),
  title: z.string().trim().min(3).max(180),
  description: z.string().trim().min(1).max(5000),
  dueAt: z.string().datetime({ local: true }),
});

async function loadAssignments(user) {
  // Students receive assignments for their exact course and semester; admins can inspect all.
  const studentId = user.role === 'student' ? user.student_id : null;
  if (user.role === 'student' && !studentId) {
    throw new HttpError(403, 'This account has no student profile.');
  }

  const [rows] = await pool.execute(
    `SELECT a.id, a.title, a.description, sub.code AS subjectCode, sub.name AS subject,
            submission.submission_text AS submissionText,
            DATE_FORMAT(submission.submitted_at, '%Y-%m-%dT%H:%i:%s') AS submittedAt,
            DATE_FORMAT(a.due_at, '%Y-%m-%dT%H:%i:%s') AS dueAt,
            COALESCE(submission.status, 'pending') AS status
     FROM assignments a
     JOIN subjects sub ON sub.id = a.subject_id
     LEFT JOIN assignment_submissions submission
       ON submission.assignment_id = a.id AND submission.student_id = ?
     WHERE (? IS NULL OR (sub.course = ? AND sub.semester = ?))
     ORDER BY a.due_at ASC`,
    [studentId, studentId, user.course || '', user.semester || ''],
  );

  return rows.map((row) => ({
    ...row,
    status: row.status === 'in_progress' ? 'In progress' : row.status[0].toUpperCase() + row.status.slice(1),
  }));
}

router.get('/', requireAuth, async (req, res) => {
  res.json({ data: await loadAssignments(req.user) });
});

router.post('/:id/submit', requireAuth, requireStudent, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) {
    throw new HttpError(400, 'Assignment ID must be a positive integer.');
  }
  const { submissionText } = validate(studentSubmissionSchema, req.body);
  const studentId = req.user.student_id;
  const [available] = await pool.execute(
    `SELECT a.id, (a.due_at < UTC_TIMESTAMP()) AS expired
     FROM assignments a
     JOIN subjects sub ON sub.id = a.subject_id
     WHERE a.id = ? AND sub.course = ? AND sub.semester = ?
     LIMIT 1`,
    [id, req.user.course, req.user.semester],
  );
  if (!available.length) {
    throw new HttpError(404, 'Assignment not found.');
  }
  if (available[0].expired) {
    throw new HttpError(400, 'The assignment deadline has passed.');
  }

  await pool.execute(
    `INSERT INTO assignment_submissions (assignment_id, student_id, status, submitted_at, submission_text)
     VALUES (?, ?, 'submitted', UTC_TIMESTAMP(), ?)
     ON DUPLICATE KEY UPDATE status = 'submitted', submitted_at = UTC_TIMESTAMP(), submission_text = VALUES(submission_text)`,
    [id, studentId, submissionText],
  );
  res.json({ data: { id, status: 'submitted' } });
});

router.post('/', requireAuth, requireRole('admin'), async (req, res) => {
  const input = validate(createSchema, req.body);
  const [result] = await pool.execute(
    `INSERT INTO assignments (subject_id, title, description, due_at)
     SELECT id, ?, ?, ? FROM subjects WHERE code = ? AND is_active = TRUE`,
    [input.title, input.description, input.dueAt.replace('T', ' '), input.subjectCode],
  );

  if (!result.affectedRows) {
    throw new HttpError(404, 'The subject code was not found.');
  }

  res.status(201).json({ data: { id: result.insertId, ...input } });
});

router.put('/:id/status', requireAuth, requireRole('admin'), async (req, res) => {
  // Only admins may change status directly. Students submit through the separate response route.
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) {
    throw new HttpError(400, 'Assignment ID must be a positive integer.');
  }
  const { studentNumber, status } = validate(statusSchema, req.body);
  const [existing] = await pool.execute(
    `SELECT a.id, student.id AS studentId
     FROM assignments a
     JOIN subjects sub ON sub.id = a.subject_id
     JOIN students student ON student.student_number = ?
       AND student.course = sub.course AND student.semester = sub.semester
     WHERE a.id = ?`,
    [studentNumber, id],
  );
  if (!existing.length) {
    throw new HttpError(404, 'Assignment not found.');
  }

  // Reuse the calculated timestamp on update to avoid a second comparison against the status enum.
  await pool.execute(
    `INSERT INTO assignment_submissions (assignment_id, student_id, status, submitted_at)
     SELECT id, ?, ?, IF(?, UTC_TIMESTAMP(), NULL)
     FROM assignments WHERE id = ?
     ON DUPLICATE KEY UPDATE status = VALUES(status),
       submitted_at = VALUES(submitted_at)`,
    [existing[0].studentId, status, status === 'submitted', id],
  );

  res.json({ data: { id, studentNumber, status } });
});

module.exports = router;

module.exports.loadAssignments = loadAssignments;
