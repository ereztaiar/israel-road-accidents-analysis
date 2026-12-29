import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { LngLatBounds, Map as MapLibre, MercatorCoordinate, NavigationControl, setWorkerUrl, type ExpressionSpecification, type GeoJSONSource, type MapMouseEvent } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { FeatureCollection, Geometry, LineString, MultiLineString, MultiPolygon, Point, Polygon } from 'geojson'
import type { ChartDataEntry } from '../data/chartData.generated'
import { InfoTip } from '../components/InfoTip'
import { sendEvent } from '../analytics'
import { ChartCard, formatNumber, type ColumnLabels } from '../charts/ChartCard'
import { categoricalPalette } from '../charts/chartTokens'
import { useChartTheme } from '../charts/useChartTheme'
import { applyFilters, empty, junctionPlaces, type AccidentFile, type Filters, type Localities, type Severity, type Who } from './accidents'
import { months, type Question } from './ask'
import { AskBox } from './AskBox'
import { FilterIcon, type FilterIconName } from './FilterIcon'
import { findHotspots } from './hotspots'
import { addLabels } from './labels'
import { addPointLinks } from './pointLinks'
import { wantsNoMotion } from '../components/Accessibility/settings'
import { severityMeaning, severityRule } from '../severity'
import { MapGuide } from './MapGuide'
import { MissingNote } from './MissingNote'
import { RoadSearch } from './RoadSearch'

// Vite moves the library, so it can't find its own worker file.
setWorkerUrl(workerUrl)

const ISRAEL = new LngLatBounds([34.2, 29.45], [35.95, 33.35])
const LIMITS = new LngLatBounds([32.2, 28.4], [38, 34.4])
// The filters beside the map: the panel, and the tab that is in the margin while they are closed.
const PANEL_WIDTH = 236 + 27
const PANEL_TIME = 1600
const PANEL_SPARE = 14 // the bounce takes the map a little past its full width
const ISRAEL_CENTER = new MercatorCoordinate(
  (MercatorCoordinate.fromLngLat(ISRAEL.getSouthWest()).x + MercatorCoordinate.fromLngLat(ISRAEL.getNorthEast()).x) / 2,
  (MercatorCoordinate.fromLngLat(ISRAEL.getSouthWest()).y + MercatorCoordinate.fromLngLat(ISRAEL.getNorthEast()).y) / 2,
).toLngLat()
const base = import.meta.env.BASE_URL

const severities: Severity[] = ['accidents', 'fatal', 'severe', 'light']
type View = 'heat' | 'hotspots' | 'regions'
const views: { value: View; label: string; icon: FilterIconName }[] = [
  { value: 'hotspots', label: 'מוקדי תאונות', icon: 'hotspots' },
  { value: 'heat', label: 'מפת חום', icon: 'heat' },
  { value: 'regions', label: 'מרחבי משטרה', icon: 'regions' },
]
const people: { value: Who; label: string; icon: FilterIconName }[] = [
  { value: 'all', label: 'כולם', icon: 'everyone' },
  { value: 'pedestrian', label: 'הולכי רגל', icon: 'pedestrian' },
  { value: 'vehicle', label: 'רכבים בלבד', icon: 'vehicle' },
]
const noFilters: Filters = { severity: 'accidents', who: 'all', year: null, month: null, road: null, place: null }

// The same poster colors as the page. `ramp` is one hue, from the land color to the strongest value. The canvas can't read CSS variables.
const palettes = {
  dark: {
    background: '#16282c', land: '#24403f', border: '#7d8f86', road: '#8d9a90', junction: '#de6660', route: '#c4b184', pin: '#16282c', ring: '#f4ede0', text: '#f4ede0', selected: '#f4ede0',
    ramp: ['#2b4d50', '#33707b', '#4fa3b2', '#97d0da', '#eafafd'],
  },
  light: {
    background: '#f4eee2', land: '#ded5c0', border: '#a4977a', road: '#9b8d6e', junction: '#c9504a', route: '#86734c', pin: '#fffdf8', ring: '#1f5f6b', text: '#1d3d44', selected: '#1d3d44',
    ramp: ['#d0d3c6', '#94b5b5', '#538a94', '#1f5f6b', '#0a3039'],
  },
}

/** The first two draw the same accidents: hot spots start to color at 5% of the busiest place, the heat map at 1.5%. */
const viewMeaning: Record<View, string> = {
  hotspots: 'מראה איפה היו הכי הרבה תאונות. ירוק הוא מעט, אדום כהה הוא הכי הרבה, ומקומות עם מעט מאוד תאונות לא נצבעים.',
  heat: 'מראה איפה היו תאונות, גם במקומות שבהם היו מעט. ככל שהצבע חזק יותר, היו שם יותר תאונות.',
  regions: 'מראה כמה תאונות היו בכל מרחב משטרתי. ככל שהצבע חזק יותר, היו בו יותר תאונות.',
}

const startView: View = 'hotspots'

// Green to dark red. The steps are closer together at the low end, so medium places also stand out.
const hotspotRamp: [density: number, color: string][] = [
  [0.05, '#2e9e4f'], [0.15, '#a6c93a'], [0.3, '#f7d038'], [0.5, '#f28c28'], [0.75, '#d62f1f'], [1, '#7a0012'],
]

// Where each color of the one-hue ramp starts, as a share of the busiest place. The low steps are close
// together, so quiet roads still show, and only the busiest place gets the darkest color.
const heatSteps = [0.015, 0.06, 0.2, 0.5, 1]

/** How many roads or junctions the lists show. */
const listLength = 30

/** Moves the map at once for those who don't want animations. */
const still = () => (wantsNoMotion() ? { animate: false } : {})

const buttonClass = 'inline-flex items-center gap-[7px] px-[12px] py-[5px] ticket-small text-[14px] cursor-pointer aria-pressed:bg-ig-red aria-pressed:text-[#fffaf0]'
const selectClass = 'ps-[34px] pe-[10px] py-[5px] ticket-small bg-ig-panel text-ig-text text-[14px]'

// On a phone the road search and the button for the whole country cover the top and the bottom of the map, so the country fits between them.
const roomForControls = (element: HTMLElement | null, width = element?.clientWidth ?? 1000) => {
  const room = width < 500 ? 58 : 12
  return { top: room, bottom: room, left: 12, right: 12 }
}

interface City {
  name: string
  population: number // 0 = only known from the accidents
  index: number // in Localities
  by_sea: boolean
}

const quantile = (values: number[], share: number) => [...values].sort((a, b) => a - b)[Math.floor((values.length - 1) * share)]

interface Hovered {
  title: string
  detail: string
  // Which numbers to show. Looked up when drawn, so they follow the filters.
  // For a road, `index` is its number.
  counts?: { of: 'regions' | 'junctions' | 'cities' | 'roads'; index: number }
}

// The numbers are for the whole road, so the region under the pointer isn't mentioned.
const roadDetails = (number: number): Hovered => ({
  title: `כביש ${number}`,
  detail: 'לכל אורך הכביש, בלי הקטעים שבתוך ערים',
  counts: { of: 'roads', index: number },
})

const regionDetails = (file: AccidentFile, index: number): Hovered => ({
  title: `מרחב ${file.regions[index][0]}`,
  detail: `מרחב משטרתי במחוז ${file.regions[index][1]}`,
  counts: { of: 'regions', index },
})

