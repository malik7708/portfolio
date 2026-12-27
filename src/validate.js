import { plain } from './clean.js';

export function validateMessage(body, { least = 10 } = {}) {
  const value = { name: plain(body?.name, 200), email: plain(body?.email, 300), phone: plain(body?.phone, 60), message: plain(body?.message, 6000) };
  const errors = {};
  if (!value.name || value.name.length > 120) errors.name = 'Enter your name (up to 120 characters).';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.email) || value.email.length > 200) errors.email = 'Enter an email address like name@example.com.';
  if (value.message.length < least || value.message.length > 5000) errors.message = `Write between ${least} and 5,000 characters.`;
  return Object.keys(errors).length ? { errors } : { value };
}
