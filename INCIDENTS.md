# Incidents

## Setup: `npm test` failed on Node 24
**How I found it:** `npm test` failed with "Cannot find module ...\test".
**Cause:** The test script passed the `test/` folder, and Node 24 tried to load it as a file.
**Fix:** Changed the script to `node --test test/*.test.js`.

## 1. Late-night leads were missing from the summary
**How I found it:** I checked `digestWindow` and ran a test with the timezone set to UTC.
**Cause:** The start time had no timezone offset. Lambda uses UTC, so leads from 00:00 to 05:30 IST were skipped. The README wrongly says the server clock is IST.
**Fix:** Added `+05:30` to the start time.
**Test:** `test/digest.test.js` runs with `TZ=UTC` and checks that late-night leads are included.

## 2. Leads today counter dropped to zero
**How I found it:** I checked `/api/stats` and saw the count was kept in memory.
**Cause:** Lambda runs several copies and shuts idle ones down, so each copy had its own count starting at zero.
**Fix:** Count today's leads (IST day) from the database.
**Test:** Inserts leads directly into the database, as another copy would, and checks `/api/stats`.

## 3. Lead list was slow
**How I found it:** I checked `GET /api/leads` and saw queries running inside a loop.
**Cause:** Extra queries ran for every lead (owner name and note count). With about 10 ms per query and 400 leads, this takes several seconds.
**Fix:** One query with a `LEFT JOIN` for the owner and a subquery for the note count. Added an index on `notes(lead_id)`.
**Test:** Counts database queries: one for the user and one for the list.

## 4. Manager could see the Accounts team's leads
**How I found it:** I checked `leadScope` against the rules in its comment and confirmed it with a failing test.
**Cause:** Managers got the same filter as admins (`1 = 1`). The lead detail and add note routes did not check access.
**Fix:** Managers are filtered by team, and both routes use `leadScope`. They return 404 for leads the user cannot see.
**Test:** Two tests in `test/leads.test.js`: the list, and opening a lead or adding a note.

## 5. Notes empty after migration
**How I found it:** I checked migration 003 and reproduced the problem with a test on an old database.
**Cause:** It used `WHERE content IS NOT NULL`. The new column was empty, so no rows were copied.
**Fix:** Added migration 004 to copy `body` into empty `content`. I did not edit 003 because it already ran in production. 004 is in commit `16a8fdc`. The seed script now fills `content` too.
**Test:** `test/migrations.test.js` creates an old database, adds a note, migrates and checks the text.

## 6. Duplicate leads and thank-you emails
**How I found it:** I checked `POST /api/leads` and saw that `submission_id` was saved but never checked.
**Cause:** Repeated taps on Send created a new lead and email each time.
**Fix:** Migration 006 clears old duplicate IDs (rows are kept) and adds a unique index on `submission_id`. The email is sent only for a new lead.
**Test:** Two tests in `test/leads.test.js`: repeated and simultaneous submissions.