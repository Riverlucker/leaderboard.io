export const marrakechSlug = "race-to-marrakech"

export const marrakechCourses = [
  {
    key: "al-maaden", name: "Al Maaden Golf", par: 73, rating: 70.3, slope: 136,
    pars: [4, 4, 3, 5, 4, 3, 5, 4, 4, 4, 4, 3, 5, 4, 3, 5, 4, 5],
    indexes: [15, 3, 13, 17, 1, 7, 11, 9, 5, 18, 14, 10, 2, 16, 6, 12, 4, 8],
    distances: [326, 348, 123, 416, 335, 128, 481, 335, 356, 319, 291, 152, 445, 341, 166, 490, 340, 412],
    sources: [
      {label: "Club und Platzbeschreibung", url: "https://www.almaadengolfresort.com/golf"},
      {label: "Scorekarte und Rating Gelb", url: "https://www.golfify.io/courses/golf-al-maaden"},
    ],
  },
  {
    key: "royal-palm", name: "Fairmont Royal Palm Golf", par: 72, rating: 69.7, slope: 127,
    pars: [4, 3, 4, 4, 4, 5, 3, 4, 5, 4, 5, 3, 4, 4, 4, 5, 3, 4],
    indexes: [9, 15, 17, 13, 6, 11, 2, 7, 4, 8, 12, 16, 3, 18, 1, 14, 5, 10],
    distances: [355, 138, 274, 298, 345, 391, 177, 363, 468, 329, 426, 118, 330, 262, 400, 440, 167, 339],
    sources: [
      {label: "Offizielle Club-Scorekarte", url: "https://worldclass.golf/wp-content/uploads/2025/05/Carte-de-score-Golf.pdf"},
      {label: "Course Rating und Slope", url: "https://pub-mediabox-storage.rxweb-prd.com/exhibitor/document/exh-67818498-df72-4ef5-aaa6-dccf2fdcaae9/c5d63655-58d7-4f71-a872-c0552691e8d0.pdf"},
      {label: "Club", url: "https://royalpalmgolf-marrakech.com/parcours/"},
    ],
  },
  {
    key: "royal-old", name: "Royal Golf Marrakech · Old Course", par: 72, rating: 68.3, slope: 123,
    pars: [5, 4, 3, 4, 4, 4, 4, 5, 3, 5, 4, 3, 4, 4, 4, 3, 5, 4],
    indexes: [15, 7, 11, 17, 13, 3, 1, 9, 5, 14, 10, 18, 2, 12, 4, 6, 8, 16],
    distances: [412, 307, 154, 301, 290, 295, 317, 468, 139, 393, 301, 131, 308, 284, 315, 147, 433, 288],
    sources: [
      {label: "Offizielle Club-Scorekarte und Ratings", url: "https://worldclass.golf/wp-content/uploads/2025/03/RoyalGolfMarrakech_Scorecard2022.pdf"},
      {label: "Stroke Index, einschließlich Korrektur an Loch 7", url: "https://www.golfaddictclub.com/cartes-score-golfs-marrakech/"},
    ],
  },
]

export const marrakechSchedule = [
  {course: "al-maaden", day: "2027-01-03", start: "11:30", end: "15:30", name: "03.01. · Al Maaden"},
  {course: "royal-palm", day: "2027-01-04", start: "11:20", end: "15:20", name: "04.01. · Fairmont Royal Palm"},
  {course: "al-maaden", day: "2027-01-06", start: "11:00", end: "15:00", name: "06.01. · Al Maaden"},
  {course: "royal-old", day: "2027-01-07", start: "11:40", end: "15:40", name: "07.01. · Royal Golf Old Course"},
]

export function marrakechHandicaps(course: {rating: number; slope: number; par: number}) {
  const rawChristoph = 5 * course.slope / 113 + (course.rating - course.par)
  const rawEnzo = 19 * course.slope / 113 + (course.rating - course.par)
  return {
    christoph: Math.round(rawChristoph),
    enzo: Math.round(rawEnzo),
    matchStrokes: Math.round((rawEnzo - rawChristoph) * .75),
  }
}
