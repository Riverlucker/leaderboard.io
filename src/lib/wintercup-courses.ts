export const WINTERCUP_COURSES = [
  {key: "adamstal", name: "Adamstal · Championship Course", courseId: "cmu1orl8c0000az9whdsefwat", yellow: 5582, red: 4807, left: "-227%", width: "390%"},
  {key: "dachstein", name: "Dachstein Tauern · Schladming", courseId: "cmu1orlky000laz9wpo562bpo", yellow: 5533, red: 4780, left: "-239%", width: "390%"},
  {key: "altentann", name: "Golf Club Gut Altentann", courseId: "cmqzgzqyn0001az7gkaeybosg", yellow: 5670, red: 4587, left: "-254%", width: "420%"},
  {key: "fontana", name: "Fontana 2022", courseId: "cmu1orme7002xaz9ww9wzkt7w", yellow: 5830, red: 4861, left: "-273%", width: "450%"},
] as const
export function wintercupCourseForRound(roundName: string) {
  const rounds = ["Vorrunde 1", "Vorrunde 2", "Vorrunde 3", "Vorrunde 4", "Zwischenrunde", "Viertelfinale", "Halbfinale", "Finale"]
  const index = rounds.indexOf(roundName)
  return index < 0 ? undefined : WINTERCUP_COURSES[index % 4]
}
