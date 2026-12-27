import { Invalid } from './db.js';
import { config } from './config.js';
import { now, saveEntry } from './store.js';

const titleCase = (name) => name.replace(/[-_]+/g, ' ').trim().replace(/\b\w/g, (c) => c.toUpperCase());
const normalise = (url) => (url || '').toLowerCase().replace(/\.git$/, '').replace(/\/$/, '');

export async function fetchRepos({ username, token } = config.github) {
  const repos = [];
  for (let page = 1; ; page += 1) {
    const res = await fetch(
      `https://api.github.com/users/${encodeURIComponent(username)}/repos?per_page=100&sort=pushed&page=${page}`,
      { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'portfolio-sync', ...(token && { Authorization: `Bearer ${token}` }) } });
    if (!res.ok) throw new Invalid(res.status === 404 ? `GitHub has no user called ${username}.` : `GitHub answered ${res.status}. Try again later.`, 502);
    const batch = await res.json();
    repos.push(...batch);
    if (batch.length < 100) return repos;
  }
}

/** Adds public repositories as draft projects. Ones you already have are skipped. */
export async function syncGithub(username, user) {
  if (!/^[a-z\d-]{1,39}$/i.test(username || '')) throw new Invalid({ username: 'Enter a GitHub username.' });
  const repos = (await fetchRepos({ username, token: config.github.token })).filter((r) => !r.fork && !r.private && (r.description || r.homepage));
  const projects = now().entries.filter((e) => e.type === 'project');
  const known = new Set(projects.flatMap((p) => [normalise(p.meta.repo_url), p.slug]));
  let saved = 0;
  for (const r of repos) {
    if (known.has(normalise(r.html_url)) || known.has(r.name.toLowerCase())) continue;
    await saveEntry(0, {
      type: 'project', title: titleCase(r.name), slug: r.name, excerpt: r.description, status: 'draft', sort_order: 100, published_at: r.pushed_at,
      meta: { category: r.language, tech: [...new Set([r.language, ...(r.topics || [])].filter(Boolean))], live_url: r.homepage, repo_url: r.html_url, source: 'github' },
    }, user);
    saved += 1;
  }
  return { found: repos.length, saved };
}
