
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb, migrate } from '../server/db.js';
import { digestWindow, runDigest } from '../server/lib/digest.js';

process.env.TZ = 'UTC';

test('digest covers the whole IST day on a UTC server', () => {
  const { ymd, start, end } = digestWindow(
    new Date('2026-12-24T03:30:00Z')
  );

  assert.equal(ymd, '2026-12-23');
  assert.equal(start.toISOString(), '2026-12-22T18:30:00.000Z');
  assert.equal(end.toISOString(), '2026-12-23T18:30:00.000Z');
});

test('digest includes late-night leads from yesterday in IST', async () => {
  const db = openDb(':memory:');
  migrate(db);

  db.prepare(
    `INSERT INTO leads (name, email, message, team, created_at)
     VALUES (?, ?, ?, ?, ?)`
  ).run(
    'Late Lead',
    'late@example.com',
    'Need information',
    'sales',
    '2026-12-23T17:00:00.000Z'
  );

  let sentEmail;

  const mailer = {
    async send(email) {
      sentEmail = email;
    },
  };

  const result = await runDigest(
    db,
    mailer,
    new Date('2026-12-24T03:30:00.000Z')
  );

  assert.equal(result.date, '2026-12-23');
  assert.equal(result.count, 1);
  assert.equal(result.leads[0].name, 'Late Lead');
  assert.match(sentEmail.body, /Late Lead/);

  db.close();
});
