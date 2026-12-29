import { Ornament } from './charts/PosterMarks'
import { SimpleBarChart } from './charts/SimpleBarChart'
import { formatHour } from './charts/ChartCard'
import { StackedBarChart } from './charts/StackedBarChart'
import { TrendChart } from './charts/TrendChart'
import { WeekHeatmap } from './charts/WeekHeatmap'
import { ConsentNotice } from './components/ConsentNotice'
import { ProfileLinks } from './components/ProfileLinks'
import { AccessibilityMenu } from './components/Accessibility/AccessibilityMenu'
import { Reveal } from './components/Reveal'
import { SectionNav } from './components/SectionNav'
import { SeverityMeanings } from './components/SeverityMeanings'
import { severitySource } from './severity'
import { keepTogether, sentencePerLine } from './lineBreaks'
import { ThemeToggle } from './components/ThemeToggle'
import { AccidentMap } from './map/AccidentMap'
import { chartData } from './data/chartData.generated'

const labels = {
  year: 'שנה',
  accidents: 'תאונות',
  fatal: 'קטלניות',
  severe: 'קשות',
  light: 'קלות',
  fatal_rate: 'אחוז קטלניות',
  day: 'יום',
  hour: 'שעה',
  road: 'סוג דרך',
  speed: 'מהירות מותרת',
  type: 'סוג תאונה',
  area: 'נפה',
  region: 'מרחב משטרתי',
  district: 'מחוז משטרתי',
}

function entry(id: string) {
  const found = chartData.find((item) => item.id === id)
  if (!found) throw new Error(`Missing chart data: ${id}. Run run_pipeline.py and restart the site.`)
  return found
}

function formatChange(percent: number) {
  if (percent === 0) return 'ללא שינוי'
  return `${percent > 0 ? 'עלייה' : 'ירידה'} של ${Math.abs(percent)}%`
}

const summary = entry('summary').data[0] as Record<string, number>
const years = `${summary.first_year}–${summary.last_year}`

// Shown only while it is true, so new data can't leave a wrong claim on the page.
const onlyLightFell =
  summary.light_change < 0 && summary.fatal_change >= 0 && summary.severe_change >= 0
    ? `הירידה היא רק בתאונות קלות (ירידה של ${Math.abs(summary.light_change)}%).\nייתכן שחלק ממנה נובע משינויים ברישום במשטרה.`
    : null

// Written from the data, so the sentences always match the lines.
const yearly = entry('yearly').data as Record<string, number>[]
const firstYear = yearly[0]
const lastYear = yearly[yearly.length - 1]
const compare = (key: string, from: Record<string, number>) =>
  `${formatChange(Math.round((lastYear[key] / from[key] - 1) * 100))} (מ-${from[key].toLocaleString('he-IL')} ל-${lastYear[key].toLocaleString('he-IL')})`
const seriousShare = (row: Record<string, number>) => Math.round(((row.fatal + row.severe) / row.accidents) * 100)
const covidBase = yearly.find((row) => row.year === 2021)

// Most of the rise in severe accidents can be in rows without any road and weather details, which hints at a change in recording.
const severeRise = lastYear.severe - firstYear.severe
const riseWithoutDetails = summary.severe_no_details_last - summary.severe_no_details_first
const severeRecording =
  severeRise > 0 && riseWithoutDetails > severeRise / 2
    ? [`ייתכן שחלק מהעלייה בתאונות הקשות נובע מאופן הרישום: רוב העלייה היא בתאונות שכל פרטי הדרך ומזג האוויר שלהן רשומים כלא ידועים (מ-${summary.severe_no_details_first.toLocaleString('he-IL')} ל-${summary.severe_no_details_last.toLocaleString('he-IL')}).`]
    : []

const seriousTakeaways = [
  `תאונות קטלניות: ${compare('fatal', firstYear)} בין ${firstYear.year} ל-${lastYear.year}.`,
  `תאונות קשות: ${compare('severe', firstYear)} באותן שנים.`,
  ...severeRecording,
  `השטחים אינם מצטברים: כל אחד נמדד מאפס.`,
  `חלקן של שתיהן יחד מכלל התאונות: ${seriousShare(firstYear)}% ב-${firstYear.year}, ${seriousShare(lastYear)}% ב-${lastYear.year}. תאונות קלות אינן בגרף.`,
  ...(firstYear.year === 2020 && covidBase
    ? [`2020 הייתה שנת קורונה. בהשוואה ל-2021, תאונות קטלניות: ${compare('fatal', covidBase)}.`]
    : []),
]

