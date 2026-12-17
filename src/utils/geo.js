const DEG2RAD = Math.PI / 180
const RAD2DEG = 180 / Math.PI

/**
 * Sample spherical great-circle intermediate points between two lat/lng coords.
 */
export function sampleGreatCirclePoints(startLng, startLat, endLng, endLat, steps = 48) {
  const lat1 = startLat * DEG2RAD
  const lng1 = startLng * DEG2RAD
  const lat2 = endLat * DEG2RAD
  const lng2 = endLng * DEG2RAD

  const x1 = Math.cos(lat1) * Math.cos(lng1)
  const y1 = Math.cos(lat1) * Math.sin(lng1)
  const z1 = Math.sin(lat1)

  const x2 = Math.cos(lat2) * Math.cos(lng2)
  const y2 = Math.cos(lat2) * Math.sin(lng2)
  const z2 = Math.sin(lat2)

  const dot = Math.max(-1, Math.min(1, x1 * x2 + y1 * y2 + z1 * z2))
  const omega = Math.acos(dot)

  if (omega < 1e-6) {
    return [[startLng, startLat], [endLng, endLat]]
  }

  const dynamicSteps = Math.max(12, Math.min(steps, Math.ceil((omega * RAD2DEG) / 2.5)))
  const sinOmega = Math.sin(omega)

  const pts = []
  for (let i = 0; i <= dynamicSteps; i++) {
    const t = i / dynamicSteps
    const a = Math.sin((1 - t) * omega) / sinOmega
    const b = Math.sin(t * omega) / sinOmega

    const x = a * x1 + b * x2
    const y = a * y1 + b * y2
    const z = a * z1 + b * z2

    const lat = Math.atan2(z, Math.sqrt(x * x + y * y)) * RAD2DEG
    const lng = Math.atan2(y, x) * RAD2DEG
    pts.push([lng, lat])
  }
  return pts
}

/**
 * Compute great-circle segments split cleanly across the antimeridian (±180°)
 * so Mapbox GL renders shortest-path globe arcs without horizontal wrapping glitches.
 */
export function buildGreatCircleSegments(startLng, startLat, endLng, endLat, steps = 48) {
  const rawPoints = sampleGreatCirclePoints(startLng, startLat, endLng, endLat, steps)

  const segments = [[]]
  for (let i = 0; i < rawPoints.length; i++) {
    const pt = rawPoints[i]
    const current = segments[segments.length - 1]

    if (current.length > 0) {
      const prev = current[current.length - 1]
      const diff = pt[0] - prev[0]

      if (Math.abs(diff) > 180) {
        const prevLng = prev[0]
        const nextLngAdjusted = diff > 0 ? pt[0] - 360 : pt[0] + 360
        const boundary = prevLng >= 0 ? 180 : -180
        const frac = (boundary - prevLng) / (nextLngAdjusted - prevLng)
        const crossLat = prev[1] + frac * (pt[1] - prev[1])

        current.push([boundary, crossLat])
        segments.push([[-boundary, crossLat], pt])
        continue
      }
    }

    current.push(pt)
  }

  return segments.filter((seg) => seg.length >= 2)
}

/**
 * Compute great-circle angular distance in degrees between two coordinates.
 */
export function angularDistanceDeg(lng1, lat1, lng2, lat2) {
  const p1 = lat1 * DEG2RAD
  const p2 = lat2 * DEG2RAD
  const dp = (lat2 - lat1) * DEG2RAD
  const dl = (lng2 - lng1) * DEG2RAD
  const a =
    Math.sin(dp / 2) * Math.sin(dp / 2) +
    Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) * Math.sin(dl / 2)
  return 2 * Math.asin(Math.min(1, Math.sqrt(a))) * RAD2DEG
}

/**
 * Build a sequence of great-circle arcs with cumulative angular length for smooth
 * traveling-light interpolation along spherical paths (supporting both sequential
 * and branching arc sets without teleporting across unrelated points).
 */
export function buildTravelerPath(arcData) {
  const segments = []
  let totalDeg = 0

  for (const arc of arcData) {
    const dist = angularDistanceDeg(arc.startLng, arc.startLat, arc.endLng, arc.endLat)
    if (dist < 0.01) continue
    const pts = sampleGreatCirclePoints(arc.startLng, arc.startLat, arc.endLng, arc.endLat, 36)
    segments.push({
      startDist: totalDeg,
      endDist: totalDeg + dist,
      points: pts,
    })
    totalDeg += dist
  }

  return { segments, totalDeg }
}

