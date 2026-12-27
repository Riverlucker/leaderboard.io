ALTER TABLE "Participant" ADD COLUMN "availabilitySubmittedAt" TIMESTAMP(3);
CREATE TABLE "CompetitionAdmission" (
  "tokenHash" TEXT NOT NULL PRIMARY KEY,
  "competitionId" TEXT NOT NULL REFERENCES "Competition"("id") ON DELETE CASCADE,
  "participantId" TEXT NOT NULL UNIQUE REFERENCES "Participant"("id") ON DELETE CASCADE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "usedAt" TIMESTAMP(3)
);
CREATE INDEX "CompetitionAdmission_competitionId_idx" ON "CompetitionAdmission"("competitionId");
CREATE TABLE "Availability" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "participantId" TEXT NOT NULL REFERENCES "Participant"("id") ON DELETE CASCADE,
  "startsAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Availability_participantId_startsAt_key" UNIQUE ("participantId", "startsAt")
);
