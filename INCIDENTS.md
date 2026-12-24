# Incidents

## Setup: npm test failed on Node 24
**How I found it:** `npm test` failed with "Cannot find module ...\test".
**Cause:** The test script passed a folder (`test/`), and Node 24 tried to load it as a file.
**Fix:** Changed the script to `node --test test/*.test.js`.

## 4. Manager could see the Accounts team's leads
**How I found it:** With AI help, I read `leadScope` in `server/lib/access.js` and compared it with the rules in its comment.
**Cause:** Managers got the same filter as admins (`1 = 1`). The lead detail and add note routes did not check access at all.
**Fix:** Managers are now filtered by team, and both routes use `leadScope`. They return 404 for leads the user cannot see.
**Test:** Two tests in `test/leads.test.js`: one for the list, one for opening a lead and adding a note.

## 5. Notes empty after migration
**How I found it:** With AI help, I read migration `003_notes_content.sql`.
**Cause:** The update used `WHERE content IS NOT NULL`. The new column was empty, so no rows were copied.
**Fix:** Added migration 004 to copy `body` into empty `content`. I did not edit 003 because it already ran in production and would not run again. The 004 file is in commit `16a8fdc`. The seed script now fills `content` too.
**Test:** `test/migrations.test.js` creates an old database, adds a note, runs the remaining migrations and checks the text.

## 3. Lead list was slow
**How I found it:** With AI help, I read the `GET /api/leads` route and saw queries inside a loop.
**Cause:** Extra queries ran for every lead (owner name and note count). With about 10 ms per query and 400 leads, this takes several seconds.
**Fix:** The list now uses one query with a `LEFT JOIN` for the owner and a subquery for the note count. Added an index on `notes(lead_id)`.
**Test:** It counts database queries: one for the user and one for the list.