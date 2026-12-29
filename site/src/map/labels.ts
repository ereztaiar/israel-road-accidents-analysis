import type { Map as MapLibre } from 'maplibre-gl'

// MapLibre needs font files for its own text and draws Hebrew backwards without a plugin,
// so the names and road numbers are drawn as small images instead.
const SCALE = 2

export interface LabelColors {
  text: string
  background: string
  border: string
}

function drawLabel(context: CanvasRenderingContext2D, text: string, font: string, colors: LabelColors, framed: boolean) {
  const { canvas } = context
  context.font = font
  const [padX, height] = framed ? [5, 17] : [4, 20]
  const width = Math.ceil(context.measureText(text).width) + padX * 2
  canvas.width = width * SCALE
  canvas.height = height * SCALE
  context.scale(SCALE, SCALE)
  context.font = font // resizing the canvas resets it
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  if (framed) {
    context.fillStyle = colors.background
    context.strokeStyle = colors.border
    context.beginPath()
    context.roundRect(0.5, 0.5, width - 1, height - 1, 4)
    context.fill()
    context.stroke()
  } else {
    // An outline in the map's color keeps the name readable over the heat map.
    context.strokeStyle = colors.background
    context.lineWidth = 4
    context.lineJoin = 'round'
    context.strokeText(text, width / 2, height / 2 + 1)
  }
  context.fillStyle = colors.text
  context.fillText(text, width / 2, height / 2 + 1)
  return context.getImageData(0, 0, canvas.width, canvas.height)
}

/** Add the images `<prefix>-<text>` to the map. Existing ones are kept. Pauses now and then, so the page stays responsive. */
export async function addLabels(map: MapLibre, prefix: string, texts: string[], font: string, colors: LabelColors, framed: boolean, cancelled: () => boolean) {
  // Hundreds of labels are read back, one by one. Without this option each one waits for the graphics card.
  const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  if (!context) return
  let started = performance.now()
  for (const text of texts) {
    const id = `${prefix}-${text}`
    if (map.hasImage(id)) continue
    map.addImage(id, drawLabel(context, text, font, colors, framed), { pixelRatio: SCALE })
    if (performance.now() - started > 30) {
      await new Promise((resolve) => setTimeout(resolve))
      if (cancelled()) return
      started = performance.now()
    }
  }
}