interface Chosen {
  icon: FilterIconName
  label: string
  color?: string
}

interface FilterRowProps {
  label: string
  /** What is on now, shown in the header. */
  chosen: Chosen[]
  /** Only the icons, for a row where many can be on. */
  iconsOnly?: boolean
  open: boolean
  onToggle: () => void
  children: ReactNode
}

const Chevron = ({ open }: { open: boolean }) => (
  <svg className={`flex-none w-[18px] h-[18px] ms-auto transition-transform ${open ? 'rotate-180' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.500" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 9l7 7 7-7" />
  </svg>
)

/**
 * An accordion of filters. On a phone they are stacked. On a wide screen the headers are side by side in a grid,
 * and the open one shows its buttons in the grid's second row.
 */
function FilterRow({ label, chosen, iconsOnly, open, onToggle, children }: FilterRowProps) {
  const id = useId()
  return (
    <div className=" border-[1.5px] border-ig-line">
      <button
        type="button"
        className={`flex w-full min-h-[46px] items-center gap-[8px] px-[12px] py-[6px] text-[14px] text-start cursor-pointer border-ig-line hover:bg-ig-bg ${open ? 'bg-ig-bg' : ''}`}
        aria-expanded={open}
        aria-controls={id}
        onClick={onToggle}
      >
        <span className="font-semibold min-w-0">{label}</span>
        <span className="flex flex-1 flex-wrap gap-[6px]">
          {chosen.map((item) => (
            <span
              key={item.icon}
              className="inline-flex items-center gap-[6px] h-[28px] px-[6px] border-[1.5px] border-ig-border text-[13px] whitespace-nowrap"
              style={item.color ? { borderColor: item.color, borderWidth: 2.5 } : undefined}
            >
              <FilterIcon name={item.icon} />
              <span className={iconsOnly ? 'sr-only' : ''}>{item.label}</span>
            </span>
          ))}
        </span>
        <Chevron open={open} />
      </button>
      <div
        id={id}
        role="group"
        aria-label={label}
        className={`flex-wrap items-center gap-[8px] px-[12px] pt-[4px] pb-[12px] bg-ig-bg border-ig-line ${open ? 'flex drop-in' : 'hidden'}`}
      >
        {children}
      </div>
    </div>
  )
}

interface ChoiceProps<T extends string> {
  /** With a color, the button gets a thick border in it, and is filled with it when chosen. */
  options: { value: T; label: string; icon: FilterIconName; color?: string; textOnColor?: string }[]
  value: T
  onChange: (value: T) => void
}

function Choice<T extends string>({ options, value, onChange }: ChoiceProps<T>) {
  return options.map((option) => (
    <button
      key={option.value}
      type="button"
      className={buttonClass}
      style={option.color ? { border: `3px solid ${option.color}`, ...(option.value === value && { background: option.color, color: option.textOnColor }) } : undefined}
      aria-pressed={option.value === value}
      onClick={() => onChange(option.value)}
    >
      <FilterIcon name={option.icon} />
      {option.label}
    </button>
  ))
}

function SelectWithIcon({ icon, children }: { icon: FilterIconName; children: ReactNode }) {
  return (
    <span className="relative inline-flex">
      <span className="absolute start-[10px] inset-y-0 flex items-center pointer-events-none"><FilterIcon name={icon} /></span>
      {children}
    </span>
  )
}

function rampStops(ramp: string[], from: number, to: number) {
  return ramp.flatMap((color, i) => [from + ((to - from) * i) / (ramp.length - 1), color])
}

interface AccidentMapProps {
  entry: ChartDataEntry
  labels: ColumnLabels
  /** All accidents, also the ones without a location, which the map can't count. */
  recorded: number
}

export function AccidentMap({ entry, labels, recorded }: AccidentMapProps) {
  const container = useRef<HTMLDivElement>(null)
  const filtersId = useId()
  const settling = useRef<ReturnType<typeof setTimeout>>(undefined)
  const mapRef = useRef<MapLibre | null>(null)
  const closePointLinks = useRef<(() => void) | null>(null)
  const theme = useChartTheme()
  const [file, setFile] = useState<AccidentFile | null>(null)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const [filters, setFilters] = useState<Filters>(noFilters)
  const [ranking, setRanking] = useState<'roads' | 'junctions' | 'regions'>('roads')
  const [view, setView] = useState<View>(startView)
  const [bigCities, setBigCities] = useState<FeatureCollection<Point, City> | null>(null)
  const [localities, setLocalities] = useState<Localities | null>(null)
  const [askKey, setAskKey] = useState(0) // a new key empties the question box
  const [routes, setRoutes] = useState<FeatureCollection<Geometry, { number: number }> | null>(null)
  const [showCities, setShowCities] = useState(true)
  const [showRoutes, setShowRoutes] = useState(true)
  const [showRoads, setShowRoads] = useState(false)
  const [showJunctions, setShowJunctions] = useState(false)
  const [pointLinks, setPointLinks] = useState(false) // a click on the map offers Google Maps and Street View
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [openRow, setOpenRow] = useState<string | null>(null) // one row at a time
  const [hovered, setHovered] = useState<Hovered | null>(null)

  const result = useMemo(() => (file ? applyFilters(file, localities, filters) : null), [file, localities, filters])
  const latest = useRef({ file, view, theme, localities, matching: result?.matching ?? [], pointLinks })
  latest.current = { file, view, theme, localities, matching: result?.matching ?? [], pointLinks }

  useEffect(() => {
    const load = (name: string) => fetch(`${base}${name}`).then((response) => response.json())
    load('map_accidents.json').then(setFile).catch(() => setFailed(true))
    // The map still works without these.
    load('map_cities.geojson').then(setBigCities).catch(console.error)
    load('map_localities.json').then(setLocalities).catch(console.error)
    load('map_routes.geojson').then(setRoutes).catch(console.error)
  }, [])

  // The big cities have an official location. The other localities are placed in the middle of their accidents.
  const cities = useMemo(() => {
    if (!bigCities || !file || !localities) return bigCities
    const official = new Set(bigCities.features.map(({ properties }) => properties.name))
    const positions = localities.names.map((): number[] => [])
    localities.locality.forEach((index, i) => { if (index >= 0) positions[index].push(i) })
    const features: typeof bigCities.features = bigCities.features.map((feature) => ({
      ...feature, properties: { ...feature.properties, index: localities.names.indexOf(feature.properties.name) },
    }))
    localities.names.forEach((name, index) => {
      if (official.has(name)) return
      features.push({
        type: 'Feature', properties: { name, population: 0, by_sea: false, index },
        geometry: { type: 'Point', coordinates: [quantile(positions[index].map((i) => file.longitude[i]), 0.5) / 1e5, quantile(positions[index].map((i) => file.latitude[i]), 0.5) / 1e5] },
      })
    })
    return { ...bigCities, features }
  }, [bigCities, file, localities])

  useEffect(() => {
    if (!container.current) return
    let map: MapLibre
    try {
      map = new MapLibre({
        container: container.current,
        bounds: ISRAEL,
        fitBoundsOptions: { padding: roomForControls(container.current) },
        maxBounds: LIMITS,
        maxZoom: 16,
        attributionControl: false,
        dragRotate: false,
        // The page scrolls past the map: zooming needs Ctrl, or two fingers on a phone.
        cooperativeGestures: true,
        locale: {
          'Map.Title': 'מפת התאונות',
          'CooperativeGesturesHandler.WindowsHelpText': 'להגדלת המפה: Ctrl וגלילה',
          'CooperativeGesturesHandler.MacHelpText': 'להגדלת המפה: ⌘ וגלילה',
          'CooperativeGesturesHandler.MobileHelpText': 'להזזת המפה: שתי אצבעות',
          'Popup.Close': 'סגירה',
          'NavigationControl.ZoomIn': 'הגדלה',
          'NavigationControl.ZoomOut': 'הקטנה',
        },
        style: {
          version: 8,
          sources: {
            regions: { type: 'geojson', data: `${base}map_regions.geojson`, promoteId: 'police_region' },
            roads: { type: 'geojson', data: `${base}map_roads.geojson` },
            routes: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
            cities: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
            spots: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
            junctions: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
          },
          layers: [
            // Colored from the start: these two are black until they get a color.
            { id: 'background', type: 'background', paint: { 'background-color': palettes[latest.current.theme].background } },
            { id: 'regions', type: 'fill', source: 'regions', paint: { 'fill-color': palettes[latest.current.theme].land } },
            { id: 'roads', type: 'line', source: 'roads', layout: { 'line-cap': 'round', 'line-join': 'round' } },
            { id: 'borders', type: 'line', source: 'regions' },
            { id: 'chosen-regions', type: 'line', source: 'regions', filter: ['==', ['get', 'police_region'], ''] },
            { id: 'selected-region', type: 'line', source: 'regions', filter: ['==', ['get', 'police_region'], ''] },
            { id: 'routes', type: 'line', source: 'routes', layout: { 'line-cap': 'round', 'line-join': 'round' } },
            { id: 'selected-road', type: 'line', source: 'roads', filter: ['==', ['get', 'number'], -1], layout: { 'line-cap': 'round', 'line-join': 'round' } },
            // Above the roads, so a chosen road doesn't cover its own busy places.
            { id: 'heat', type: 'heatmap', source: 'spots' },
            { id: 'junctions', type: 'circle', source: 'junctions' },
            { id: 'cities', type: 'circle', source: 'cities' },
            { id: 'route-numbers', type: 'symbol', source: 'routes', filter: ['>', ['get', 'number'], 0] },
            // On top, so a name wins over a road number where they meet.
            { id: 'city-names', type: 'symbol', source: 'cities' },
            { id: 'junction-numbers', type: 'symbol', source: 'junctions', filter: ['>', ['get', 'number'], 0] },
          ],
        },
      })
    } catch {
      setFailed(true) // no WebGL
      return
    }
    mapRef.current = map
    map.touchZoomRotate.disableRotation()
    map.addControl(new NavigationControl({ showCompass: false }), 'top-left')
    map.on('load', () => setReady(true))

    const describe = (event: MapMouseEvent) => {
      const { file, view } = latest.current
      if (!file) return
      const { x, y } = event.point
      // A few pixels around the pointer, so thin roads and small circles are easy to hit.
      const near = map.queryRenderedFeatures([[x - 4, y - 4], [x + 4, y + 4]], { layers: ['junctions', 'cities', 'city-names', 'routes', 'roads'] })
      const region = map.queryRenderedFeatures(event.point, { layers: ['regions'] })[0]
      const name = region ? String(region.properties.police_region) : ''
      // Where small circles overlap a big one, the junction with the most accidents.
      const [junction] = near.filter((feature) => feature.layer.id === 'junctions').sort((a, b) => a.properties.rank - b.properties.rank)
      const city = near.find((feature) => feature.layer.id.startsWith('cit'))
      const road = near.find((feature) => ['routes', 'roads'].includes(feature.layer.id) && feature.properties.number > 0)
      map.setFilter('selected-region', ['==', ['get', 'police_region'], view === 'regions' ? name : ''])
      const place = name ? `מרחב משטרתי ${name} · מחוז ${region.properties.police_district}` : ''
      if (junction) {
        const index = Number(junction.properties.index)
        setHovered({ title: file.junctions[index][0], detail: place, counts: { of: 'junctions', index } })
      } else if (city) {
        const { name, population, index } = city.properties as City
        setHovered({
          title: name,
          detail: population ? `${formatNumber(population)} תושבים` : 'המיקום משוער, לפי מיקומי התאונות',
          ...(index >= 0 && { counts: { of: 'cities', index } }),
        })
      } else if (road) {
        setHovered(roadDetails(Number(road.properties.number)))
      } else if (name) {
        setHovered(regionDetails(file, file.regions.findIndex(([r]) => r === name)))
      } else {
        setHovered(null)
      }
    }
    map.on('mousemove', describe)
    map.on('click', describe)
    closePointLinks.current = addPointLinks(map, () => latest.current)
    return () => {
      clearTimeout(settling.current)
      mapRef.current = null
      setReady(false)
      map.remove()
    }
  }, [])

  // What is drawn, and in which colors.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready || !file || !result) return
    const palette = palettes[theme]
    const visible = (on: boolean) => (on ? 'visible' : 'none')

    map.setPaintProperty('background', 'background-color', palette.background)
    const most = Math.max(1, ...result.regions.map((counts) => counts[filters.severity]))
    for (const [i, [name]] of file.regions.entries()) {
      map.setFeatureState({ source: 'regions', id: name }, { value: result.regions[i][filters.severity] / most })
    }
    map.setPaintProperty('regions', 'fill-color', view !== 'regions' ? palette.land : ['interpolate', ['linear'], ['coalesce', ['feature-state', 'value'], 0], ...rampStops(palette.ramp, 0, 1)] as ExpressionSpecification)
    map.setPaintProperty('borders', 'line-color', palette.border)
    map.setPaintProperty('borders', 'line-width', 0.8)
    map.setPaintProperty('selected-region', 'line-color', palette.selected)
    map.setPaintProperty('selected-region', 'line-width', 2)

    const chosen = filters.place?.regions.map((index) => file.regions[index][0]) ?? []
    map.setFilter('chosen-regions', ['in', ['get', 'police_region'], ['literal', chosen]])
    map.setPaintProperty('chosen-regions', 'line-color', palette.junction)
    map.setPaintProperty('chosen-regions', 'line-width', 2.5)

    map.setLayoutProperty('roads', 'visibility', visible(showRoads))
    map.setPaintProperty('roads', 'line-color', palette.road)
    map.setPaintProperty('roads', 'line-opacity', 0.75)
    // Main roads first; regional and local roads join in as the map is zoomed.
    map.setFilter('roads', ['any',
      ['in', ['get', 'road_class'], ['literal', ['מהירה', 'ראשית']]],
      ['all', ['==', ['get', 'road_class'], 'אזורית'], ['>=', ['zoom'], 8.5]],
      ['>=', ['zoom'], 10.5],
    ])
    map.setPaintProperty('roads', 'line-width', ['interpolate', ['linear'], ['zoom'], 6, 0.6, 10, 1.4, 14, 3])

    map.setFilter('selected-road', ['==', ['get', 'number'], filters.road ?? -1])
    map.setPaintProperty('selected-road', 'line-color', palette.junction)
    map.setPaintProperty('selected-road', 'line-width', ['interpolate', ['linear'], ['zoom'], 6, 2.5, 10, 4, 14, 7])
    map.setPaintProperty('selected-road', 'line-opacity', 0.8)

    map.setLayoutProperty('junctions', 'visibility', visible(showJunctions))
    map.setPaintProperty('junctions', 'circle-color', palette.junction)
    map.setPaintProperty('junctions', 'circle-opacity', 0.85)
    map.setPaintProperty('junctions', 'circle-stroke-color', palette.background)
    map.setPaintProperty('junctions', 'circle-stroke-width', 1)
    // The numbers of the list beside the map, because most city junctions have no name.
    map.setLayoutProperty('junction-numbers', 'visibility', visible(showJunctions && ranking === 'junctions'))
    // The busiest junctions first, and all of them once the map is close enough.
    map.setFilter('junctions', ['<', ['get', 'rank'], ['step', ['zoom'], 60, 8.5, 250, 10, 1000, 12, 100000]])
    map.setPaintProperty('junctions', 'circle-radius', ['interpolate', ['linear'], ['sqrt', ['get', 'share']], 0, 2.5, 1, 11])
  }, [ready, file, result, theme, view, showRoads, showJunctions, ranking, filters.severity, filters.road, filters.place])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready || !cities || !routes) return
    map.getSource<GeoJSONSource>('cities')?.setData(cities)
    map.getSource<GeoJSONSource>('routes')?.setData(routes)
  }, [ready, cities, routes])

  // The circles and lines don't wait for the font, only the names do.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready || !container.current || !cities || !routes) return
    const palette = palettes[theme]
    const family = getComputedStyle(container.current).fontFamily
    const colors = { text: palette.text, background: palette.background, border: palette.border }
    // Red, so they aren't taken for road numbers. The same as --ig-red.
    const numberColors = { text: '#fffaf0', background: theme === 'light' ? '#c0463f' : '#b8443f', border: '#fffaf0' }
    let cancelled = false

    const cityFont = `600 14px ${family}`
    const roadFont = `600 11px ${family}`
    // Drawing before the font has loaded would fix the labels in a fallback font.
    Promise.allSettled([document.fonts.load(cityFont, 'אב'), document.fonts.load(roadFont, '12')]).then(async () => {
      if (cancelled) return
      const isCancelled = () => cancelled
      await addLabels(map, `city-${theme}`, cities.features.map((city) => city.properties.name), cityFont, colors, false, isCancelled)
      if (cancelled) return
      await addLabels(map, `road-${theme}`, routes.features.map((road) => String(road.properties.number)), roadFont, colors, true, isCancelled)
      if (cancelled) return
      await addLabels(map, `junction-${theme}`, Array.from({ length: listLength }, (_, i) => String(i + 1)), roadFont, numberColors, true, isCancelled)
      if (cancelled) return
      map.setLayoutProperty('junction-numbers', 'icon-image', ['concat', `junction-${theme}-`, ['to-string', ['get', 'number']]])
      map.setLayoutProperty('city-names', 'icon-image', ['concat', `city-${theme}-`, ['get', 'name']])
      map.setLayoutProperty('route-numbers', 'icon-image', ['concat', `road-${theme}-`, ['to-string', ['get', 'number']]])
    })

    map.setPaintProperty('cities', 'circle-color', palette.pin)
    map.setPaintProperty('cities', 'circle-stroke-color', palette.ring)
    map.setPaintProperty('cities', 'circle-stroke-width', 2)
    map.setPaintProperty('cities', 'circle-radius', ['interpolate', ['linear'], ['zoom'], 6, 3.5, 11, 6])
    // Names that would overlap wait for a closer zoom. The bigger city gets its name first.
    map.setLayoutProperty('city-names', 'symbol-sort-key', ['-', 0, ['get', 'population']])
    map.setLayoutProperty('city-names', 'icon-anchor', ['case', ['get', 'by_sea'], 'right', 'left'])
    map.setLayoutProperty('city-names', 'icon-offset', ['case', ['get', 'by_sea'], ['literal', [-5, 0]], ['literal', [5, 0]]])
    map.setLayoutProperty('city-names', 'icon-padding', 0)
    map.setPaintProperty('routes', 'line-color', palette.route)
    map.setPaintProperty('routes', 'line-opacity', 0.85)
    map.setPaintProperty('routes', 'line-width', ['interpolate', ['linear'], ['zoom'], 6, 1.1, 10, 2.2, 14, 4])
    // From far, the busiest get their number first. From close all have one, and the busiest are drawn on top.
    map.setLayoutProperty('junction-numbers', 'symbol-sort-key', ['step', ['zoom'], ['get', 'number'], 12, ['-', 0, ['get', 'number']]])
    map.setLayoutProperty('junction-numbers', 'icon-padding', 0)
    map.setLayoutProperty('junction-numbers', 'icon-overlap', ['step', ['zoom'], 'never', 12, 'always'])
    map.setLayoutProperty('route-numbers', 'symbol-placement', 'line')
    map.setLayoutProperty('route-numbers', 'symbol-spacing', 160)
    map.setLayoutProperty('route-numbers', 'icon-rotation-alignment', 'viewport')
    map.setLayoutProperty('route-numbers', 'icon-padding', 6)
    return () => {
      cancelled = true
    }
  }, [ready, theme, cities, routes])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    const chosen = filters.place?.city ?? -1
    const isChosen: ExpressionSpecification = ['==', ['get', 'index'], chosen]
    for (const id of ['cities', 'city-names']) {
      map.setLayoutProperty(id, 'visibility', showCities || chosen >= 0 ? 'visible' : 'none')
      // Big cities always, the others when the map is close enough. Their index goes from most accidents to fewest.
      map.setFilter(id, !showCities ? isChosen : ['any', isChosen, ['>', ['get', 'population'], 0], ['<', ['get', 'index'], ['step', ['zoom'], 0, 9, 80, 10.5, 200, 12, 100000]]])
    }
    for (const id of ['routes', 'route-numbers']) map.setLayoutProperty(id, 'visibility', showRoutes ? 'visible' : 'none')
  }, [ready, showCities, showRoutes, filters.place])

  // Apart from the points below, so a new theme changes only the colors.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready || view === 'regions') return
    const { ramp } = palettes[theme]
    const colors = view === 'hotspots' ? hotspotRamp : heatSteps.map((density, i): [number, string] => [density, ramp[i]])
    const [first, start] = colors[0]
    // Fades in from the same color, or a ring would show around every spot.
    map.setPaintProperty('heat', 'heatmap-color', [
      'interpolate', ['linear'], ['heatmap-density'], 0, `${start}00`, first * 0.4, `${start}00`, ...colors.flat(),
    ] as ExpressionSpecification)
  }, [ready, theme, view])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready || !file || !result) return
    map.setLayoutProperty('heat', 'visibility', view === 'regions' ? 'none' : 'visible')
    if (view === 'regions') return
    map.setPaintProperty('heat', 'heatmap-opacity', 0.9)
    map.setPaintProperty('heat', 'heatmap-weight', ['get', 'count'])
    const update = () => {
      const { radius, intensity, points } = findHotspots(file, result.points, map.getZoom(), view === 'hotspots' ? 14 : 10)
      map.getSource<GeoJSONSource>('spots')?.setData(points)
      map.setPaintProperty('heat', 'heatmap-radius', radius)
      map.setPaintProperty('heat', 'heatmap-intensity', intensity)
    }
    update()
    map.on('zoomend', update)
    return () => {
      map.off('zoomend', update)
    }
  }, [ready, file, result, view])

  // The open links may be of an accident that the new filters leave out.
  useEffect(() => closePointLinks.current?.(), [pointLinks, result])

  const junctionPlace = useMemo(() => (file ? junctionPlaces(file, localities) : []), [file, localities])

  const topJunctions = useMemo(() => {
    if (!result) return []
    return result.junctions
      .map((counts, index) => ({ index, count: counts[filters.severity] }))
      .filter(({ count }) => count > 0)
      .sort((a, b) => b.count - a.count)
  }, [result, filters.severity])
  // One accident is not a pattern, so the list starts at two. When no junction has two,
  // it shows those with one, so that it doesn't look empty beside the circles on the map.
  const onlySingles = topJunctions[0]?.count === 1
  const listed = topJunctions.filter(({ count }) => count > 1 || onlySingles).slice(0, listLength)

  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready || !file || !result) return
    const collection = (features: FeatureCollection<Point>['features']): FeatureCollection<Point> => ({ type: 'FeatureCollection', features })
    const most = topJunctions[0]?.count ?? 1
    map.getSource<GeoJSONSource>('junctions')?.setData(collection(topJunctions.map(({ index, count }, rank) => ({
      type: 'Feature', properties: { index, rank, share: count / most, number: rank < listed.length ? rank + 1 : 0 },
      geometry: { type: 'Point', coordinates: [file.junctions[index][1], file.junctions[index][2]] },
    }))))
  }, [ready, file, result, topJunctions, listed.length])

  const years = file ? Array.from({ length: file.lastYear - file.firstYear + 1 }, (_, i) => file.firstYear + i) : []
  const mostInRegion = result ? Math.max(...result.regions.map((counts) => counts[filters.severity])) : 0
  const table = file && result
    ? {
        ...entry,
        columns: ['region', 'district', ...severities],
        data: file.regions
          .map(([region, district], i) => ({ region, district, ...result.regions[i] }))
          .sort((a, b) => b[filters.severity] - a[filters.severity]),
      }
    : entry

  // A road with no accidents in this filter isn't in the result.
  const shown = hovered?.counts && result && (result[hovered.counts.of][hovered.counts.index] ?? empty())
  // Starts at two accidents, like the list of junctions.
  const topRoads = useMemo(() => {
    if (!result) return []
    return Object.entries(result.roads)
      .map(([number, counts]) => ({ number: Number(number), count: counts[filters.severity] }))
      .filter(({ count }) => count > 1)
      .sort((a, b) => b.count - a.count || a.number - b.number)
      .slice(0, listLength)
  }, [result, filters.severity])
  // Every road that has accidents, also when the filters leave none of them.
  const roadOptions = useMemo(() => {
    if (!file || !result) return []
    return [...new Set([...file.road, ...file.road2])]
      .filter((number) => number > 0)
      .map((number) => ({ number, count: result.roads[number]?.[filters.severity] ?? 0 }))
      .sort((a, b) => b.count - a.count || a.number - b.number)
  }, [file, result, filters.severity])

  const topRegions = result
    ? result.regions
        .map((counts, index) => ({ index, count: counts[filters.severity] }))
        .filter(({ count }) => count > 0)
        .sort((a, b) => b.count - a.count)
    : []

  const extend = (bounds: LngLatBounds, coordinates: unknown[]) => {
    if (typeof coordinates[0] === 'number') bounds.extend(coordinates as [number, number])
    else for (const part of coordinates) extend(bounds, part as unknown[])
  }

  // Color the map by police region, and move to this one.
  const showRegion = (index: number) => {
    const map = mapRef.current
    if (!file || !map) return
    const name = file.regions[index][0]
    setView('regions')
    setHovered(regionDetails(file, index))
    map.setFilter('selected-region', ['==', ['get', 'police_region'], name])
    fitRegions([name])
  }

  const fitRegions = async (names: string[]) => {
    const map = mapRef.current
    const regions = (await map?.getSource<GeoJSONSource>('regions')?.getData()) as FeatureCollection<Polygon | MultiPolygon> | undefined
    const bounds = new LngLatBounds()
    for (const { properties, geometry } of regions?.features ?? []) {
      if (names.includes(properties?.police_region)) extend(bounds, geometry.coordinates)
    }
    if (!bounds.isEmpty()) map?.fitBounds(bounds, { padding: 40, ...still() })
  }

  const showCountry = () => mapRef.current?.fitBounds(ISRAEL, { padding: roomForControls(container.current), ...still() })

  // Changing the size of the map in every frame isn't smooth, because MapLibre draws it again only 20 times a second.
  // So during the movement the map keeps its full width behind the edge, and only the camera moves.
  const toggleFilters = () => {
    const open = !filtersOpen
    setFiltersOpen(open)
    const map = mapRef.current
    const element = container.current
    if (!map || !element || !window.matchMedia('(min-width: 1200px)').matches) return
    clearTimeout(settling.current)
    // The whole country gets the size that fits the new width. A closer view stays as it is.
    const bounds = map.getBounds()
    const whole = bounds.contains(ISRAEL.getSouthWest()) && bounds.contains(ISRAEL.getNorthEast())
    if (wantsNoMotion()) {
      settling.current = setTimeout(() => { map.resize(); if (whole) showCountry() }, 50)
      return
    }
    const frame = element.parentElement as HTMLElement
    const full = (frame.parentElement?.parentElement?.clientWidth ?? 0) - 4 // without the border
    const zoom = map.cameraForBounds(ISRAEL, { padding: roomForControls(element, open ? full - PANEL_WIDTH : full) })?.zoom
    const hidden = (right: number) => ({ top: 0, bottom: 0, left: 0, right })
    map.setMaxBounds(null) // the part behind the edge may be outside of them
    if (!element.style.width) {
      element.style.width = `${full + PANEL_SPARE}px`
      map.resize()
      map.jumpTo({ padding: hidden(PANEL_SPARE + (open ? 0 : PANEL_WIDTH)) })
      map.redraw()
    }
    // The camera follows the real edge of the map, so the two stay together through the bounce.
    const from = map.getPadding().right ?? 0
    const to = PANEL_SPARE + (open ? PANEL_WIDTH : 0)
    const easing = (time: number) => (time === 1 || from === to ? 1 : (full + PANEL_SPARE - frame.clientWidth - from) / (to - from))
    map.easeTo({ ...(whole ? { center: ISRAEL_CENTER, zoom } : {}), padding: hidden(to), duration: PANEL_TIME, easing })
    settling.current = setTimeout(() => {
      element.style.width = ''
      map.resize()
      map.jumpTo({ padding: hidden(0) })
      map.setMaxBounds(LIMITS)
      map.redraw()
    }, PANEL_TIME + 40)
  }

  // Everything as it was when the page opened.
  const reset = () => {
    setFilters(noFilters)
    setAskKey(askKey + 1)
    setView(startView)
    setRanking('roads')
    setShowCities(true)
    setShowRoutes(true)
    setShowRoads(false)
    setShowJunctions(false)
    setPointLinks(false)
    setHovered(null)
    mapRef.current?.setFilter('selected-region', ['==', ['get', 'police_region'], ''])
    showCountry()
  }

  // Undo what a question did to the map. The view and the layers stay.
  const clearQuestion = () => {
    setFilters(noFilters)
    setHovered(null)
    showCountry()
  }

  // Show only one road, and move the map to it. null = all roads again.
  const chooseRoad = async (number: number | null, others = filters) => {
    setFilters({ ...others, road: number })
    if (number === null) return
    setHovered(roadDetails(number))
    const roads = (await mapRef.current?.getSource<GeoJSONSource>('roads')?.getData()) as FeatureCollection<LineString | MultiLineString> | undefined
    const bounds = new LngLatBounds()
    for (const { properties, geometry } of roads?.features ?? []) {
      if (properties?.number !== number) continue
      const lines = geometry.type === 'LineString' ? [geometry.coordinates] : geometry.coordinates
      for (const [longitude, latitude] of lines.flat()) bounds.extend([longitude, latitude])
    }
    // A few road numbers in the accidents aren't in the road file.
    if (!bounds.isEmpty()) mapRef.current?.fitBounds(bounds, { padding: 40, maxZoom: 13, ...still() })
  }

  // By the visitor's own click, not by a question.
  const pickRoad = (number: number | null, selected_from: 'list' | 'search') => {
    chooseRoad(number)
    if (number !== null) sendEvent('map_select', { place_type: 'road', place_name: String(number), selected_from })
  }

  // The list and the map together, so the numbers can be found on both.
  const listJunctions = () => {
    setRanking('junctions')
    setShowJunctions(true)
  }

  // Show the question on the map.
  const showQuestion = ({ topic, severity, who, year, month, road, place }: Question) => {
    if (topic === 'road') setRanking('roads')
    if (topic === 'region' || topic === 'district') setRanking('regions')
    // Accidents inside cities have no road number.
    if (topic === 'junction' || (topic === 'count' && place?.kind === 'city')) listJunctions()
    setHovered(null)
    chooseRoad(road, { severity, who, year, month, road, place })
    if (road !== null) return
    if (!place) showCountry()
    else if (place.city === null) fitRegions(place.regions.map((index) => file?.regions[index][0] ?? ''))
    else if (file && localities) {
      // Without the farthest accidents, which can be recorded in the wrong place.
      const inCity = localities.locality.flatMap((index, i) => (index === place.city ? [i] : []))
      const [longitudes, latitudes] = [inCity.map((i) => file.longitude[i] / 1e5), inCity.map((i) => file.latitude[i] / 1e5)]
      mapRef.current?.fitBounds(
        [[quantile(longitudes, 0.03), quantile(latitudes, 0.03)], [quantile(longitudes, 0.97), quantile(latitudes, 0.97)]],
        { padding: 60, maxZoom: 13.5, ...still() },
      )
    }
  }

  const legend = view === 'hotspots'
    ? hotspotRamp.map(([density, color]) => `${color} ${density * 100}%`).join(',')
    : palettes[theme].ramp.join(',')

  // The same colors as in the yearly charts. "All" is neutral, so it isn't taken for one of the three.
  const [red, teal, sand] = categoricalPalette[theme]
  const severityColors: Record<Severity, { color: string; textOnColor: string }> = {
    accidents: { color: 'var(--ig-text)', textOnColor: 'var(--ig-bg)' },
    fatal: { color: red, textOnColor: theme === 'light' ? '#fffaf0' : '#16282c' },
    severe: { color: teal, textOnColor: theme === 'light' ? '#fffaf0' : '#16282c' },
    light: { color: sand, textOnColor: '#16282c' },
  }

  const layers: { label: string; icon: FilterIconName; on: boolean; set: (on: boolean) => void }[] = [
    { label: 'ערים', icon: 'cities', on: showCities, set: setShowCities },
    { label: 'כבישים בין הערים', icon: 'routes', on: showRoutes, set: setShowRoutes },
    { label: 'כל הכבישים', icon: 'roads', on: showRoads, set: setShowRoads },
    { label: 'צמתים', icon: 'junctions', on: showJunctions, set: setShowJunctions },
  ]

  const severityOptions = severities.map((value) => ({ value, icon: value, label: value === 'accidents' ? 'כל התאונות' : labels[value], ...severityColors[value] }))
  const chosenTime: Chosen[] = [
    { icon: 'year', label: filters.year ? String(filters.year) : 'כל השנים' },
    ...(filters.month ? [{ icon: 'month' as const, label: months[filters.month - 1] }] : []),
  ]
  // What differs from the start, in the corner of the map. A click removes it.
  const changed: (Chosen & { remove: () => void })[] = [
    ...views.filter(({ value }) => value === view && value !== startView).map((item) => ({ ...item, remove: () => filter('view', startView) })),
    ...people.filter(({ value }) => value === filters.who && value !== 'all').map((item) => ({ ...item, remove: () => filter('who', 'all') })),
    ...severityOptions.filter(({ value }) => value === filters.severity && value !== 'accidents').map((item) => ({ ...item, remove: () => filter('severity', 'accidents') })),
    ...(filters.year ? [{ icon: 'year' as const, label: String(filters.year), remove: () => filter('year', null) }] : []),
    ...(filters.month ? [{ icon: 'month' as const, label: months[filters.month - 1], remove: () => filter('month', null) }] : []),
    ...(filters.road !== null ? [{ icon: 'roads' as const, label: `כביש ${filters.road}`, remove: () => setFilters({ ...filters, road: null }) }] : []),
    ...(filters.place ? [{ icon: filters.place.kind === 'city' ? 'cities' as const : 'regions' as const, label: filters.place.name, remove: () => setFilters({ ...filters, place: null }) }] : []),
  ]
  const row = (label: string, chosen: Chosen[]) => ({
    label, chosen, open: openRow === label, onToggle: () => setOpenRow(openRow === label ? null : label),
  })

  // For the buttons and lists of filters. A question also changes the filters, and must not be counted here.
  const filter = (name: 'view' | 'who' | 'severity' | 'year' | 'month', value: string | number | null) => {
    if (value === (name === 'view' ? view : filters[name])) return
    if (name === 'view') setView(value as View)
    else setFilters({ ...filters, [name]: value })
    sendEvent('map_filter', { filter_name: name, filter_value: String(value ?? 'all') })
  }

  const flyTo = (index: number) => {
    if (!file) return
    const [name, longitude, latitude] = file.junctions[index]
    setShowJunctions(true)
    setHovered({ title: name, detail: junctionPlace[index], counts: { of: 'junctions', index } })
    mapRef.current?.flyTo({ center: [longitude, latitude], zoom: 13, ...still() })
  }

  return (
    <ChartCard entry={table} labels={labels} className="min-[1200px]:pr-[38px]">{/* room for the tab beside the map */}
      <div dir="rtl">
        <div className="flex flex-wrap items-start gap-[8px] mb-[12px]">
          <AskBox key={askKey} file={file} localities={localities} onAnswer={showQuestion} onClear={clearQuestion} />
          {/* Where the window is too narrow for the tab beside the map. */}
          <button
            type="button"
            className="min-[1200px]:hidden flex flex-[1_1_150px] ig-mobile:flex-none min-h-[46px] items-center gap-[8px] px-[12px] text-[15px] font-semibold text-start whitespace-nowrap cursor-pointer border-[1.5px] border-ig-line bg-ig-bg"
            aria-expanded={filtersOpen}
            aria-controls={filtersId}
            onClick={toggleFilters}
          >
            סינון ותצוגה
            <Chevron open={filtersOpen} />
          </button>
          <MapGuide />
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)_280px] grid-rows-[auto_1fr] gap-x-[28px] gap-y-[18px] max-ig-mobile:grid-cols-1 max-ig-mobile:grid-rows-none max-ig-mobile:gap-y-[28px]">
          {failed ? (
            <p>המפה לא נטענה. המספרים מופיעים בטבלה.</p>
          ) : (
            <div>
              <div className="flex max-[1199.98px]:block">
                {/* Beside the map it slides open, and the map gets narrower. Otherwise it opens above the map. */}
                <div id={filtersId} inert={!filtersOpen} className={`min-[1200px]:flex-none min-[1200px]:h-[680px] min-[1200px]:overflow-x-hidden min-[1200px]:overflow-y-auto min-[1200px]:transition-[width] duration-1600 ease-out-elastic motion-reduce:transition-none ${filtersOpen ? 'min-[1200px]:w-[236px]' : 'min-[1200px]:w-0 max-[1199.98px]:hidden'}`}>
                  <div className="filter-boxes grid gap-[8px] min-[1200px]:w-[228px] max-[1199.98px]:mb-[12px]">
                <FilterRow {...row('תצוגה', views.filter(({ value }) => value === view))}>
                  <Choice value={view} onChange={(value) => filter('view', value)} options={views} />
                  <p className="basis-full text-[13px] leading-[1.5] text-ig-text-muted m-0">{viewMeaning[view]}</p>
                </FilterRow>
                <FilterRow {...row('מעורבים', people.filter(({ value }) => value === filters.who))}>
                  <Choice value={filters.who} onChange={(who) => filter('who', who)} options={people} />
                </FilterRow>
                <FilterRow {...row('חומרה', severityOptions.filter(({ value }) => value === filters.severity))}>
                  <Choice value={filters.severity} onChange={(severity) => filter('severity', severity)} options={severityOptions} />
                  <p className="basis-full text-[13px] leading-[1.5] text-ig-text-muted m-0">{filters.severity === 'accidents' ? severityRule : severityMeaning[filters.severity]}</p>
                </FilterRow>
                <FilterRow {...row('מתי', chosenTime)}>
                  <SelectWithIcon icon="year">
                  <select aria-label="שנה" className={selectClass} value={filters.year ?? ''} onChange={(event) => filter('year', event.target.value ? Number(event.target.value) : null)}>
                    <option value="">כל השנים</option>
                    {years.map((year) => <option key={year} value={year}>{year}</option>)}
                  </select>
                  </SelectWithIcon>
                  <SelectWithIcon icon="month">
                  <select aria-label="חודש" className={selectClass} value={filters.month ?? ''} onChange={(event) => filter('month', event.target.value ? Number(event.target.value) : null)}>
                    <option value="">כל החודשים</option>
                    {months.map((month, i) => <option key={month} value={i + 1}>{month}</option>)}
                  </select>
                  </SelectWithIcon>
                </FilterRow>
                <FilterRow {...row('על המפה', layers.filter(({ on }) => on))} iconsOnly>
                  {layers.map(({ label, icon, on, set }) => (
                    <label key={label} className="flex items-center gap-[6px] text-[14px] cursor-pointer me-[8px]">
                      <input type="checkbox" checked={on} onChange={(event) => { set(event.target.checked); sendEvent('map_filter', { filter_name: `layer_${icon}`, filter_value: event.target.checked ? 'on' : 'off' }) }} />
                      <FilterIcon name={icon} />
                      {label}
                    </label>
                  ))}
                </FilterRow>
                  </div>
                </div>
                {/* Closed, it is in the margin of the card, so the map keeps its full width. */}
                <button
                  type="button"
                  className={`max-[1199.98px]:hidden flex-none self-start flex items-center gap-[8px] w-[27px] h-[156px] mt-[24px] justify-center [writing-mode:vertical-rl] rounded-r-[10px] bg-ig-line text-ig-panel text-[15px] font-semibold whitespace-nowrap cursor-pointer transition-[margin] duration-1600 ease-out-elastic motion-reduce:transition-none ${filtersOpen ? '' : 'mr-[-27px]'}`}
                  aria-expanded={filtersOpen}
                  aria-controls={filtersId}
                  onClick={toggleFilters}
                >
                  <FilterIcon name="filters" />
                  סינון ותצוגה
                </button>
              <div className="relative flex-1 min-w-0">
                <div dir="ltr" className="overflow-hidden border-2 border-ig-line">
                  <div ref={container} className="h-[676px] max-ig-mobile:h-[496px]" />
                </div>
                <div className="absolute z-10 top-[10px] start-[10px]">
                  <RoadSearch options={roadOptions} value={filters.road} onChange={(number) => pickRoad(number, 'search')} />
                </div>
                <button type="button" className={`${buttonClass} absolute! z-10 bottom-[10px] start-[10px] bg-ig-panel`} onClick={showCountry}>
                  <FilterIcon name="country" />
                  חזרה לכל הארץ
                </button>
                {changed.length > 0 && (
                  <div role="group" aria-label="הסינון שנבחר" className="absolute z-10 bottom-[10px] end-[10px] max-w-[calc(100%-172px)] flex flex-wrap-reverse justify-end gap-[6px]">
                    {changed.map(({ icon, label, color, remove }) => (
                      <button key={icon} type="button" className="inline-flex items-center gap-[6px] min-h-[32px] max-w-full px-[8px] border-[1.5px] border-ig-line bg-ig-panel text-[13px] cursor-pointer drop-in" style={color ? { borderColor: color, borderWidth: 2.5 } : undefined} aria-label={`הסרת הסינון: ${label}`} title={`הסרת הסינון: ${label}`} onClick={remove}>
                        <FilterIcon name={icon} />
                        <span className="truncate">{label}</span>
                        <span className="text-ig-amber-text" aria-hidden="true">✕</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              </div>
              <div className="flex flex-wrap items-center gap-[8px] mt-[12px]">
                <button type="button" className={buttonClass} aria-pressed={pointLinks} onClick={() => setPointLinks(!pointLinks)}>
                  <FilterIcon name="pin" />
                  Google Maps ו-Street View
                </button>
                <button type="button" className={`${buttonClass} bg-ig-line text-ig-panel font-semibold`} onClick={reset}>
                  <FilterIcon name="reset" />
                  איפוס הכול
                </button>
                {/* Its place is kept on a phone, so the button doesn't move what is below it. */}
                <p className="m-0 text-[14px] text-ig-text-muted max-ig-mobile:min-h-[52px]" role="status">{pointLinks && 'לחצו על המפה, והקישורים ייפתחו ליד התאונה הקרובה ביותר.'}</p>
              </div>
            </div>
          )}
          {/* Beside both the map and the note below it. */}
          <div className="text-[15px] ig-mobile:row-span-2">
            <div className="text-[14px] text-ig-text-muted">בסינון הנוכחי</div>
            <div className="relative flex items-center gap-[4px]">
              <span className="font-poster text-[34px] leading-[1.3] text-ig-line">{formatNumber(result?.total[filters.severity])}</span>
              {file && (
                <InfoTip
                  label="למה המספר שונה מזה שבגרפים?"
                  text={`במפה נספרות ${formatNumber(file.month.length)} מתוך ${formatNumber(recorded)} תאונות. ל-${formatNumber(recorded - file.month.length - file.misplaced)} תאונות אין מיקום בקובץ, ול-${formatNumber(file.misplaced)} נרשם מיקום רחוק מאוד מהעיר שלהן, למשל תאונות באילת שנרשמו ליד יהוד. לכן המספרים כאן נמוכים מעט מאלה שבראש העמוד ובגרפים.`}
                />
              )}
            </div>
            <div className="text-[14px] text-ig-text-muted">{labels.accidents}{filters.severity === 'accidents' ? '' : ` ${labels[filters.severity]}`}{filters.road === null ? '' : ` בכביש ${filters.road}`}{filters.place && ` · ${filters.place.name}`}</div>

            {/* Fixed height, so the list below stays put while the pointer moves over the map. */}
            <div className="h-[192px] overflow-hidden mt-[18px] pt-[14px] border-t border-ig-border" aria-live="polite">
              {hovered ? (
                <>
                  <div className="text-[18px] font-semibold truncate">{hovered.title}</div>
                  <div className="text-[13px] text-ig-text-muted truncate mb-[6px]">{hovered.detail}</div>
                  {shown && severities.map((item) => (
                    <div key={item} className="flex justify-between">
                      <span>{labels[item]}</span>
                      <span className="font-semibold">{formatNumber(shown[item])}</span>
                    </div>
                  ))}
                </>
              ) : (
                <p className="text-[14px] text-ig-text-muted m-0">הצביעו על מרחב משטרתי, עיר, כביש או צומת כדי לראות פרטים.</p>
              )}
            </div>

            <div className="mt-[14px] pt-[14px] border-t border-ig-border">
              <div className="font-semibold mb-[8px]">הכי הרבה תאונות</div>
              {/* One row: the note below the list says these are police regions. */}
              <div className="grid grid-cols-3 gap-[6px] mb-[8px]" role="group" aria-label="הכי הרבה תאונות">
                {([['roads', 'כבישים'], ['junctions', 'צמתים'], ['regions', 'מרחבים']] as const).map(([value, label]) => (
                  <button key={value} type="button" className={`${buttonClass} justify-center px-[4px]! whitespace-nowrap`} title={value === 'regions' ? 'מרחבי משטרה' : undefined} aria-pressed={ranking === value} onClick={() => (value === 'junctions' ? listJunctions() : setRanking(value))}><FilterIcon name={value} />{label}</button>
                ))}
              </div>
              {/* Fixed height with scrolling, so the filters don't move the page. */}
              <ol className="m-0 p-0 pe-[6px] list-none h-[196px] overflow-y-auto" tabIndex={0} aria-label={{ roads: 'כבישים', junctions: 'צמתים', regions: 'מרחבי משטרה' }[ranking]}>
                {ranking === 'roads'
                  ? topRoads.map(({ number, count }) => (
                      <li key={number}>
                        <button
                          type="button"
                          className="w-full flex justify-between gap-[10px] py-[3px] cursor-pointer text-start hover:underline aria-pressed:text-ig-amber-text"
                          aria-pressed={filters.road === number}
                          onClick={() => pickRoad(filters.road === number ? null : number, 'list')}
                        >
                          <span>כביש {number}</span>
                          <span className="font-semibold">{formatNumber(count)}</span>
                        </button>
                      </li>
                    ))
                  : ranking === 'regions' ? topRegions.map(({ index, count }) => (
                      <li key={index}>
                        <button type="button" className="w-full flex justify-between gap-[10px] py-[3px] cursor-pointer text-start hover:underline" onClick={() => { showRegion(index); if (file) sendEvent('map_select', { place_type: 'region', place_name: file.regions[index][0], selected_from: 'list' }) }}>
                          <span>{file?.regions[index][0]}</span>
                          <span className="font-semibold">{formatNumber(count)}</span>
                        </button>
                      </li>
                    ))
                  : listed.map(({ index, count }, rank) => (
                      <li key={index}>
                        <button type="button" className="w-full flex justify-between gap-[10px] py-[3px] cursor-pointer text-start hover:underline" onClick={() => { flyTo(index); if (file) sendEvent('map_select', { place_type: 'junction', place_name: file.junctions[index][0], selected_from: 'list' }) }}>
                          <span>
                            <span className="inline-block min-w-[24px] me-[8px] px-[4px] bg-ig-red text-[#fffaf0] rounded-[4px] text-center text-[12px] font-semibold leading-[1.5]">{rank + 1}</span>
                            {file?.junctions[index][0]} <span className="text-[13px] text-ig-text-muted">{junctionPlace[index]}</span>
                          </span>
                          <span className="font-semibold">{formatNumber(count)}</span>
                        </button>
                      </li>
                    ))}
                {ranking !== 'regions' && (ranking === 'roads' ? topRoads : listed).length === 0 && (
                  <li className="text-[14px] text-ig-text-muted">{ranking === 'roads' ? 'אין כביש עם יותר מתאונה אחת בסינון הזה.' : 'אין תאונות בצמתים בסינון הזה.'}</li>
                )}
              </ol>
              <p className="text-[13px] text-ig-text-muted mt-[8px] mb-0 min-h-[78px]">
                {{
                  roads: 'רק תאונות מחוץ לערים. כבישים ארוכים ועמוסים יופיעו ראשונים.',
                  junctions: onlySingles ? `אין צומת עם יותר מתאונה אחת בסינון הזה, ולכן מוצגים ${topJunctions.length > listLength ? `${listLength} מתוך ${formatNumber(topJunctions.length)} ` : ''}צמתים עם תאונה אחת. המספר מופיע גם על המפה.` : 'צומת מקבל שם רשמי אם יש צומת עם שם עד 100 מטר ממנו. לרוב הצמתים בערים אין שם. המספר מופיע גם על המפה.',
                  regions: 'החלוקה היא לפי מרחבים של משטרת ישראל, לא לפי ערים או נפות.',
                }[ranking]}
              </p>
            </div>

            <div dir="ltr" className="flex items-center gap-[8px] mt-[18px] text-[12px] text-ig-text-muted">
              <span>{view === 'regions' ? 0 : 'מעט'}</span>
              <span className="h-[10px] flex-1" style={{ background: `linear-gradient(to right, ${legend})` }} />
              <span>{view === 'regions' ? formatNumber(mostInRegion) : 'הרבה'}</span>
            </div>
            {view !== 'regions' && (
              <p className="text-[13px] text-ig-text-muted mt-[10px] mb-0">
                {view === 'hotspots' ? 'אדום כהה' : 'הצבע החזק ביותר'}: המקום עם הריכוז הגבוה ביותר בסינון הנוכחי.{' '}
                המפה כוללת רק תאונות שמיקומן המדויק ידוע ({formatNumber(result?.points.length)}). הצבעים יחסיים לסינון ולהגדלה.
              </p>
            )}
          </div>
          {file && localities && <MissingNote list={localities.misplaced} shown={file.month.length} recorded={recorded} className="self-start ig-mobile:col-start-1 ig-mobile:row-start-2" />}
        </div>
      </div>
    </ChartCard>
  )
}
