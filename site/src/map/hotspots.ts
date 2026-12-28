import type { FeatureCollection, Point } from 'geojson'
import type { AccidentFile } from './accidents'

// MapLibre's heat map has no "strongest spot" setting: the color depends on how many points overlap, which
// changes with the zoom and the filters. So the strongest spot is worked out here for the current zoom, and
// the scale is set to end exactly there. Accidents are first grouped into small cells, because MapLibre
// skips points that add very little, and with thousands of accidents that would be all of them.
const GAUSS = 0.3989422804014327 // MapLibre's kernel: GAUSS * exp(-0.5 * (3 * distance / radius)²)
const CELLS = 6 // grid cells per radius
const CANDIDATES = 300 // only the fullest cells can be the strongest spot

export interface Hotspots {
  radius: number // pixels
  intensity: number
  points: FeatureCollection<Point, { count: number }>
}

export function findHotspots(file: AccidentFile, accidents: number[], zoom: number, smallest: number): Hotspots {
  // From `smallest` pixels for the whole country to 60 for a street.
  const radius = smallest * Math.pow(60 / smallest, (zoom - 6) / 10)
  const scale = (512 * 2 ** zoom * CELLS) / radius
  const width = Math.ceil(scale) + 1

  const cells = new Map<number, { count: number; longitude: number; latitude: number; x: number; y: number }>()
  for (const i of accidents) {
    const longitude = file.longitude[i] / 1e5
    const latitude = file.latitude[i] / 1e5
    // Position on the web map, in cells.
    const sin = Math.sin(latitude * (Math.PI / 180))
    const x = (longitude / 360 + 0.5) * scale
    const y = (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale
    const key = Math.floor(y) * width + Math.floor(x)
    const cell = cells.get(key) ?? { count: 0, longitude: 0, latitude: 0, x: 0, y: 0 }
    cell.count++
    cell.longitude += longitude
    cell.latitude += latitude
    cell.x += x
    cell.y += y
    cells.set(key, cell)
  }

  let strongest = 0
  for (const [key, spot] of [...cells].sort((a, b) => b[1].count - a[1].count).slice(0, CANDIDATES)) {
    let density = 0
    for (let dy = -CELLS; dy <= CELLS; dy++) {
      for (let dx = -CELLS; dx <= CELLS; dx++) {
        const cell = cells.get(key + dy * width + dx)
        if (!cell) continue
        // Between the middle points of the accidents in each cell, because that is where they are drawn.
        const distance = Math.hypot(cell.x / cell.count - spot.x / spot.count, cell.y / cell.count - spot.y / spot.count)
        density += cell.count * GAUSS * Math.exp(-0.5 * ((3 * distance) / CELLS) ** 2)
      }
    }
    strongest = Math.max(strongest, density)
  }

  return {
    radius,
    // At least three accidents in one spot for the darkest red: a single one is not a hot spot.
    intensity: 1 / Math.max(strongest, 3 * GAUSS),
    points: {
      type: 'FeatureCollection',
      features: [...cells.values()].map(({ count, longitude, latitude }) => ({
        type: 'Feature', properties: { count }, geometry: { type: 'Point', coordinates: [longitude / count, latitude / count] },
      })),
    },
  }
}
