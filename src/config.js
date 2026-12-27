import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const envFile = fileURLToPath(new URL('../.env', import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);

const env = process.env;
export const config = {
  // Some hosts hand over a socket path instead of a number.
  port: /^\d*$/.test(env.PORT || '') ? Number(env.PORT || 3000) : env.PORT,
  // How many proxies stand between visitors and this program. Empty: only one on this same machine.
  proxies: Number(env.PROXIES) || 'loopback',
  setupCode: env.SETUP_CODE || '',
  // A folder outside this one for uploads, for hosts that replace the whole program on every update.
  uploads: env.UPLOADS_DIR ? path.resolve(env.UPLOADS_DIR) : '',
  siteUrl: (env.SITE_URL || '').replace(/\/$/, ''),
  db: {
    host: env.DB_HOST || '127.0.0.1',
    port: Number(env.DB_PORT || 3306),
    user: env.DB_USER || 'root',
    password: env.DB_PASSWORD || '',
    database: env.DB_NAME || 'portfolio',
  },
  smtp: { host: env.SMTP_HOST || '', port: Number(env.SMTP_PORT || 587), user: env.SMTP_USER || '', password: env.SMTP_PASSWORD || '', from: env.SMTP_FROM || '' },
  github: { username: env.GITHUB_USERNAME || '', token: env.GITHUB_TOKEN || '' },
};
if (config.uploads) for (const dir of ['originals', 'img', 'files']) mkdirSync(path.join(config.uploads, dir), { recursive: true });
