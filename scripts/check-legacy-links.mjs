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

async function artwork(path) {
  const response = await request(path);
  assert.equal(response.status, 200, path);
  assert.equal(response.headers.get('content-type'), 'image/png');
  return Buffer.from(await response.arrayBuffer());
}

const current = await artwork('/album-art/show_2k9ekv0xz08ez372yd9qfvrgvz.png');
for (const path of [
  '/album-art/grateful-dead/years/1971/1971-02-18/3876679/1000.png',
  '/album-art/grateful-dead/years/1971/1971-02-18/1000.png',
  '/album-art/grateful-dead/years/latest/1971-02-18/256.png?size=256',
]) {
  assert.ok(current.equals(await artwork(path)), path);
  process.stdout.write(`${path} matches the current artwork\n`);
}
assert.equal(
  (await request('/album-art/grateful-dead/years/1971/1971-02-30/1000.png')).status,
  404
);
