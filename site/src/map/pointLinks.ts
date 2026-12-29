import { Popup, type Map as MapLibre, type MapMouseEvent, type PointLike } from 'maplibre-gl'
import { formatNumber } from '../charts/ChartCard'
import { EXACT, SEVERITY, type AccidentFile, type Localities } from './accidents'

interface MapData {
  file: AccidentFile | null
  localities: Localities | null
  /** Positions of the accidents that the filters leave. */
  matching: number[]
}

/** How far from the pointer an accident can be, in pixels. */
const reach = 40

// Google's official links. They need no key: developers.google.com/maps/documentation/urls
const googleMaps = (place: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`
const streetView = (place: string) => `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${encodeURIComponent(place)}`

function element<Tag extends keyof HTMLElementTagNameMap>(tag: Tag, text: string, className = '') {
  const made = document.createElement(tag)
  made.textContent = text
  made.className = className
  return made
}

/** The accident nearest to a place on the screen, and all those recorded at the same spot. */
function spotAt(map: MapLibre, { file, matching }: MapData, x: number, y: number) {
  if (!file) return null
  const [west, north] = map.unproject([x - reach, y - reach] as PointLike).toArray()
  const [east, south] = map.unproject([x + reach, y + reach] as PointLike).toArray()
  let nearest = -1
  let shortest = reach
  for (const i of matching) {
    const [longitude, latitude] = [file.longitude[i] / 1e5, file.latitude[i] / 1e5]
    if (longitude < west || longitude > east || latitude < south || latitude > north) continue
    const point = map.project([longitude, latitude])
    const distance = Math.hypot(point.x - x, point.y - y)
    if (distance < shortest) [nearest, shortest] = [i, distance]
  }
  if (nearest < 0) return null
  return matching.filter((i) => file.longitude[i] === file.longitude[nearest] && file.latitude[i] === file.latitude[nearest])
}

function describe({ file, localities }: MapData, spot: number[], place: string) {
  const [first] = spot
  const box = document.createElement('div')
  box.dir = 'rtl'
  const where = localities?.names[localities.locality[first]] ?? (file!.road[first] ? `כביש ${file!.road[first]}` : '')
  box.append(element('div', spot.length === 1 ? 'תאונה אחת בנקודה הזו' : `${formatNumber(spot.length)} תאונות בנקודה הזו`, 'text-[16px] font-semibold pe-[24px]'))
  const count = (severity: string) => spot.filter((i) => SEVERITY[file!.flags[i] & 3] === severity).length
  const details = [where, count('fatal') && `קטלניות: ${count('fatal')}`, count('severe') && `קשות: ${count('severe')}`, count('light') && `קלות: ${count('light')}`]
  box.append(element('div', details.filter(Boolean).join(' · '), 'text-[13px] text-ig-text-muted'))
  if (!spot.some((i) => file!.flags[i] & EXACT)) box.append(element('div', 'המיקום משוער: אמצע הרחוב, קטע הכביש או היישוב.', 'text-[13px] text-ig-amber-text'))
  const links = element('div', '', 'flex gap-[8px] mt-[8px]')
  for (const [label, href] of [['Google Maps', googleMaps(place)], ['Street View', streetView(place)]]) {
    const link = element('a', label, 'inline-flex items-center min-h-[36px] px-[12px] ticket-small text-[14px] text-ig-mono-accent underline')
    link.href = href
    link.target = '_blank'
    link.rel = 'noopener noreferrer'
    link.setAttribute('aria-label', `${label} (נפתח בלשונית חדשה)`)
    links.append(link)
  }
  box.append(links)
  return box
}

/** A hidden feature: it is on only when the address has ?maps, as in https://…/?maps or http://localhost:5174/?maps */
const switchedOn = () => new URLSearchParams(window.location.search).has('maps')

/** A click or a tap on the map opens links to Google Maps and Street View at the nearest accident. */
export function addPointLinks(map: MapLibre, data: () => MapData) {
  if (!switchedOn()) return
  const popup = new Popup({ closeOnClick: false, maxWidth: '290px', className: 'point-links' })
  map.on('click', ({ point }: MapMouseEvent) => {
    popup.remove()
    const spot = spotAt(map, data(), point.x, point.y)
    const { file } = data()
    if (!spot || !file) return
    const [longitude, latitude] = [file.longitude[spot[0]] / 1e5, file.latitude[spot[0]] / 1e5]
    popup.setLngLat([longitude, latitude]).setDOMContent(describe(data(), spot, `${latitude},${longitude}`)).addTo(map)
  })
}