// One finding for the top of each section. They are worked out from the data, so new years can't make them wrong.
type Row = Record<string, number>
const percent = (part: number, whole: number) => `${((part / whole) * 100).toLocaleString('he-IL', { maximumFractionDigits: 1 })}%`
const highest = (rows: Row[], value: (row: Row) => number) => rows.reduce((best, row) => (value(row) > value(best) ? row : best))
const fatalShare = (row: Row) => row.fatal / row.accidents
const hourRange = (row: Row) => `בין ${formatHour(row.hour)} ל-${formatHour((row.hour + 1) % 24)}`

const byHour = entry('hour-rate').data as Row[]
const busiestHour = highest(byHour, (row) => row.accidents)
const deadliestHour = highest(byHour, fatalShare)
const byRoad = entry('road-rate').data as Row[]
const deadliestRoad = highest(byRoad, (row) => row.fatal)
const bySpeed = entry('speed-rate').data as Row[]
const [slowest, fastest] = [bySpeed[0], bySpeed[bySpeed.length - 1]]

const findings = {
  trend: `בין ${summary.first_year} ל-${summary.last_year}: ${formatChange(summary.accidents_change)} במספר התאונות עם נפגעים, ו${formatChange(summary.fatal_change)} במספר התאונות הקטלניות.`,
  map: `${percent(deadliestRoad.fatal, summary.fatal)} מהתאונות הקטלניות קרו בדרך ${deadliestRoad.road}.\nבדרכים האלה קרו ${percent(deadliestRoad.accidents, summary.accidents)} מכלל התאונות עם נפגעים.`,
  hours: `הכי הרבה תאונות קורות ${hourRange(busiestHour)}, אבל התאונות ${hourRange(deadliestHour)} הן הקטלניות ביותר.\nמתוך ${deadliestHour.accidents.toLocaleString('he-IL')} תאונות שקרו בשעה הזו, ${deadliestHour.fatal} היו קטלניות (${percent(deadliestHour.fatal, deadliestHour.accidents)}).`,
  roads: `בדרכים שבהן מותר לנסוע ${String(fastest.speed).replace('+', '')} קמ"ש ומעלה, ${percent(fastest.fatal, fastest.accidents)} מהתאונות עם נפגעים היו קטלניות,\nלעומת ${percent(slowest.fatal, slowest.accidents)} במהירות מותרת של ${slowest.speed}.`,
}

const pageSections = [
  { id: 'top', label: 'ראשי' },
  { id: 'trend', label: 'מגמה' },
  { id: 'map', label: 'מפה' },
  { id: 'hours', label: 'שעות' },
  { id: 'roads', label: 'דרכים' },
  { id: 'notes', label: 'הסברים' },
]

const peopleNote =
  'המספרים בעמוד הם תאונות, לא אנשים. בתאונה אחת יכולים להיפגע או להיהרג כמה אנשים, והקובץ אינו כולל את מספרם. כל תאונה נספרת פעם אחת, לפי הפגיעה החמורה ביותר בה.'

const stats: { label: string; value: string; note: string; warning?: string | null }[] = [
  { label: 'תאונות עם נפגעים', value: summary.accidents.toLocaleString('he-IL'), note: formatChange(summary.accidents_change), warning: onlyLightFell },
  { label: 'תאונות קטלניות', value: summary.fatal.toLocaleString('he-IL'), note: formatChange(summary.fatal_change) },
  { label: 'תאונות קשות', value: summary.severe.toLocaleString('he-IL'), note: formatChange(summary.severe_change) },
]

interface Note { title: string; text: string }

