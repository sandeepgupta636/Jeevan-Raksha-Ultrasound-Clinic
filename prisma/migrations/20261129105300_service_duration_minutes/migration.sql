ALTER TABLE "Service"
ADD COLUMN "durationMinutes" INTEGER;

ALTER TABLE "Service"
ADD CONSTRAINT "Service_valid_duration_check"
CHECK ("durationMinutes" IS NULL OR "durationMinutes" > 0);
