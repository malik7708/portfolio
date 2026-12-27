import { config } from '../src/config.js';
import { pool } from '../src/db.js';
import { syncGithub } from '../src/github.js';
import { install } from '../src/install.js';

try {
  await install();
  const { found, saved } = await syncGithub(process.argv[2] || config.github.username);
  console.log(`GitHub: ${found} public repositories with a description, ${saved} added as drafts.`);
} catch (err) {
  console.error(err.message || err.code);
  process.exitCode = 1;
} finally {
  await pool.end();
}
