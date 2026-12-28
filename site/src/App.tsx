import { Ornament } from './charts/PosterMarks'
import { SimpleBarChart } from './charts/SimpleBarChart'
import { StackedBarChart } from './charts/StackedBarChart'
import { TrendChart } from './charts/TrendChart'
import { WeekHeatmap } from './charts/WeekHeatmap'
import { ConsentNotice } from './components/ConsentNotice'
import { ProfileLinks } from './components/ProfileLinks'
import { Reveal } from './components/Reveal'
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
    ? `הירידה היא רק בתאונות קלות (ירידה של ${Math.abs(summary.light_change)}%). ייתכן שחלק ממנה נובע משינויים ברישום במשטרה.`
    : null

// Written from the data, so the sentences always match the lines.
const yearly = entry('yearly').data as Record<string, number>[]
const firstYear = yearly[0]
const lastYear = yearly[yearly.length - 1]
const compare = (key: string, from: Record<string, number>) =>
  `${formatChange(Math.round((lastYear[key] / from[key] - 1) * 100))} (מ-${from[key].toLocaleString('he-IL')} ל-${lastYear[key].toLocaleString('he-IL')})`
const seriousShare = (row: Record<string, number>) => Math.round(((row.fatal + row.severe) / row.accidents) * 100)
const covidBase = yearly.find((row) => row.year === 2021)

const seriousTakeaways = [
  `תאונות קטלניות: ${compare('fatal', firstYear)} בין ${firstYear.year} ל-${lastYear.year}.`,
  `תאונות קשות: ${compare('severe', firstYear)} באותן שנים.`,
  `השטחים אינם מצטברים: כל אחד נמדד מאפס.`,
  `חלקן של שתיהן יחד מכלל התאונות: ${seriousShare(firstYear)}% ב-${firstYear.year}, ${seriousShare(lastYear)}% ב-${lastYear.year}. תאונות קלות אינן בגרף.`,
  ...(firstYear.year === 2020 && covidBase
    ? [`2020 הייתה שנת קורונה. בהשוואה ל-2021, תאונות קטלניות: ${compare('fatal', covidBase)}.`]
    : []),
]

const peopleNote =
  'המספרים בעמוד הם תאונות, לא אנשים. בתאונה אחת יכולים להיפגע או להיהרג כמה אנשים, והקובץ אינו כולל את מספרם. כל תאונה נספרת פעם אחת, לפי הפגיעה החמורה ביותר בה.'

const stats: { label: string; value: string; note: string; warning?: string | null }[] = [
  { label: 'תאונות עם נפגעים', value: summary.accidents.toLocaleString('he-IL'), note: formatChange(summary.accidents_change), warning: onlyLightFell },
  { label: 'תאונות קטלניות', value: summary.fatal.toLocaleString('he-IL'), note: formatChange(summary.fatal_change) },
  { label: 'תאונות קשות', value: summary.severe.toLocaleString('he-IL'), note: formatChange(summary.severe_change) },
]

const notes = [
  peopleNote,
  'הקובץ כולל רק תאונות שדווחו למשטרה ונחקרו. לפי הלמ"ס, שינויים בקריטריונים של המשטרה לפתיחת תיקים משפיעים על ההשוואה בין שנים.',
  'חומרת התאונה נקבעת משילוב של נתוני המשטרה ובתי החולים.',
  'המפה והתשובות לשאלות כוללות רק תאונות שמיקומן נרשם. לכן המספרים בהן נמוכים מעט מאלה שבגרפים.',
  'במפה, תאונת הולכי רגל היא תאונה שסוגה "פגיעה בהולך רגל". כל שאר הסוגים מופיעים כ"רכבים בלבד".',
  'במפה מוצגים המרחבים המשטרתיים שלפני הקמת מרחב אייל ב-2026, גם אם גבולותיהם השתנו מאז 2020.',
  'במפה מוצגות תמיד 15 הערים עם מספר התושבים הרשומים הגדול ביותר, ועוד 10 ערים קטנות יותר ברחבי הארץ. שאר היישובים מופיעים בהגדלת המפה, ומיקומם משוער לפי מיקומי התאונות בהם. הכבישים בין 25 הערים הם הדרך הקצרה ביותר במרחק בין כל שתי ערים, בכבישים ממוספרים בלבד. אפליקציית ניווט עשויה לבחור דרך אחרת, לפי זמן הנסיעה.',
  'במפה, המספרים של כביש כוללים רק תאונות מחוץ לערים, כי לתאונות בתוך ערים לא נרשם מספר כביש. תאונה בצומת של שני כבישים ממוספרים נספרת בשניהם.',
  'הנתונים אינם מותאמים לגודל האוכלוסייה או לנפח התנועה, ולכן אי אפשר להסיק מהם איזה אזור מסוכן יותר.',
]

