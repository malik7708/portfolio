// Forgot your password? Run: npm run admin:password -- you@example.com
import { createInterface } from 'node:readline/promises';
import { pool } from '../src/db.js';
import { install, rescue } from '../src/install.js';

const ask = createInterface({ input: process.stdin, output: process.stdout });
try {
  await install();
  const email = (process.argv[2] || await ask.question('Email: ')).trim().toLowerCase();
  const password = await ask.question('New password (at least 10 characters): ');
  if (password.length < 10) throw new Error('The password needs at least 10 characters.');
  const result = await rescue(email, password);
  if (result === 'unknown') throw new Error(`Nobody uses ${email}.`);
  console.log(result === 'created' ? `Administrator ${email} created.` : `Password changed for ${email}.`);
} catch (err) {
  console.error(err.message || err.code);
  process.exitCode = 1;
} finally {
  ask.close();
  await pool.end();
}