const dataNotes: Note[] = [
  { title: 'תאונות, לא אנשים', text: peopleNote.slice(peopleNote.indexOf('.') + 2) },
  { title: 'רק תאונות שדווחו', text: 'הקובץ כולל רק תאונות שדווחו למשטרה ונחקרו. לפי הלמ"ס, שינויים בקריטריונים של המשטרה לפתיחת תיקים משפיעים על ההשוואה בין שנים.' },
  { title: 'חומרת התאונה', text: 'נקבעת משילוב של נתוני המשטרה ובתי החולים. פצוע קשה הוא מי שאושפז וחומרת פציעתו 3 עד 6 במדד הרפואי MAIS. מי שמופיע רק ברישומי המשטרה מסווג לפיהם: פצוע קשה הוא מי שאושפז 24 שעות או יותר, שלא להשגחה בלבד. מי שמת יותר מ-30 יום אחרי התאונה נספר כפצוע קשה.' },
  { title: 'לא מדד לסיכון', text: 'הנתונים אינם מותאמים לגודל האוכלוסייה או לנפח התנועה, ולכן אי אפשר להסיק מהם איזה אזור מסוכן יותר.' },
]

const mapNotes: Note[] = [
  { title: 'רק תאונות עם מיקום', text: 'המפה והתשובות לשאלות כוללות רק תאונות שמיקומן ידוע. לא נספרות תאונות בלי מיקום, ותאונות שהמיקום שנרשם להן רחוק מאוד מהעיר שלהן. לכן המספרים בהן נמוכים מעט מאלה שבגרפים.' },
  { title: 'הולכי רגל', text: 'תאונה שסוגה "פגיעה בהולך רגל". כל שאר הסוגים מופיעים כ"רכבים בלבד".' },
  { title: 'צמתים', text: 'תאונות באותו צומת נרשמות באותה נקודה, ולכן כל נקודה נספרת כצומת אחד. נקודות סמוכות עם אותו שם רשמי מאוחדות לצומת אחד. הצומת מקבל שם רשמי אם יש צומת עם שם במרחק של עד 100 מטר ממנו. אחרת הוא מופיע לפי מספר הכביש, או כ"צומת עירוני".' },
  { title: 'מרחבים משטרתיים', text: 'מוצגים המרחבים שלפני הקמת מרחב אייל ב-2026, גם אם גבולותיהם השתנו מאז 2020.' },
  { title: 'ערים ויישובים', text: 'מוצגות תמיד 15 הערים עם מספר התושבים הרשומים הגדול ביותר, ועוד 10 ערים קטנות יותר ברחבי הארץ. שאר היישובים מופיעים בהגדלת המפה, ומיקומם משוער לפי מיקומי התאונות בהם.' },
  { title: 'הכבישים בין הערים', text: 'הדרך הקצרה ביותר במרחק בין כל שתי ערים מתוך ה-25, בכבישים ממוספרים בלבד. אפליקציית ניווט עשויה לבחור דרך אחרת, לפי זמן הנסיעה.' },
  { title: 'מספרים של כביש', text: 'כוללים רק תאונות מחוץ לערים, כי לתאונות בתוך ערים לא נרשם מספר כביש. תאונה בצומת של שני כבישים ממוספרים נספרת בשניהם.' },
]

const sources: { label: string; name: string; href?: string }[] = [
  { label: 'תאונות', name: 'הלמ"ס, data.gov.il', href: 'https://data.gov.il/he/datasets/lamas/2023-puf' },
  { label: 'הגדרות החומרה', name: 'הלמ"ס, תאונות דרכים עם נפגעים 2022 (PDF)', href: severitySource },
  { label: 'גבולות המרחבים', name: 'משטרת ישראל', href: 'https://data.gov.il/he/datasets/israel-police/police_boundaries' },
  { label: 'כבישים וצמתים', name: 'משרד התחבורה', href: 'https://data.gov.il/he/datasets/ministry_of_transport/roadnumbers' },
  { label: 'אוכלוסייה', name: 'רשות האוכלוסין וההגירה, data.gov.il' },
]

