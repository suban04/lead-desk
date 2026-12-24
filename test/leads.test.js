import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, addUser } from './helpers.js';

test('health check responds', async () => {
  const t = await startTestServer();
  const res = await t.request('/api/health');

  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { ok: true });

  await t.close();
});

test('enquiry form creates a lead and sends a thank-you email', async () => {
  const t = await startTestServer();

  const res = await t.request('/api/leads', {
    method: 'POST',
    body: {
      name: 'Test Person',
      email: 'test@mail.example',
      message: 'Hello',
    },
  });

  assert.equal(res.status, 201);
  assert.equal(t.db.prepare('SELECT COUNT(*) AS n FROM leads').get().n, 1);
  assert.equal(t.db.prepare('SELECT COUNT(*) AS n FROM outbox').get().n, 1);

  await t.close();
});

// Bug 6: Duplicate submission protection.
test('duplicate submission creates only one lead and one thank-you email', async () => {
  const t = await startTestServer();

  try {
    const body = {
      name: 'Test Person',
      email: 'test@mail.example',
      message: 'Hello',
      submission_id: 'submission-001',
    };

    const first = await t.request('/api/leads', {
      method: 'POST',
      body,
    });

    const second = await t.request('/api/leads', {
      method: 'POST',
      body,
    });

    assert.equal(first.status, 201);
    assert.equal(second.status, 200);
    assert.equal(first.body.id, second.body.id);
    assert.equal(second.body.duplicate, true);

    assert.equal(t.db.prepare('SELECT COUNT(*) AS n FROM leads').get().n, 1);
    assert.equal(t.db.prepare('SELECT COUNT(*) AS n FROM outbox').get().n, 1);
  } finally {
    await t.close();
  }
});

// Bug 6: Simultaneous duplicate requests.
test('simultaneous duplicate submissions create only one lead and email', async () => {
  const t = await startTestServer();

  try {
    const body = {
      name: 'Concurrent Person',
      email: 'concurrent@mail.example',
      message: 'Hello',
      submission_id: 'submission-002',
    };

    const results = await Promise.all([
      t.request('/api/leads', { method: 'POST', body }),
      t.request('/api/leads', { method: 'POST', body }),
    ]);

    assert.equal(results.filter((r) => r.status === 201).length, 1);
    assert.equal(results.filter((r) => r.status === 200).length, 1);

    assert.equal(t.db.prepare('SELECT COUNT(*) AS n FROM leads').get().n, 1);
    assert.equal(t.db.prepare('SELECT COUNT(*) AS n FROM outbox').get().n, 1);
  } finally {
    await t.close();
  }
});

test('enquiry form rejects a missing email', async () => {
  const t = await startTestServer();

  const res = await t.request('/api/leads', {
    method: 'POST',
    body: { name: 'A', message: 'Hi' },
  });

  assert.equal(res.status, 400);
  await t.close();
});

test('admin can list leads', async () => {
  const t = await startTestServer();
  addUser(t.db, { id: 1, role: 'admin', team: 'sales' });

  await t.request('/api/leads', {
    method: 'POST',
    body: { name: 'A', email: 'a@mail.example', message: 'Hi' },
  });

  const res = await t.request('/api/leads', { userId: 1 });

  assert.equal(res.status, 200);
  assert.equal(res.body.length, 1);

  await t.close();
});

test('manager sees only their own team', async () => {
  const t = await startTestServer();
  addUser(t.db, { id: 2, role: 'manager', team: 'sales' });

  await t.request('/api/leads', {
    method: 'POST',
    body: {
      name: 'A',
      email: 'a@mail.example',
      message: 'Hi',
      team: 'accounts',
    },
  });

  const res = await t.request('/api/leads', { userId: 2 });

  assert.equal(res.body.length, 0);
  await t.close();
});

test('manager cannot open or add notes to another team lead', async () => {
  const t = await startTestServer();
  addUser(t.db, { id: 2, role: 'manager', team: 'sales' });

  const created = await t.request('/api/leads', {
    method: 'POST',
    body: {
      name: 'A',
      email: 'a@mail.example',
      message: 'Hi',
      team: 'accounts',
    },
  });

  const path = `/api/leads/${created.body.id}`;

  const view = await t.request(path, { userId: 2 });
  assert.equal(view.status, 404);

  const note = await t.request(`${path}/notes`, {
    method: 'POST',
    userId: 2,
    body: { text: 'x' },
  });

  assert.equal(note.status, 404);
  await t.close();
});

test('lead list uses the same number of queries for any number of leads', async () => {
  const t = await startTestServer();
  addUser(t.db, { id: 1, role: 'admin', team: 'sales' });

  for (let i = 0; i < 5; i++) {
    await t.request('/api/leads', {
      method: 'POST',
      body: { name: 'A', email: 'a@mail.example', message: 'Hi' },
    });
  }

  t.db.exec('UPDATE leads SET owner_id = 1');
  t.db.exec("INSERT INTO notes (lead_id, author_id, body, content) VALUES (1, 1, 'n', 'n')");

  let queries = 0;
  const prepare = t.db.prepare.bind(t.db);

  t.db.prepare = (sql) => {
    queries += 1;
    return prepare(sql);
  };

  const res = await t.request('/api/leads', { userId: 1 });
  const first = res.body.find((lead) => lead.id === 1);

  assert.equal(first.owner_name, 'User 1');
  assert.equal(first.notes_count, 1);
  assert.equal(queries, 2);

  await t.close();
});

test('leads today is counted from the database using the IST day', async () => {
  const t = await startTestServer({
    clock: () => new Date('2026-12-24T04:00:00Z'),
  });

  t.db.exec(`
    INSERT INTO leads (name, email, message, created_at) VALUES
    ('A', 'a@mail.example', 'Hi', '2026-12-23T19:00:00.000Z'),
    ('B', 'b@mail.example', 'Hi', '2026-12-23T18:00:00.000Z')
  `);

  const res = await t.request('/api/stats');

  assert.equal(res.body.leadsToday, 1);
  await t.close();
});