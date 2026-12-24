# Incidents

## Setup: npm test failed on Node 24
**How I found it:** `npm test` failed with "Cannot find module ...\test".
**Cause:** The test script passed a folder (`test/`), and Node 24 tried to load it as a file.
**Fix:** Changed the script to `node --test test/*.test.js`.

## 4. Manager could see the Accounts team's leads
**How I found it:** I checked `leadScope` in `server/lib/access.js` against the rules in its comment, and confirmed the problem with a failing test.
**Cause:** Managers got the same filter as admins (`1 = 1`). The lead detail and add note routes did not check access at all.
**Fix:** Managers are now filtered by team, and both routes use `leadScope`. They return 404 for leads the user cannot see.
**Test:** Two tests in `test/leads.test.js`: one for the list, one for opening a lead and adding a note.

## 5. Notes empty after migration
**How I found it:** I checked migration `003_notes_content.sql` and reproduced the problem with a test on an old database.
**Cause:** The update used `WHERE content IS NOT NULL`. The new column was empty, so no rows were copied.
**Fix:** Added migration 004 to copy `body` into empty `content`. I did not edit 003 because it already ran in production and would not run again. The 004 file is in commit `16a8fdc`. The seed script now fills `content` too.
**Test:** `test/migrations.test.js` creates an old database, adds a note, runs the remaining migrations and checks the text.

## 3. Lead list was slow
**How I found it:** I checked the `GET /api/leads` route and saw queries running inside a loop.
**Cause:** Extra queries ran for every lead (owner name and note count). With about 10 ms per query and 400 leads, this takes several seconds.
**Fix:** The list now uses one query with a `LEFT JOIN` for the owner and a subquery for the note count. Added an index on `notes(lead_id)`.
**Test:** It counts database queries: one for the user and one for the list.

## 2. Leads today counter dropped to zero
**How I found it:** I checked `/api/stats` and saw the count was kept in a variable in memory.
**Cause:** Lambda runs several copies and shuts idle ones down, so each copy had its own count starting at zero.
**Fix:** Count today's leads (IST day) from the database.
**Test:** Inserts leads directly into the database, as another copy would, and checks `/api/stats`.


## 1. Late-night leads missing from the summary
**How I found it:** I checked `digestWindow` and ran a test with the server timezone set to UTC.
**Cause:** The start time had no timezone, and Lambda uses UTC, so leads from 00:00 to 05:30 IST were skipped. The README wrongly says the server clock is IST.
**Fix:** Added `+05:30` to the start time.
**Test:** `test/digest.test.js` runs with `TZ=UTC`.