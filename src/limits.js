// Slows down anyone who sends a form again and again.
import { isIP } from 'node:net';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';

/** Who is asking. When Vercel passes requests on, they all come from Vercel and it names the visitor in a header. */
function visitor(req) {
  const named = String(req.headers['x-vercel-forwarded-for'] || '').split(',')[0].trim();
  return ipKeyGenerator(isIP(named) ? named : req.ip);
}

/** The second, wider limit goes by connection, because someone who skips Vercel could write any name in that header. */
export const limit = (minutes, count, options) => {
  const common = { windowMs: minutes * 60_000, legacyHeaders: false, ...options };
  return [
    rateLimit({ ...common, limit: count, standardHeaders: true, keyGenerator: visitor }),
    rateLimit({ ...common, limit: count * 5, standardHeaders: false }),
  ];
};
