// Checks the question rules in src/map/ask.ts against the real files: npm test
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createServer } from 'vite'

const load = (name) => JSON.parse(readFileSync(new URL(`../public/${name}`, import.meta.url), 'utf-8'))
const file = load('map_accidents.json')
const localities = load('map_localities.json')
const server = await createServer({ server: { middlewareMode: true, ws: false, watch: null }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } })
const { parseQuestion, countAnswer } = await server.ssrLoadModule('/src/map/ask.ts')
const parse = (text) => parseQuestion(text, localities, file.regions)

// Question -> only what differs from "all accidents", and the words that must be reported as not used.
const all = { topic: 'count', severity: 'accidents', who: 'all', year: null, month: null, road: null, place: null, ignored: [] }
const cases = {
  'כמה הולכי רגל נהרגו בכביש 4 ב-2023': { severity: 'fatal', who: 'pedestrian', road: 4, year: 2023 },
  'באיזה כביש יש הכי הרבה תאונות קטלניות': { topic: 'road', severity: 'fatal' },
  'כמה תאונות היו במאי 2022': { month: 5, year: 2022 },
  'באיזו שנה היו הכי הרבה תאונות קשות': { topic: 'year', severity: 'severe' },
  'מה הצומת הכי מסוכן': { topic: 'junction' },
  'באיזה חודש יש הכי הרבה פגיעות בהולכי רגל': { topic: 'month', who: 'pedestrian' },
  'כמה תאונות קלות עם רכבים בלבד היו ב-2020': { severity: 'light', who: 'vehicle', year: 2020 },
  'כמה תאונות בקריית מוצקין ב2023': { place: 'קרית מוצקין', year: 2023 },
  'כמה תאונות היו בירושלים': { place: 'ירושלים' },
  'כמה תאונות היו במחוז ירושלים': { place: 'מחוז ירושלים' },
  'כמה תאונות היו במרחב איילון': { place: 'מרחב איילון' },
  'באיזה מחוז משטרתי יש הכי הרבה תאונות': { topic: 'district' },
  'תאונות לפי שנה': { topic: 'year' },
  'כמה תאונות קטלניות בכביש שישים וחמש': { severity: 'fatal', road: 65 },
  'כמה תאונות אופנועים היו בחיפה': { place: 'חיפה', ignored: ['אופנועים'] },
  'כמה תאונות קשות וקטלניות היו באילת': { place: 'אילת', ignored: ['יותר מחומרה אחת'] },
}

let failed = 0
const check = (name, test) => {
  try {
    test()
  } catch (error) {
    failed++
    console.error(`FAILED ${name}\n${error.message}\n`)
  }
}

for (const [text, expected] of Object.entries(cases)) {
  check(text, () => {
    const question = parse(text)
    assert.ok(question, 'not understood')
    assert.deepEqual({ ...question, place: question.place?.name ?? null }, { ...all, ...expected })
  })
}
for (const text of ['מה מזג האוויר מחר', 'מי ראש הממשלה']) check(text, () => assert.equal(parse(text), null))
check('every locality is found by its name', () => {
  assert.deepEqual(localities.names.filter((name, i) => parse(`כמה תאונות היו ב${name}`)?.place?.city !== i), [])
})
check('all accidents are counted, and every year adds up', () => {
  assert.equal(countAnswer(file, localities, parse('כמה תאונות היו')).total, file.month.length)
  const { top } = countAnswer(file, localities, parse('תאונות לפי שנה'))
  assert.equal(top.reduce((sum, { count }) => sum + count, 0), file.month.length)
})

await server.close()
console.log(failed ? `${failed} failed` : `${Object.keys(cases).length + 4} passed`)
process.exit(failed ? 1 : 0)
