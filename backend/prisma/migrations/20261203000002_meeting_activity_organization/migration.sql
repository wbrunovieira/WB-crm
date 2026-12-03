-- Activities created for meetings did not copy the meeting's organization, so they were
-- missing from the organization timeline and had no record in the productivity report.
UPDATE "activities" a SET "organizationId" = m."organizationId"
FROM "meetings" m
WHERE m."activityId" = a."id" AND a."organizationId" IS NULL AND m."organizationId" IS NOT NULL;
