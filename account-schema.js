const { z } = require('zod');

function accountSchemaFor(role) {
  const commonFields = {
    email: z.string().trim().email().max(254).toLowerCase(),
    name: z.string().trim().min(2).max(120),
  };

  if (role === 'admin') return z.object(commonFields);

  return z.object({
    ...commonFields,
    studentNumber: z.string().trim().min(1).max(32).regex(/^[^@\s]+$/, 'Use a student ID without spaces or @.'),
    course: z.string().trim().min(2).max(120),
    semester: z.string().trim().min(2).max(40),
    phone: z.string().trim().regex(/^[+0-9() -]{7,32}$/),
  });
}

module.exports = { accountSchemaFor };
