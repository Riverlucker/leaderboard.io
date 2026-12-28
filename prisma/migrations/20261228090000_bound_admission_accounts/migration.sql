ALTER TABLE "CompetitionAdmission" ADD COLUMN "claimUserId" TEXT;
ALTER TABLE "CompetitionAdmission" ADD CONSTRAINT "CompetitionAdmission_claimUserId_fkey" FOREIGN KEY ("claimUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE INDEX "CompetitionAdmission_claimUserId_idx" ON "CompetitionAdmission"("claimUserId");
