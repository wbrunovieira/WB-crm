-- Data-only migration: one code per activity concept.
-- The web forms saved in-person visits as "visit" and Instagram DMs as "instagram", while the
-- mobile app, timeline, facade photo and last-contact only recognize "physical_visit" and
-- "instagram_dm" — so those records vanished from the app's "Visitas do dia" and did not count
-- as last contact. The API now normalizes these aliases on write; this fixes existing rows.
UPDATE "activities" SET "type" = 'physical_visit' WHERE "type" = 'visit';
UPDATE "activities" SET "type" = 'instagram_dm'   WHERE "type" = 'instagram';