function NotesCard({ title, notes }: { title: string; notes: Note[] }) {
  return (
    <div className="bg-ig-panel ticket px-[26px] py-[22px] h-full min-w-0">
      <h3 className="font-poster font-normal text-[20px] leading-[1.3] text-ig-text mt-0 mb-[14px]">{title}</h3>
      <dl className="m-0 grid gap-[14px]">
        {notes.map((note) => (
          <div key={note.title}>
            <dt className="text-[15px] font-semibold text-ig-text">{note.title}</dt>
            <dd className="m-0 text-[14px] leading-[1.55] text-ig-body text-pretty">{note.text}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

// On a phone, the margin keeps the heading below the menu after a jump.
const sectionClass = 'max-ig-mobile:scroll-mt-[44px] border-b border-ig-border last:border-b-0 px-[80px] py-[56px] max-ig-mobile:px-[20px] max-ig-mobile:py-[36px]'
const headingClass = 'ribbon text-[26px] leading-[1.3] m-0 max-ig-mobile:text-[22px]'
const gridClass = 'grid grid-cols-2 gap-[20px] max-ig-mobile:grid-cols-1'

function SectionHeading({ children, finding }: { children: string; finding?: string }) {
  return (
    <>
    {/* The shadow is on the outside, because the ribbon's cut tail would cut it off. */}
    <Reveal from="right" className={`${finding ? 'mb-[18px]' : 'mb-[28px]'} drop-shadow-[3px_3px_0_var(--ig-line)]`}>
      <h2 className={headingClass}>{children}</h2>
    </Reveal>
    {finding && (
      <Reveal from="right" delay={120} className="mb-[28px]">
        <p className="m-0 max-w-[900px] whitespace-pre-line text-[20px] leading-[1.5] font-semibold text-ig-text max-ig-mobile:text-[17px]">{keepTogether(finding)}</p>
      </Reveal>
    )}
    </>
  )
}

export default function App() {
  return (
    <main className="font-sans text-ig-text max-w-[1488px] mx-auto overflow-x-clip ig-mobile:ps-[88px] max-ig-mobile:pb-[58px]">
      <a href="#trend" className="sr-only focus:not-sr-only focus:fixed focus:z-60 focus:top-[8px] focus:start-[8px] focus:px-[16px] focus:py-[10px] focus:bg-ig-panel focus:text-ig-text focus:border-2 focus:border-ig-line">דילוג לתוכן</a>
      <header id="top" className={`${sectionClass} text-center`}>
        <Reveal from="top">
          <div className="flex justify-center mb-[18px]"><Ornament kind="dot" /></div>
          <h1 className="poster-title text-[68px] leading-[1.1] m-0 max-ig-mobile:text-[38px]">תאונות דרכים עם נפגעים בישראל</h1>
          <p className="text-[18px] text-ig-text-muted mt-[18px] mb-[14px]">{years} · נתוני הלשכה המרכזית לסטטיסטיקה</p>
          <div className="flex justify-center mb-[30px]"><Ornament kind="drop" /></div>
        </Reveal>
        <div className="grid grid-cols-3 gap-[20px] max-ig-mobile:grid-cols-1">
          {stats.map((stat, index) => (
            <Reveal key={stat.label} delay={150 + index * 130}>
              <div className="h-full bg-ig-panel ticket px-[26px] py-[22px]">
                <div className="text-[15px] text-ig-text-muted">{stat.label}</div>
                <div className="font-poster text-[46px] leading-[1.25] text-ig-line">{stat.value}</div>
                <div className="text-[14px] text-ig-body">
                  {stat.note} בין {summary.first_year} ל-{summary.last_year}
                </div>
                {stat.warning && <div className="whitespace-pre-line text-[14px] text-ig-amber-text leading-[1.45] mt-[8px]">{stat.warning}</div>}
              </div>
            </Reveal>
          ))}
        </div>
        <p className="whitespace-pre-line text-[15px] text-ig-body leading-[1.6] max-w-[760px] mt-[26px] mb-0 mx-auto">{sentencePerLine(peopleNote)}</p>
        <SeverityMeanings />
      </header>
      <SectionNav sections={pageSections} />

      <section id="trend" className={sectionClass}>
        <SectionHeading finding={findings.trend}>מגמה לאורך השנים</SectionHeading>
        <div className={gridClass}>
          <Reveal className="h-full">
            <StackedBarChart entry={entry('yearly')} labels={labels} categoryKey="year" valueKeys={['fatal', 'severe', 'light']} totalKey="accidents" />
          </Reveal>
          <Reveal className="h-full" delay={150}>
            <TrendChart entry={entry('yearly-severity')} labels={labels} categoryKey="year" valueKeys={['fatal', 'severe']} takeaways={seriousTakeaways} />
          </Reveal>
        </div>
      </section>

      <section id="map" className={sectionClass}>
        <SectionHeading finding={findings.map}>מפת התאונות</SectionHeading>
        <Reveal className="h-full">
          <AccidentMap entry={entry('accident-map')} labels={labels} recorded={summary.accidents} />
        </Reveal>
      </section>

      <section id="hours" className={sectionClass}>
        <SectionHeading finding={findings.hours}>שעות וימים</SectionHeading>
        <div className="grid gap-[20px]">
          <Reveal className="h-full">
            <WeekHeatmap entry={entry('week-hour')} labels={labels} />
          </Reveal>
          <Reveal className="h-full">
            <SimpleBarChart entry={entry('hour-rate')} labels={labels} categoryKey="hour" valueKey="fatal_rate" countKeys={['fatal', 'accidents']} layout="columns" suffix="%" />
          </Reveal>
        </div>
      </section>

      <section id="roads" className={sectionClass}>
        <SectionHeading finding={findings.roads}>דרך, מהירות וסוג תאונה</SectionHeading>
        <div className={gridClass}>
          <Reveal className="h-full">
            <SimpleBarChart entry={entry('speed-rate')} labels={labels} categoryKey="speed" valueKey="fatal_rate" countKeys={['fatal', 'accidents']} layout="columns" suffix="%" />
          </Reveal>
          <Reveal className="h-full" delay={150}>
            <SimpleBarChart entry={entry('road-rate')} labels={labels} categoryKey="road" valueKey="fatal_rate" countKeys={['fatal', 'accidents']} layout="rows" suffix="%" />
          </Reveal>
          <Reveal className="h-full">
            <SimpleBarChart entry={entry('type-fatal')} labels={labels} categoryKey="type" valueKey="fatal" layout="rows" />
          </Reveal>
          <Reveal className="h-full" delay={150}>
            <SimpleBarChart entry={entry('area')} labels={labels} categoryKey="area" valueKey="accidents" layout="rows" />
          </Reveal>
        </div>
      </section>

      <footer id="notes" className={sectionClass}>
        <SectionHeading>מה חשוב לדעת על הנתונים</SectionHeading>
        <div className={gridClass}>
          <Reveal><NotesCard title="על הנתונים" notes={dataNotes} /></Reveal>
          <Reveal delay={120}><NotesCard title="על המפה" notes={mapNotes} /></Reveal>
        </div>
        <h3 className="font-poster font-normal text-[20px] leading-[1.3] text-ig-text mt-[36px] mb-[14px]">מקורות</h3>
        <dl className="m-0 grid grid-cols-5 gap-x-[20px] gap-y-[14px] border-t-[1.5px] border-ig-line pt-[14px] max-ig-mobile:grid-cols-1">
          {sources.map(({ label, name, href }) => (
            <div key={label}>
              <dt className="text-[13px] text-ig-text-muted">{label}</dt>
              <dd className="m-0 text-[15px] text-ig-text">{href ? <a className="text-ig-mono-accent underline underline-offset-[3px]" href={href}>{name}</a> : name}</dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-wrap gap-x-[24px] gap-y-[10px] mt-[22px] text-[14px] max-ig-mobile:flex-col max-ig-mobile:items-start">
          <a className="text-ig-mono-accent underline underline-offset-[3px]" href="https://www.kaggle.com/datasets/ereztaiar/israel-road-accidents-2020-2024">הטבלה המלאה להורדה ב-Kaggle (באנגלית)</a>
          <a className="text-ig-mono-accent underline underline-offset-[3px]" href={`${import.meta.env.BASE_URL}llms.txt`}>הנתונים באנגלית לכלי AI (llms.txt)</a>
          <a className="text-ig-mono-accent underline underline-offset-[3px]" href={`${import.meta.env.BASE_URL}fonts-license.txt`}>רישיון הגופנים</a>
        </div>
        <ConsentNotice />
      </footer>
      {/* A column in the corner, and on phones a bar along the bottom. */}
      <div className="fixed z-50 bottom-[28px] end-[28px] grid gap-[10px] max-ig-mobile:inset-x-0 max-ig-mobile:bottom-0 max-ig-mobile:flex max-ig-mobile:justify-around max-ig-mobile:items-center max-ig-mobile:gap-0 max-ig-mobile:pt-[6px] max-ig-mobile:pb-[calc(6px+env(safe-area-inset-bottom))] max-ig-mobile:px-[8px] max-ig-mobile:bg-ig-panel max-ig-mobile:border-t-[1.5px] max-ig-mobile:border-ig-line">
        <ProfileLinks />
        <ThemeToggle />
        <AccessibilityMenu />
      </div>
    </main>
  )
}
