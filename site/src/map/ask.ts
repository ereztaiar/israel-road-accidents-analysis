// Turns a question in Hebrew into filters with fixed rules, and counts the answer from the accidents.
// (Chrome's built-in model was tried for this: it understood 5 of 10 questions and took 10 seconds for each.)
import { inPlace, junctionPlaces, PEDESTRIAN, SEVERITY, type AccidentFile, type Filters, type Localities, type Place, type Severity } from './accidents'

export type Topic = 'count' | 'road' | 'junction' | 'city' | 'region' | 'district' | 'year' | 'month'

export interface Question extends Filters {
  topic: Topic
  /** Words that no rule used, so the reader knows what the answer leaves out. */
  ignored: string[]
}

export const months = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר']

// A Hebrew word can start with "in", "from", "the", "and" and so on.
const PREFIX = '(?:[ושה]?[בלמהכ]?ה?)'
const word = (body: string) => new RegExp(`(?<![א-ת])${PREFIX}(?:${body})(?![א-ת])`, 'g')

const severityRules: [Severity, RegExp][] = [
  ['fatal', word('קטלני(?:ת|ות|ים)?|הרוג(?:ים|ה|ות)?|נהרג(?:ו|ה|ים)?|מתו|מת|מתים|מוות|קטל')],
  ['severe', word('קשה|קשות|קשים')],
  ['light', word('קלה|קלות|קל|קלים')],
]
const vehicleOnly = word('רכבים בלבד|רק רכבים|רכב בלבד|(?:בלי|ללא) הולכי רגל')
const pedestrian = word('הולכי? רגל|הולכת רגל|הולכות רגל')
const namedRoads: [RegExp, number][] = [[word('כביש החוף'), 2], [word('נתיבי איילון'), 20], [word('(?:כביש )?חוצה ישראל'), 6], [word('כביש הערבה'), 90]]
const roadNumber = new RegExp(`(?<![א-ת])${PREFIX}כביש(?: מספר| מס)? (\\d{1,4})(?!\\d)`, 'g')

const topicRules: [Topic, RegExp][] = [
  ['road', word('כביש|כבישים')],
  ['junction', word('צומת|צמתים')],
  ['city', word('עיר|ערים|יי?שוב|יי?שובים|איפה|היכן')],
  ['region', word('מרחב(?:ים|י)?(?: ה?משטר(?:תי|תיים|ה))?|אזור|אזורים|איזור')],
  ['district', word('מחוז(?:ות)?(?: ה?משטר(?:תי|תיים|ה))?')],
  ['year', word('שנה|שנים')],
  ['month', word('חודש|חודשים')],
]
// "By year" and "in every year" ask for a list, like "which year".
const which = word('איזה|איזו|אילו|לפי|כל (?=שנה|חודש|עיר|מחוז|מרחב)')
const superlative = word('הכי|ביותר|מסוכן|מסוכנת|מסוכנים|מסוכנות|מוביל|מובילה|שיא|רוב')
const about = word('תאונ(?:ה|ות|ת)(?: דרכים)?|פגיע(?:ה|ות)|נפגע(?:ו|ים)?|פצוע(?:ים)?|נפצעו|דריס(?:ה|ות)|נדרסו')
const filler = word('כמה|מה|מהו|מהי|מי|היו|היה|היתה|הייתה|יש|קרו|קורות|קרתה|הרבה|מספר|עם|של|את|על|בין|זה|זו|כל|סך|הכל|אנשים|שנת|תאריך|בישראל|ישראל|בארץ|ארץ|דרכים|דרך|קורה|לי|תראה|הראה|הצג|אירעו|התרחשו|נרשמו|משטרה|משטרת|משטרתי|ו|ב|ל|ה|מ|ש')

