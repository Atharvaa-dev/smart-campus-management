const { z } = require('zod');

const passwordHelp = 'Use 8–12 characters including an uppercase letter, a lowercase letter, a number and a special character.';
const newPassword = z.string().min(8).max(12)
  .regex(/[A-Z]/).regex(/[a-z]/).regex(/[0-9]/).regex(/[\p{P}\p{S}]/u).regex(/^\S+$/);

module.exports = { newPassword, passwordHelp };
