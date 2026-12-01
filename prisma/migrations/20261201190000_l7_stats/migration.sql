CREATE TABLE "L7Setting" (
  "participantId" TEXT NOT NULL,
  "roundId" TEXT NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT false,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "L7Setting_pkey" PRIMARY KEY ("participantId", "roundId"),
  CONSTRAINT "L7Setting_participantId_fkey" FOREIGN KEY ("participantId") REFERENCES "Participant"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "L7Setting_roundId_fkey" FOREIGN KEY ("roundId") REFERENCES "Round"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE TABLE "L7Stats" (
  "scoreId" TEXT NOT NULL PRIMARY KEY,
  "totalPutts" INTEGER NOT NULL,
  "puttLengths" DOUBLE PRECISION[] NOT NULL,
  "gir" BOOLEAN NOT NULL DEFAULT false,
  "girp" BOOLEAN NOT NULL DEFAULT false,
  "penalty" INTEGER NOT NULL DEFAULT 0,
  "penaltyType" TEXT,
  "twoChips" BOOLEAN NOT NULL DEFAULT false,
  "twoChipsLie" TEXT,
  "bogeyInside100" BOOLEAN NOT NULL DEFAULT false,
  "mentalMistake" BOOLEAN NOT NULL DEFAULT false,
  "notes" TEXT NOT NULL DEFAULT '',
  "revision" INTEGER NOT NULL DEFAULT 1,
  "lastMutationId" TEXT NOT NULL,
  "enteredById" TEXT NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "L7Stats_scoreId_fkey" FOREIGN KEY ("scoreId") REFERENCES "Score"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "L7Stats_putts_check" CHECK ("totalPutts" BETWEEN 0 AND 4 AND cardinality("puttLengths") = "totalPutts" AND "puttLengths" <@ ARRAY[1.5,4.5,9,18,30,42]::double precision[]),
  CONSTRAINT "L7Stats_gir_check" CHECK (NOT "gir" OR "girp"),
  CONSTRAINT "L7Stats_penalty_check" CHECK (("penalty"=0 AND "penaltyType" IS NULL) OR ("penalty"=1 AND "penaltyType" IN ('OffTee','Other') AND "penaltyType" IS NOT NULL)),
  CONSTRAINT "L7Stats_chips_check" CHECK ((NOT "twoChips" AND "twoChipsLie" IS NULL) OR ("twoChips" AND "twoChipsLie" IN ('Fairway','Rough','Bunker') AND "twoChipsLie" IS NOT NULL))
);