const clean = (text: string) =>
  text.replace(/[\u0591-\u05c7"'״׳]/g, '').replace(/[?!.,:;()\-–־/]/g, ' ').replace(/קריית/g, 'קרית').replace(/תקוה/g, 'תקווה').replace(/\s+/g, ' ').trim()

/** The ways to write a locality: the full name, and the part people use. */
function spellings(name: string) {
  const full = clean(name)
  const short: Record<string, string> = { 'תל אביב יפו': 'תל אביב', 'מודיעין מכבים רעות': 'מודיעין', 'יהוד מונוסון': 'יהוד', 'פרדס חנה כרכור': 'פרדס חנה', 'נוף הגליל': 'נצרת עילית' }
  return short[full] ? [full, short[full]] : [full]
}

// Speech recognition can write a road number in words.
const digits: Record<string, number> = { אחד: 1, אחת: 1, שתיים: 2, שתים: 2, שלוש: 3, ארבע: 4, חמש: 5, שש: 6, שבע: 7, שמונה: 8, תשע: 9 }
const tens: Record<string, number> = { עשר: 10, עשרים: 20, שלושים: 30, ארבעים: 40, חמישים: 50, שישים: 60, שבעים: 70, שמונים: 80, תשעים: 90 }
const numberInWords = new RegExp(`(כביש(?: מספר)?) (?:(${Object.keys(tens).join('|')})(?: ו(${Object.keys(digits).join('|')}))?|(${Object.keys(digits).join('|')}))(?![א-ת])`, 'g')
const withDigits = (text: string) =>
  text.replace(numberInWords, (_, road, ten, unit, single) => `${road} ${(tens[ten] ?? 0) + (digits[unit ?? single] ?? 0)}`)

const aliases: Record<string, string> = { תא: 'תל אביב', 'יהודה ושומרון': 'שי' }
// These are clear without the word for region or district. The others are also names of cities or people.
const clearAlone = ['צפון', 'דרום', 'מרכז', 'שרון', 'שפלה', 'גליל', 'נגב מערבי', 'נתבג']

/** Police regions and districts by name. A name can be both, so the word before it decides. */
function findPlace(rest: string, regions: AccidentFile['regions'], alone: boolean): { place: Place; rule: RegExp } | null {
  const districts = [...new Set(regions.map(([, district]) => district))]
  const all = [
    ...districts.map((name): Place => ({ kind: 'district', name: `מחוז ${name}`, city: null, regions: regions.flatMap(([, district], i) => (district === name ? [i] : [])) })),
    ...regions.map(([name], i): Place => ({ kind: 'region', name: `מרחב ${name}`, city: null, regions: [i] })),
  ]
  for (const place of all) {
    const name = clean(place.name.slice(place.name.indexOf(' ')))
    if (alone && !clearAlone.includes(name)) continue
    const names = [name, ...Object.keys(aliases).filter((alias) => aliases[alias] === name)].join('|')
    const before = alone ? '(?:ב|ב?אי?זור )' : `[ושהבלמ]{0,2}${place.kind === 'district' ? 'מחוז' : 'מרחב'} (?:ה?משטר(?:תי|ה|ת) )?`
    // "In the center of the city" is not the Center district.
    const rule = new RegExp(`(?<![א-ת])${before}ה?(?:${names})(?![א-ת])(?! ה?עיר)`, 'g')
    if (rule.test(rest)) return { place, rule: new RegExp(rule.source, 'g') }
  }
  return null
}

export function parseQuestion(text: string, localities: Localities, regions: AccidentFile['regions']): Question | null {
  let rest = ` ${withDigits(clean(text))} `
  /** Finds a rule in the question and removes its words. */
  const take = (rule: RegExp) => {
    const found = [...rest.matchAll(rule)]
    if (found.length) rest = rest.replace(rule, ' ').replace(/\s+/g, ' ')
    return found
  }

  let road: number | null = null
  for (const [rule, number] of namedRoads) if (take(rule).length) road = number
  const numbered = take(roadNumber)
  if (numbered.length) road = Number(numbered[0][1])

  // "in <place>", or after the word for city. The 100 with the most accidents also without either. The longest name wins: "Nof HaGalil" before "HaGalil".
  // A name after "district" or "region" comes first: Jerusalem is also a city.
  let found = findPlace(rest, regions, false)
  const isNamedRegion = found !== null
  if (found) take(found.rule)
  let city: number | null = null
  let longest = 0
  let cityRule: RegExp | null = null
  localities.names.forEach((name, index) => {
    for (const spelling of spellings(name)) {
      if (spelling.length <= longest || !rest.includes(spelling)) continue
      const rule = new RegExp(`(?<![א-ת])(?:[וש]?ב|${index < 100 ? '|' : ''}(?:ב?ה?עיר|ב?יי?שוב|ב?מושב|ב?קיבוץ) )${spelling}(?![א-ת])`, 'g')
      if (rule.test(rest)) [city, longest, cityRule] = [index, spelling.length, new RegExp(rule.source, 'g')]
    }
  })
  if (cityRule) take(cityRule)
  if (!found && city === null) {
    found = findPlace(rest, regions, true)
    if (found) take(found.rule)
  }
  // One place at a time: a city is smaller than a region, so it wins.
  const place: Place | null = city === null ? found?.place ?? null : { kind: 'city', name: localities.names[city], city, regions: [] }

  const yearFound = [...rest.matchAll(/(?<!\d)(20\d\d)(?!\d)/g)]
  const year = yearFound.length === 1 ? Number(yearFound[0][1]) : null
  if (year !== null) rest = rest.replace(new RegExp(`(?:(?<![א-ת])[בלמ] ?)?${year}`), ' ')

  let month: number | null = null
  months.forEach((name, i) => { if (take(word(name === 'מרץ' ? 'מרץ|מרס' : name)).length) month = i + 1 })

  const isVehicle = take(vehicleOnly).length > 0
  const isPedestrian = take(pedestrian).length > 0
  const severity = severityRules.filter(([, rule]) => take(rule).length).map(([name]) => name)
  const isAbout = take(about).length > 0
  // "Which road" is enough, also without "the most".
  const isWhich = take(which).length > 0
  take(word('כל השנים|כל התקופה'))
  const isTop = take(superlative).length > 0 || isWhich
  const topicWords: string[] = []
  const topics = topicRules.filter(([, rule]) => {
    const found = take(rule)
    topicWords.push(...found.map(([match]) => match))
    return found.length > 0
  }).map(([name]) => name)
  take(filler)

  const topic: Topic = isTop && topics.length ? topics[0] : 'count'
  if (!isAbout && !severity.length && !isPedestrian && topic === 'count' && road === null && !isNamedRegion) return null
  const ignored = rest.split(' ').filter(Boolean)
  if (topic === 'count') ignored.push(...topicWords) // such as "in every year" or "at junctions"
  if (city !== null && found) ignored.push(found.place.name)
  // Two severities or two years are more than one question.
  if (severity.length > 1) ignored.push('יותר מחומרה אחת')
  if (yearFound.length > 1) ignored.splice(0, ignored.length, 'יותר משנה אחת')
  return { topic, severity: severity.length === 1 ? severity[0] : 'accidents', who: isVehicle ? 'vehicle' : isPedestrian ? 'pedestrian' : 'all', year, month, road, place, ignored }
}

export interface Answer {
  total: number
  /** The places or times with the most accidents, when the question asks for them. */
  top: { name: string; count: number }[]
}

export function countAnswer(file: AccidentFile, localities: Localities, question: Question): Answer {
  const districts = [...new Set(file.regions.map(([, district]) => district))]
  const counts = new Map<number, number>()
  let total = 0
  for (let i = 0; i < file.month.length; i++) {
    const flags = file.flags[i]
    const isPedestrian = (flags & PEDESTRIAN) !== 0
    const year = file.firstYear + Math.floor(file.month[i] / 12)
    const month = (file.month[i] % 12) + 1
    if (question.severity !== 'accidents' && SEVERITY[flags & 3] !== question.severity) continue
    if (question.who !== 'all' && isPedestrian !== (question.who === 'pedestrian')) continue
    if (question.year !== null && year !== question.year) continue
    if (question.month !== null && month !== question.month) continue
    if (question.road !== null && file.road[i] !== question.road && file.road2[i] !== question.road) continue
    if (question.place && !inPlace(file, localities, question.place, i)) continue
    total++
    const keys = {
      count: [], road: [...new Set([file.road[i], file.road2[i]])].filter((road) => road > 0), junction: [file.junction[i]],
      city: [localities.locality[i]], region: [file.region[i]],
      district: file.region[i] >= 0 ? [districts.indexOf(file.regions[file.region[i]][1])] : [], year: [year], month: [month],
    }[question.topic]
    for (const key of keys) if (key >= 0) counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  const name = (key: number) => ({
    count: () => '', road: () => `כביש ${key}`, junction: () => `${file.junctions[key][0]}, ${junctionPlaces(file, localities)[key]}`, city: () => localities.names[key],
    region: () => `מרחב ${file.regions[key][0]}`, district: () => `מחוז ${districts[key]}`, year: () => String(key), month: () => months[key - 1],
  })[question.topic]()
  const top = [...counts].sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, question.topic === 'district' || question.topic === 'year' ? 10 : 3).map(([key, count]) => ({ name: name(key), count }))
  return { total, top }
}
