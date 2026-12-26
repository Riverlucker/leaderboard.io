export function assertCompetitionWritable(competition: {finalizedAt?: Date | string | null}) {
  if (competition.finalizedAt) {
    throw new Error("Dieser Cup ist abgeschlossen. Scores und Ergebnisse können nicht mehr verändert werden.")
  }
}
