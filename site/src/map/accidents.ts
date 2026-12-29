// Written by notebooks/06_map: one list per column, one position per accident.
export interface AccidentFile {
  firstYear: number
  lastYear: number
  misplaced: number // left out: recorded far from their city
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

/** The locality of each accident, from notebooks/08_llms_txt. In its own file, so the map doesn't wait for it. */
export interface Localities {
  names: string[] // most accidents first
  locality: number[] // per accident, as in AccidentFile. -1 = outside localities
  misplaced: [city: string, near: string, months: string[]][] // not on the map, because the location is far from the city. Months such as 2020-09
}

export type Severity = 'accidents' | 'fatal' | 'severe' | 'light'
export type Who = 'all' | 'pedestrian' | 'vehicle'

/** A city, or one or more police regions. A district is all of its regions. */
export interface Place {
  kind: 'city' | 'region' | 'district'
  name: string
  city: number | null
  regions: number[]
}

export interface Filters {
  severity: Severity
  who: Who
  year: number | null
  month: number | null // 1-12
  road: number | null
  place: Place | null
}

export type Counts = Record<Severity, number>

// The CBS severity codes, by position: 1 fatal, 2 severe, 3 light.
export const SEVERITY = [null, 'fatal', 'severe', 'light'] as const
export const PEDESTRIAN = 4
export const EXACT = 8 // the place itself, not the middle of a street, road section or locality

export const empty = (): Counts => ({ accidents: 0, fatal: 0, severe: 0, light: 0 })

export const inPlace = (file: AccidentFile, localities: Localities | null, place: Place, i: number) =>
  place.city === null ? place.regions.includes(file.region[i]) : localities?.locality[i] === place.city

/** The city of each junction, or its police region outside cities. */
export function junctionPlaces(file: AccidentFile, localities: Localities | null) {
  const places: string[] = []
  const cities: Record<string, number>[] = [] // for each junction, how many accidents name each city
  file.junction.forEach((junction, i) => {
    if (junction < 0) return
    const city = localities?.names[localities.locality[i]]
    if (!city) {
      places[junction] ??= `מרחב ${file.regions[file.region[i]]?.[0] ?? ''}`
      return
    }
    // The city of most accidents, because a single one can be recorded in the wrong city.
    const counts = (cities[junction] ??= {})
    counts[city] = (counts[city] ?? 0) + 1
    if (counts[city] >= Math.max(...Object.values(counts))) places[junction] = city
  })
  return places
}

export function applyFilters(file: AccidentFile, localities: Localities | null, filters: Filters) {
  const regions = file.regions.map(empty)
  const junctions = file.junctions.map(empty)
  const cities = localities?.names.map(empty) ?? []
  const roads: Record<number, Counts> = {} // by road number
  const total = empty()
  const matching: number[] = [] // positions of the accidents that are left

  for (let i = 0; i < file.month.length; i++) {
    const flags = file.flags[i]
    const isPedestrian = (flags & PEDESTRIAN) !== 0
    if (filters.year !== null && file.firstYear + Math.floor(file.month[i] / 12) !== filters.year) continue
    if (filters.month !== null && (file.month[i] % 12) + 1 !== filters.month) continue
    if (filters.who !== 'all' && isPedestrian !== (filters.who === 'pedestrian')) continue
    if (filters.place && !inPlace(file, localities, filters.place, i)) continue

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
    if (localities) add(cities[localities.locality[i]])
    const matches = filters.severity === 'accidents' || severity === filters.severity
    if (matches) matching.push(i)
  }
  const points = matching.filter((i) => file.flags[i] & EXACT) // for the heat map
  return { regions, junctions, cities, roads, total, matching, points }
}
