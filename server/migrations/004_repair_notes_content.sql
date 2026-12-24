-- Restore existing notes after the content column was introduced.
UPDATE notes
SET content = body
WHERE content IS NULL;
