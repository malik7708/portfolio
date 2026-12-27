// Optional: `npm run dev` and `npm start` do the same thing by themselves.
import { config } from '../src/config.js';
import { pool } from '../src/db.js';
import { install } from '../src/install.js';

try {
  const fresh = await install();
  console.log(fresh ? `Database "${config.db.database}" is ready with the starting content.` : `Database "${config.db.database}" is up to date. Nothing of yours was changed.`);
} catch (err) {
  console.error(`Database setup failed: ${err.message || err.code}`);
  console.error('Check that MySQL is running and that the DB_ values in .env are correct.');
  process.exitCode = 1;
} finally {
  await pool.end();
}