const sectionClass = 'border-b border-ig-border last:border-b-0 px-[80px] py-[56px] max-ig-mobile:px-[20px] max-ig-mobile:py-[36px]'
const headingClass = 'ribbon text-[26px] leading-[1.3] m-0 max-ig-mobile:text-[22px]'
const gridClass = 'grid grid-cols-2 gap-[20px] max-ig-mobile:grid-cols-1'

function SectionHeading({ children }: { children: string }) {
  return (
    // The shadow is on the outside, because the ribbon's cut tail would cut it off.
    <Reveal from="right" className="mb-[28px] drop-shadow-[3px_3px_0_var(--ig-line)]">
      <h2 className={headingClass}>{children}</h2>
    </Reveal>
  )
}

export default function App() {
  return (
    <main className="font-sans text-ig-text max-w-[1400px] mx-auto overflow-x-clip">
      <header className={`${sectionClass} text-center`}>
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
                {stat.warning && <div className="text-[14px] text-ig-amber-text leading-[1.45] mt-[8px]">{stat.warning}</div>}
              </div>
            </Reveal>
          ))}
        </div>
        <p className="text-[15px] text-ig-body leading-[1.6] max-w-[760px] mt-[26px] mb-0 mx-auto">{peopleNote}</p>
      </header>

      <section className={sectionClass}>
        <SectionHeading>מגמה לאורך השנים</SectionHeading>
        <div className={gridClass}>
          <Reveal className="h-full">
            <StackedBarChart entry={entry('yearly')} labels={labels} categoryKey="year" valueKeys={['fatal', 'severe', 'light']} totalKey="accidents" />
          </Reveal>
          <Reveal className="h-full" delay={150}>
            <TrendChart entry={entry('yearly-severity')} labels={labels} categoryKey="year" valueKeys={['fatal', 'severe']} takeaways={seriousTakeaways} />
          </Reveal>
        </div>
      </section>

      <section className={sectionClass}>
        <SectionHeading>איפה קורות התאונות</SectionHeading>
        <Reveal className="h-full">
          <AccidentMap entry={entry('accident-map')} labels={labels} recorded={summary.accidents} />
        </Reveal>
      </section>

      <section className={sectionClass}>
        <SectionHeading>שעות וימים</SectionHeading>
        <div className="grid gap-[20px]">
          <Reveal className="h-full">
            <WeekHeatmap entry={entry('week-hour')} labels={labels} />
          </Reveal>
          <Reveal className="h-full">
            <SimpleBarChart entry={entry('hour-rate')} labels={labels} categoryKey="hour" valueKey="fatal_rate" layout="columns" suffix="%" />
          </Reveal>
        </div>
      </section>

      <section className={sectionClass}>
        <SectionHeading>דרך, מהירות וסוג תאונה</SectionHeading>
        <div className={gridClass}>
          <Reveal className="h-full">
            <SimpleBarChart entry={entry('speed-rate')} labels={labels} categoryKey="speed" valueKey="fatal_rate" layout="columns" suffix="%" />
          </Reveal>
          <Reveal className="h-full" delay={150}>
            <SimpleBarChart entry={entry('road-rate')} labels={labels} categoryKey="road" valueKey="fatal_rate" layout="rows" suffix="%" />
          </Reveal>
          <Reveal className="h-full">
            <SimpleBarChart entry={entry('type-fatal')} labels={labels} categoryKey="type" valueKey="fatal" layout="rows" />
          </Reveal>
          <Reveal className="h-full" delay={150}>
            <SimpleBarChart entry={entry('area')} labels={labels} categoryKey="area" valueKey="accidents" layout="rows" />
          </Reveal>
        </div>
      </section>

      <footer className={sectionClass}>
        <SectionHeading>מה חשוב לדעת על הנתונים</SectionHeading>
        <ul className="text-[16px] leading-[1.7] text-ig-body max-w-[760px] ps-[20px] list-disc">
          {notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
        <a className="text-ig-mono-accent" href="https://data.gov.il/he/datasets/lamas/2023-puf">מקור הנתונים: data.gov.il</a>
        {' · '}
        <a className="text-ig-mono-accent" href="https://data.gov.il/he/datasets/israel-police/police_boundaries">גבולות המרחבים: משטרת ישראל</a>
        {' · '}
        <a className="text-ig-mono-accent" href="https://data.gov.il/he/datasets/ministry_of_transport/roadnumbers">כבישים וצמתים: משרד התחבורה</a>
        {' · '}
        <span>אוכלוסייה: רשות האוכלוסין וההגירה, data.gov.il</span>
        {' · '}
        <a className="text-ig-mono-accent" href={`${import.meta.env.BASE_URL}llms.txt`}>הנתונים באנגלית לכלי AI: llms.txt</a>
        {' · '}
        <a className="text-ig-mono-accent" href={`${import.meta.env.BASE_URL}fonts-license.txt`}>רישיון הגופנים</a>
        <ConsentNotice />
      </footer>
      <ProfileLinks />
      <ThemeToggle />
    </main>
  )
}
