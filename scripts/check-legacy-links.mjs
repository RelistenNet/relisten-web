// Run against a running Timber server or a rollout with node scripts/check-legacy-links.mjs <origin>.
import assert from 'node:assert/strict';

const origin = new URL(process.argv[2]);
const request = (path, method = 'GET') =>
  fetch(new URL(path, origin), { method, redirect: 'manual', signal: AbortSignal.timeout(15_000) });

for (const [path, destination, heading] of [
  ['/phish/top?page=2&sort=date', '/artists/phish?sort=-rating&page=2', 'Shows'],
  ['/phish/songs?source=1&q=Free', '/artists/phish/songs?q=Free', 'Songs'],
  ['/phish/recently-added', '/artists/phish/recently-added', 'Recently Added'],
  ['/phish/venues', '/artists/phish/venues', 'Venues'],
  [
    '/phish/today-in-history?month=5&day=8',
    '/artists/phish/today-in-history?month=5&day=8',
    'Today in History',
  ],
  ['/phish/tours', '/artists/phish', 'Shows'],
]) {
  for (const method of ['GET', 'HEAD']) {
    const response = await request(path, method);
    assert.equal(response.status, 308, path);
    assert.equal(response.headers.get('location'), destination, path);
  }
  const page = await request(destination);
  assert.equal(page.status, 200, destination);
  const html = await page.text();
  assert.match(html, /<title>[^<]*Phish/);
  assert.ok(html.includes('>' + heading + '</h1>'), destination);
  if (path.startsWith('/phish/top')) {
    assert.ok(html.includes('26–50 of'));
    assert.match(html, /<th[^>]*aria-sort="descending"[^>]*>(?:<[^>]+>)*Rating/);
  }
  process.stdout.write(`${path} → ${destination}\n`);
}

for (const path of [
  '/no-such-artist-xyz/songs',
  '/aadam-jacobs/songs',
  '/phish/foobar',
  '/phish/top/more',
]) {
  assert.equal((await request(path)).status, 404, path);
}
