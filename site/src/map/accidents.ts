// Written by notebooks/06_map: one list per column, one position per accident.
export interface AccidentFile {
  firstYear: number
  lastYear: number
  regions: [name: string, district: string][]
  junctions: [name: string, longitude: number, latitude: number][]
  longitude: number[]
  latitude: number[]
  month: number[]
  flags: number[]
  region: number[]
  junction: number[]
  // Road numbers, or 0. City accidents have none. A junction of two numbered roads has both.
  road: number[]
  road2: number[]
}

export type Severity = 'accidents' | 'fatal' | 'severe' | 'light'
export type Who = 'all' | 'pedestrian' | 'vehicle'

export interface Filters {
  severity: Severity
  who: Who
  year: number | null
  month: number | null // 1-12
  road: number | null
}

export type Counts = Record<Severity, number>

// The CBS severity codes, by position: 1 fatal, 2 severe, 3 light.
export const SEVERITY = [null, 'fatal', 'severe', 'light'] as const
export const PEDESTRIAN = 4
const EXACT = 8

export const empty = (): Counts => ({ accidents: 0, fatal: 0, severe: 0, light: 0 })

export function applyFilters(file: AccidentFile, filters: Filters) {
  const regions = file.regions.map(empty)
  const junctions = file.junctions.map(empty)
  const roads: Record<number, Counts> = {} // by road number
  const total = empty()
  const points: number[] = [] // positions of the accidents for the heat map

  for (let i = 0; i < file.month.length; i++) {
    const flags = file.flags[i]
    const isPedestrian = (flags & PEDESTRIAN) !== 0
    if (filters.year !== null && file.firstYear + Math.floor(file.month[i] / 12) !== filters.year) continue
    if (filters.month !== null && (file.month[i] % 12) + 1 !== filters.month) continue
    if (filters.who !== 'all' && isPedestrian !== (filters.who === 'pedestrian')) continue

    const road = file.road[i]
    const road2 = file.road2[i]
    if (road) roads[road] ??= empty()
    if (road2) roads[road2] ??= empty()

    const severity = SEVERITY[flags & 3]
    const add = (counts?: Counts) => {
      if (!counts) return
      counts.accidents++
      if (severity) counts[severity]++
    }
    // Roads are counted before the road filter, so the list of roads stays complete when one is chosen.
    add(roads[road])
    if (road2 !== road) add(roads[road2])
    if (filters.road !== null && road !== filters.road && road2 !== filters.road) continue

    add(total)
    add(regions[file.region[i]])
    add(junctions[file.junction[i]])
    const matches = filters.severity === 'accidents' || severity === filters.severity
    if (matches && flags & EXACT) points.push(i)
  }
  return { regions, junctions, roads, total, points }
}
