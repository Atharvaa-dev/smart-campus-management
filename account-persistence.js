const { HttpError } = require('./errors');

async function accountTransaction(pool, write) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    try {
      const result = await write(connection);
      await connection.commit();
      return result;
    } catch (error) {
      try { await connection.rollback(); } catch { /* Keep the original failure. */ }
      const code = error.code ?? error.details?.code;
      if (code === 'ER_DUP_ENTRY' || Number(code) === 1062 || error.errno === 1062 || /Error 1062\b/.test(error.message)) {
        throw new HttpError(409, 'That email address or student number is already in use.');
      }
      throw error;
    }
  } finally {
    connection.release();
  }
}

async function persistAccount(pool, role, account, passwordHash) {
  return accountTransaction(pool, async (connection) => {
    const [userResult] = await connection.execute(
      'INSERT INTO users (email, password_hash, role) VALUES (?, ?, ?)',
      [account.email, passwordHash, role],
    );

    if (role === 'student') {
      await connection.execute(
        `INSERT INTO students (user_id, student_number, full_name, course, semester, phone)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [userResult.insertId, account.studentNumber, account.name, account.course, account.semester, account.phone],
      );
    }
    return userResult.insertId;
  });
}

// The public student number can change. Always resolve the immutable profile ID
// to its active student account inside the same transaction as the write.
async function updateStudent(pool, id, write) {
  return accountTransaction(pool, async (connection) => {
    const [[student]] = await connection.execute(
      `SELECT s.user_id FROM students s JOIN users u ON u.id = s.user_id
       WHERE s.id = ? AND u.role = 'student' AND u.is_active = TRUE FOR UPDATE`, [id],
    );
    if (!student) throw new HttpError(404, 'This student account is no longer available.');
    return write(connection, student.user_id);
  });
}

module.exports = { persistAccount, updateStudent };
