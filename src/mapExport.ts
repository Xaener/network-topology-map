import { toPng } from 'html-to-image'

/** Export the topology map as shown (problems-only, a traced path…). Controls marked data-no-export are left out. */

const stamp = () => new Date().toISOString().slice(0, 10)

// The first solid background up the tree, so the picture has the page's colour instead of transparency.
function background(el: HTMLElement) {
  for (let n: HTMLElement | null = el; n; n = n.parentElement) {
    const bg = getComputedStyle(n).backgroundColor
    if (bg && bg !== 'transparent' && !bg.endsWith(', 0)')) return bg
  }
  return '#ffffff'
}

function mapImage(el: HTMLElement) {
  return toPng(el, {
    pixelRatio: 2, // sharp when zoomed or printed
    backgroundColor: background(el),
    width: el.scrollWidth,
    height: el.scrollHeight,
    filter: (node) => !(node instanceof HTMLElement && node.dataset.noExport !== undefined),
  })
}

/** Download the map as network-map-<date>.png. */
export async function downloadMap(el: HTMLElement) {
  const a = document.createElement('a')
  a.href = await mapImage(el)
  a.download = `network-map-${stamp()}.png`
  a.click()
}

/** Print the map on a landscape page (the print dialog also offers "Save as PDF"). The picture is printed, not the
 * live page, so the wires stay where they are drawn on screen. */
export async function printMap(el: HTMLElement) {
  const url = await mapImage(el)
  const frame = document.createElement('iframe')
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'
  document.body.appendChild(frame)
  const doc = frame.contentDocument!
  doc.open()
  doc.write(`<!doctype html><html><head><title>network-map-${stamp()}</title><style>
    @page { size: landscape; margin: 8mm; }
    html, body { margin: 0; }
    h1 { margin: 0 0 6px; font: 600 13px system-ui, sans-serif; }
    img { display: block; width: 100%; height: auto; }
  </style></head><body><h1>Network map · ${new Date().toLocaleString()}</h1><img src="${url}"></body></html>`)
  doc.close()
  const img = doc.querySelector('img')!
  const print = () => {
    frame.contentWindow!.focus()
    frame.contentWindow!.print() // blocks until the dialog closes
    setTimeout(() => frame.remove(), 1000)
  }
  if (img.complete) print()
  else img.onload = print
}
