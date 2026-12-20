'use strict'

window.createJespersG6 = async function (G, layer, { boxes, edges, home, xy, kind, bookIcon }) {
 const bookUrls = new Map()
 const isBook = new Set(boxes.filter(box => kind(box.k) === 'book').map(box => box.k))
 const byPath = new Map(boxes.map(box => [box.p, box]))
 byPath.set(home, { r: 0, ang: 0 })

 function bookUrl(color) {
  if (!bookUrls.has(color)) {
   const svg = bookIcon.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ').replaceAll('currentColor', color)
   bookUrls.set(color, 'data:image/svg+xml,' + encodeURIComponent(svg))
  }
  return bookUrls.get(color)
 }

 function nodeStyle(box, selection) {
  const lit = selection === box.p, opacity = selection && !lit ? .43 : 1
  const book = isBook.has(box.k)
  return {
   x: box.x, y: box.y, size: lit ? 28 : 20,
   fill: box.h, stroke: '#fff', lineWidth: lit ? 3 : 2,
   fillOpacity: book ? 0 : opacity, strokeOpacity: book ? 0 : opacity,
   icon: book, iconSrc: book ? bookUrl(box.h) : undefined,
   iconWidth: lit ? 29 : 24, iconHeight: lit ? 26 : 22, iconOpacity: opacity,
   halo: lit, haloStroke: box.h, haloStrokeOpacity: 1, haloLineWidth: 4, haloFill: 'none'
  }
 }

 function edgeStyle(edge, selection) {
  const lit = selection === edge.source
  const route = lit || (selection && selection.startsWith(edge.source + '/'))
  return {
   stroke: edge.h, opacity: selection ? (lit ? 1 : route ? .82 : .19) : .61,
   lineWidth: lit ? 4 : route ? 3 : 2.3,
   lineDash: ['p', 'd'].includes(edge.rel) ? [] : [5, 5]
  }
 }

 class ExactCubic extends G.Cubic {
  getEndpoints(attributes) {
   return super.getEndpoints(attributes, false)
  }
 }
 G.register(G.ExtensionCategory.EDGE, 'proof-exact-cubic', ExactCubic)
 const points = boxes.filter(box => box.level)
 const radii = [...new Set(points.map(box => box.r))]
 const rings = radii.map((r, i) => ({
  id: 'ring:' + i,
  style: { x: 0, y: 0, size: 2 * r, fill: 'none', stroke: '#d1d4e3',
   lineWidth: 1.8, lineDash: [3, 6], zIndex: -10 }
 }))
 const nodes = points.map(box => ({ id: box.p, style: nodeStyle(box, '') }))
 for (const id of ['SEND', home]) nodes.push({ id, style: { x: 0, y: 0, size: 1, opacity: 0 } })
 const links = edges.map(edge => {
  const from = byPath.get(edge.target), to = byPath.get(edge.source)
  const mid = (from.r + to.r) / 2
  return {
   id: 'edge:' + edge.source, source: edge.target, target: edge.source,
   style: { ...edgeStyle(edge, ''), controlPoints: [xy(mid, from.r ? from.ang : to.ang), xy(mid, to.ang)] }
  }
 })

 const graph = new G.Graph({
  container: layer, canvas: { enableMultiLayer: false }, width: Math.max(1, layer.clientWidth), height: Math.max(1, layer.clientHeight),
  animation: false, zoomRange: [.01, 4], behaviors: [],
  data: { nodes: rings.concat(nodes), edges: links },
  node: { type: 'circle', style: { size: 20, label: false, badge: false, halo: false } },
  edge: { type: 'proof-exact-cubic', style: { label: false, halo: false, endArrow: false, startArrow: false } }
 })
 try {
  await graph.render()
 } catch (error) {
  graph.destroy()
  throw error
 }
 const canvas = graph.getCanvas()
 const cameras = [...new Set(Object.values(canvas.getLayers()).map(item => item.getCamera()))]
 let painted = '', pending = '', drawing = null

 function select(selection) {
  pending = selection
  if (!drawing && painted !== pending) {
   drawing = (async () => {
    while (painted !== pending && !graph.destroyed) {
     const next = pending
     graph.updateData({
      nodes: points.map(box => ({ id: box.p, style: nodeStyle(box, next) })),
      edges: edges.map(edge => ({ id: 'edge:' + edge.source, style: edgeStyle(edge, next) }))
     })
     await graph.draw()
     painted = next
    }
   })().finally(() => { drawing = null })
  }
  return drawing
 }

 function transform(w, h, tx, ty, scale) {
  if (w < 1 || h < 1) return
  const [vw, vh] = graph.getSize()
  const resized = w !== vw || h !== vh
  if (resized) graph.setSize(w, h)
  for (const camera of cameras) {
   if (resized || Math.abs(camera.getZoom() - scale) > 1e-9)
    camera.setZoomByViewportPoint(scale, [0, 0])
  }
  const [x, y] = graph.getViewportByCanvas([0, 0])
  if (Math.abs(x - tx) > .001 || Math.abs(y - ty) > .001) {
   // Camera offsets are in world units. Pan without allocating a G6 landmark each frame.
   for (const camera of cameras) camera.pan((x - tx) / scale, (y - ty) / scale)
  }
 }

 return { graph, select, transform, destroy: () => graph.destroy() }
}
