import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDb, migrate } from '../server/db.js';

test('notes written before the content column keep their text', () => {
  // Old database: only migrations 001 and 002
  const oldDir = mkdtempSync(join(tmpdir(), 'mig-'));
  for (const file of ['001_init.sql', '002_notes.sql']) {
    copyFileSync(join('server/migrations', file), join(oldDir, file));
  }
  const db = openDb(':memory:');
  migrate(db, oldDir);

  db.exec(`
    INSERT INTO users (id, name, email, role, team) VALUES (1, 'U', 'u@test.example', 'admin', 'sales');
    INSERT INTO leads (id, name, email, message) VALUES (1, 'L', 'l@test.example', 'Hi');
    INSERT INTO notes (lead_id, author_id, body) VALUES (1, 1, 'Old note');
  `);

  migrate(db); // apply the remaining migrations

  assert.equal(db.prepare('SELECT content FROM notes').get().content, 'Old note');
});