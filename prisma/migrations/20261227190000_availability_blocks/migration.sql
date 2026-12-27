ALTER TABLE "Availability" ADD COLUMN "endsAt" TIMESTAMP(3);
UPDATE "Availability" SET "endsAt" = "startsAt" + INTERVAL '3 hours';
ALTER TABLE "Availability" ALTER COLUMN "endsAt" SET NOT NULL;
ALTER TABLE "Availability" ADD CONSTRAINT "Availability_valid_interval" CHECK ("endsAt" >= "startsAt" + INTERVAL '3 hours');
