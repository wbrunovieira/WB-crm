-- Why an in-person visit happened: door_to_door | scheduled_by_me | scheduled_by_client | return_visit
ALTER TABLE "activities" ADD COLUMN "visitOrigin" TEXT;

-- The mobile app has always written this subject for spot visits, so those are safely
-- door-to-door. Other past visits stay NULL ("not classified") for the owner to decide.
UPDATE "activities" SET "visitOrigin" = 'door_to_door'
WHERE "type" = 'physical_visit' AND "subject" LIKE 'Visita porta a porta%';