/**
 * Sample a point along a precomputed traveler path at normalized progress t in [0, 1].
 */
export function sampleTravelerPosition(path, t) {
  const { segments, totalDeg } = path
  if (!segments.length || totalDeg <= 0) return null

  const target = (t % 1) * totalDeg
  let seg = segments[segments.length - 1]
  for (let i = 0; i < segments.length; i++) {
    if (target <= segments[i].endDist) {
      seg = segments[i]
      break
    }
  }

  const span = seg.endDist - seg.startDist
  const localT = span > 0 ? Math.max(0, Math.min(1, (target - seg.startDist) / span)) : 0
  const maxIdx = seg.points.length - 1
  const exactIdx = localT * maxIdx
  const idx = Math.min(maxIdx - 1, Math.floor(exactIdx))
  const frac = exactIdx - idx
  const p0 = seg.points[idx]
  const p1 = seg.points[idx + 1]

  // Avoid linear interpolation across ±180° jump
  if (Math.abs(p1[0] - p0[0]) > 180) return p1

  return [
    p0[0] + (p1[0] - p0[0]) * frac,
    p0[1] + (p1[1] - p0[1]) * frac,
  ]
}

/**
 * Group points that share exact or near-identical coordinates (~50m tolerance)
 * so stacked locations remain discoverable with a visual badge and multi-item picker.
 */
export function groupCoLocatedPoints(points, getColor, toleranceDeg = 0.0005) {
  const groups = []

  for (const item of points) {
    let match = null
    for (const g of groups) {
      if (
        Math.abs(g.lat - item.lat) <= toleranceDeg &&
        Math.abs(g.lng - item.lng) <= toleranceDeg
      ) {
        match = g
        break
      }
    }
    if (match) {
      match.items.push(item)
    } else {
      groups.push({
        lat: item.lat,
        lng: item.lng,
        items: [item],
      })
    }
  }

  return {
    type: 'FeatureCollection',
    features: groups.map((g) => {
      const primary = g.items[0]
      return {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [g.lng, g.lat] },
        properties: {
          ...primary,
          _color: getColor(primary),
          _count: g.items.length,
          _ids: JSON.stringify(g.items.map((it) => String(it.id))),
          _groupLabel:
            g.items.length > 1
              ? `${primary.site || primary.origin || primary.location || primary.name}`
              : primary.name,
        },
      }
    }),
  }
}

/**
 * Build great-circle GeoJSON FeatureCollection for arcs.
 */
export function buildGreatCircleArcsGeoJSON(arcData, getColor) {
  return {
    type: 'FeatureCollection',
    features: arcData.map((d) => {
      const segments = buildGreatCircleSegments(d.startLng, d.startLat, d.endLng, d.endLat)
      return {
        type: 'Feature',
        geometry:
          segments.length === 1
            ? { type: 'LineString', coordinates: segments[0] }
            : { type: 'MultiLineString', coordinates: segments },
        properties: {
          id: d.id || '',
          fromId: d.fromId != null ? String(d.fromId) : '',
          toId: d.toId != null ? String(d.toId) : '',
          _color: getColor(d),
        },
      }
    }),
  }
}

/**
 * Format decimal coordinates cleanly as human-readable degrees.
 */
export function formatCoords(lat, lng) {
  const latDir = lat >= 0 ? 'N' : 'S'
  const lngDir = lng >= 0 ? 'E' : 'W'
  return `${Math.abs(lat).toFixed(4)}° ${latDir}, ${Math.abs(lng).toFixed(4)}° ${lngDir}`
}

/**
 * Split semicolon-separated scripture references into clickable BibleGateway (RSVCE) links.
 */
export function parseScriptureLinks(scripture) {
  if (!scripture) return []
  return scripture
    .split(';')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((ref) => ({
      label: ref,
      url: `https://www.biblegateway.com/passage/?search=${encodeURIComponent(ref)}&version=RSVCE`,
    }))
}

/**
 * Escape text safely for HTML insertion in Mapbox Popup tooltips.
 */
export function escapeHtml(str) {
  if (str == null) return ''
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}
