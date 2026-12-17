import { useRef, useEffect, useState, useCallback, useMemo } from 'react'
import mapboxgl from 'mapbox-gl'
import 'mapbox-gl/dist/mapbox-gl.css'
import { locations, arcs, categoryColors, categoryLegend } from './data/jesusLocations'
import { apparitions, marianArcs } from './data/marianApparitions'
import { massParts, massArcs, massPartColors, massLegend } from './data/massData'
import { spreadEvents, spreadArcs, eraColors, eraLegend } from './data/spreadData'
import {
  buildGreatCircleArcsGeoJSON,
  buildTravelerPath,
  sampleTravelerPosition,
  groupCoLocatedPoints,
  escapeHtml,
} from './utils/geo'
import InfoPanel from './components/InfoPanel'
import LayerToggle from './components/LayerToggle'
import MapControls from './components/MapControls'
import Search from './components/Search'
import Timeline from './components/Timeline'
import './App.css'

const MAPBOX_TOKEN = import.meta.env.VITE_MAPBOX_TOKEN
const MARIAN_COLOR = '#6ba4c9'
const VALID_LAYERS = ['jesus', 'marian', 'mass', 'spread']

const TRAVELER_MIN_MS = 45000
const TRAVELER_DEG_PER_SEC = 8

const SUBTITLES = {
  jesus: 'The journeys of Jesus',
  marian: 'Marian apparitions across the world',
  mass: 'The Holy Mass — origin of every part',
  spread: 'Two thousand years of the Gospel spreading to every nation',
}

const DEFAULT_VIEWS = {
  jesus: { center: [35.23, 32.1], zoom: 6.2 },
  marian: { center: [8, 30], zoom: 1.7 },
  mass: { center: [24, 38], zoom: 4.1 },
  spread: { center: [22, 22], zoom: 1.4 },
}

const SELECTED_ZOOM = {
  jesus: 9.8,
  marian: 8.5,
  mass: 8.5,
  spread: 6.5,
}

function getLayerDataset(layer) {
  if (layer === 'marian') return { points: apparitions, arcs: marianArcs, legend: [] }
  if (layer === 'mass') return { points: massParts, arcs: massArcs, legend: massLegend }
  if (layer === 'spread') return { points: spreadEvents, arcs: spreadArcs, legend: eraLegend }
  return { points: locations, arcs, legend: categoryLegend }
}

function getPointColor(d, layer) {
  if (layer === 'marian') return MARIAN_COLOR
  if (layer === 'mass') return massPartColors[d.section] || '#c4a35a'
  if (layer === 'spread') return eraColors[d.era] || '#c9a0dc'
  return categoryColors[d.category] || '#c9a0dc'
}

function getArcColor(d, layer) {
  if (layer === 'marian') return MARIAN_COLOR
  if (layer === 'mass') return massPartColors[d.section] || '#c4a35a'
  if (layer === 'spread') return eraColors[d.era] || '#c9a0dc'
  if (layer === 'jesus') return categoryColors[d.category] || '#c9a0dc'
  return 'rgba(201, 160, 220, 0.6)'
}

function getTravelerColor(layer) {
  if (layer === 'marian') return MARIAN_COLOR
  if (layer === 'mass') return '#c4a35a'
  if (layer === 'spread') return '#d4a853'
  return '#c9a0dc'
}

function findCoLocatedItems(target, allPoints, toleranceDeg = 0.0005) {
  if (!target) return []
  return allPoints.filter(
    (p) =>
      Math.abs(p.lat - target.lat) <= toleranceDeg &&
      Math.abs(p.lng - target.lng) <= toleranceDeg,
  )
}

function readInitialUrlState() {
  if (typeof window === 'undefined') {
    return { layer: 'jesus', selected: null, group: [] }
  }
  const params = new URLSearchParams(window.location.search)
  const rawLayer = params.get('layer')
  const layer = VALID_LAYERS.includes(rawLayer) ? rawLayer : 'jesus'
  const rawId = params.get('id')
  const { points } = getLayerDataset(layer)
  const found = rawId ? points.find((p) => String(p.id) === String(rawId)) || null : null
  const group = found ? findCoLocatedItems(found, points) : []
  return { layer, selected: found, group }
}

function getTooltipHTML(props, layer) {
  const base =
    "font-family: 'Cormorant Garamond', Georgia, serif; background: rgba(10,10,18,0.94); padding: 8px 12px; border-radius: 6px; border: 1px solid rgba(255,255,255,0.12); pointer-events: none; max-width: 240px;"
  const titleStyle = 'font-size: 14px; font-weight: 400; color: rgba(255,255,255,0.92);'
  const subStyle =
    'font-size: 11px; color: rgba(255,255,255,0.48); letter-spacing: 0.06em; margin-top: 3px;'

  const count = Number(props._count || 1)
  if (count > 1) {
    const unit = layer === 'mass' ? 'parts of the Mass' : 'entries'
    const label = escapeHtml(props._groupLabel || props.origin || props.location || props.name)
    return `<div style="${base}"><div style="${titleStyle}">${label}</div><div style="${subStyle}">${count} ${unit} &middot; Click to explore</div></div>`
  }

  let subtitle = props.period || ''
  if (layer === 'marian') subtitle = `${props.location || ''} · ${props.yearDisplay || ''}`
  else if (layer === 'mass') subtitle = `${props.sectionLabel || ''} · ${props.origin || ''}`
  else if (layer === 'spread') subtitle = `${props.location || ''} · ${props.yearDisplay || ''}`

  return `<div style="${base}"><div style="${titleStyle}">${escapeHtml(props.name)}</div><div style="${subStyle}">${escapeHtml(subtitle)}</div></div>`
}

function createMapStyle() {
  return {
    version: 8,
    name: 'Mercy Dark Atlas',
    sources: {
      'satellite-src': {
        type: 'raster',
        url: 'mapbox://mapbox.satellite',
        tileSize: 256,
      },
      'streets-src': {
        type: 'vector',
        url: 'mapbox://mapbox.mapbox-streets-v8',
      },
    },
    glyphs: 'mapbox://fonts/mapbox/{fontstack}/{range}.pbf',
    layers: [
      {
        id: 'background',
        type: 'background',
        paint: { 'background-color': '#0a0a12' },
      },
      {
        id: 'satellite',
        type: 'raster',
        source: 'satellite-src',
        paint: {
          'raster-brightness-max': 0.38,
          'raster-contrast': 0.18,
          'raster-saturation': -0.45,
          'raster-fade-duration': 300,
        },
      },
      {
        id: 'water-tint',
        type: 'fill',
        source: 'streets-src',
        'source-layer': 'water',
        paint: {
          'fill-color': '#070c17',
          'fill-opacity': 0.56,
        },
      },
      {
        id: 'waterways',
        type: 'line',
        source: 'streets-src',
        'source-layer': 'waterway',
        minzoom: 5,
        paint: {
          'line-color': '#2f4e6e',
          'line-opacity': 0.45,
          'line-width': ['interpolate', ['linear'], ['zoom'], 5, 0.5, 10, 1.5],
        },
      },
      {
        id: 'country-boundaries',
        type: 'line',
        source: 'streets-src',
        'source-layer': 'admin',
        filter: ['all', ['==', ['get', 'admin_level'], 0], ['==', ['get', 'maritime'], 0]],
        paint: {
          'line-color': 'rgba(255, 255, 255, 0.14)',
          'line-width': ['interpolate', ['linear'], ['zoom'], 1, 0.45, 6, 0.95],
        },
      },
      {
        id: 'water-labels',
        type: 'symbol',
        source: 'streets-src',
        'source-layer': 'natural_label',
        minzoom: 2,
        filter: ['in', ['get', 'class'], ['literal', ['ocean', 'sea', 'water']]],
        layout: {
          'text-field': ['coalesce', ['get', 'name_en'], ['get', 'name']],
          'text-font': ['DIN Pro Regular', 'Arial Unicode MS Regular'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 2, 9, 8, 12],
          'text-letter-spacing': 0.2,
          'text-transform': 'uppercase',
        },
        paint: {
          'text-color': 'rgba(135, 170, 210, 0.32)',
          'text-halo-color': 'rgba(7, 12, 23, 0.75)',
          'text-halo-width': 1,
        },
      },
      {
        id: 'country-labels',
        type: 'symbol',
        source: 'streets-src',
        'source-layer': 'place_label',
        minzoom: 2,
        maxzoom: 8,
        filter: ['==', ['get', 'class'], 'country'],
        layout: {
          'text-field': ['coalesce', ['get', 'name_en'], ['get', 'name']],
          'text-font': ['DIN Pro Regular', 'Arial Unicode MS Regular'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 2, 9, 6, 12],
          'text-letter-spacing': 0.18,
          'text-transform': 'uppercase',
        },
        paint: {
          'text-color': 'rgba(255, 255, 255, 0.28)',
          'text-halo-color': 'rgba(10, 10, 18, 0.85)',
          'text-halo-width': 1.2,
        },
      },
      {
        id: 'settlement-labels',
        type: 'symbol',
        source: 'streets-src',
        'source-layer': 'place_label',
        minzoom: 5.5,
        filter: ['in', ['get', 'class'], ['literal', ['settlement', 'settlement_subdivision']]],
        layout: {
          'text-field': ['coalesce', ['get', 'name_en'], ['get', 'name']],
          'text-font': ['DIN Pro Regular', 'Arial Unicode MS Regular'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 6, 10, 12, 13],
        },
        paint: {
          'text-color': 'rgba(255, 255, 255, 0.42)',
          'text-halo-color': 'rgba(10, 10, 18, 0.9)',
          'text-halo-width': 1.2,
        },
      },
    ],
  }
}

function App() {
  const initialState = useMemo(() => readInitialUrlState(), [])

  const mapContainer = useRef(null)
  const mapRef = useRef(null)
  const popupRef = useRef(null)
  const rotationRef = useRef(null)
  const travelerRafRef = useRef(null)
  const userInteractingRef = useRef(false)
  const hasZoomedRef = useRef(false)
  const isFlyingRef = useRef(false)
  const resumeTimeoutRef = useRef(null)

  const [activeLayer, setActiveLayer] = useState(initialState.layer)
  const [selected, setSelected] = useState(initialState.selected)
  const [selectedGroup, setSelectedGroup] = useState(initialState.group)
  const [activeFilter, setActiveFilter] = useState(null)
  const [timeRange, setTimeRange] = useState(null)
  const [mapReady, setMapReady] = useState(false)
  const [mapError, setMapError] = useState(() =>
    MAPBOX_TOKEN ? null : 'Map configuration is missing a Mapbox access token.',
  )

  const activeLayerRef = useRef(activeLayer)
  const filteredPointsRef = useRef([])
  const selectedRef = useRef(selected)
  const initialSelectionRef = useRef(initialState.selected)
  const initialLayerRef = useRef(initialState.layer)

  const { points: rawPoints, arcs: rawArcs, legend: legendItems } = useMemo(
    () => getLayerDataset(activeLayer),
    [activeLayer],
  )

  // Filter points by active legend filter and/or timeline range
  const filteredPoints = useMemo(() => {
    let list = rawPoints

    if (activeFilter) {
      const legendEntry = legendItems.find((item) => item.key === activeFilter)
      const allowed = legendEntry ? legendEntry.match : [activeFilter]
      list = list.filter((p) => {
        if (activeLayer === 'jesus') return allowed.includes(p.category)
        if (activeLayer === 'mass') return allowed.includes(p.section)
        if (activeLayer === 'spread') return allowed.includes(p.era)
        return true
      })
    }

    if (timeRange && timeRange.length === 2) {
      const [startYear, endYear] = timeRange
      list = list.filter((p) => {
        if (p.year == null || Number.isNaN(p.year)) return true
        return p.year >= startYear && p.year <= endYear
      })
    }

    return list
  }, [rawPoints, activeFilter, legendItems, activeLayer, timeRange])

  // Filter arcs so only connections between currently visible points render
  const filteredArcs = useMemo(() => {
    if (!rawArcs.length) return []
    const visibleIds = new Set(filteredPoints.map((p) => String(p.id)))
    return rawArcs.filter(
      (a) => visibleIds.has(String(a.fromId)) && visibleIds.has(String(a.toId)),
    )
  }, [rawArcs, filteredPoints])

  // Keep refs synced safely inside effects
  useEffect(() => {
    activeLayerRef.current = activeLayer
  }, [activeLayer])

  useEffect(() => {
    filteredPointsRef.current = filteredPoints
  }, [filteredPoints])

  useEffect(() => {
    selectedRef.current = selected
  }, [selected])

  // Sync URL query params for shareable deep links
  useEffect(() => {
    const url = new URL(window.location.href)
    if (activeLayer === 'jesus' && !selected) {
      url.searchParams.delete('layer')
      url.searchParams.delete('id')
    } else {
      url.searchParams.set('layer', activeLayer)
      if (selected) {
        url.searchParams.set('id', String(selected.id))
      } else {
        url.searchParams.delete('id')
      }
    }
    window.history.replaceState({}, '', url.toString())
  }, [activeLayer, selected])

  // Fly camera cleanly without auto-rotation interrupting it
  const flyCamera = useCallback((options) => {
    const map = mapRef.current
    if (!map) return
    isFlyingRef.current = true
    clearTimeout(resumeTimeoutRef.current)
    map.flyTo({
      essential: true,
      ...options,
    })
  }, [])

  // Select a location, resolve co-located items, and fly the map there
  const focusLocation = useCallback(
    (item, explicitGroup = null, layerOverride = null) => {
      if (!item) return
      const layer = layerOverride || activeLayerRef.current
      const pool = layerOverride
        ? getLayerDataset(layerOverride).points
        : filteredPointsRef.current.length
          ? filteredPointsRef.current
          : getLayerDataset(layer).points
      const group =
        explicitGroup && explicitGroup.length > 0
          ? explicitGroup
          : findCoLocatedItems(item, pool)

      setSelected(item)
      setSelectedGroup(group)

      const map = mapRef.current
      if (map) {
        const targetZoom = Math.max(map.getZoom(), SELECTED_ZOOM[layer] || 8.5)
        flyCamera({
          center: [item.lng, item.lat],
          zoom: Math.min(targetZoom, 13.5),
          duration: 1100,
        })
      }
    },
    [flyCamera],
  )

  // Initialize Mapbox GL globe once
  useEffect(() => {
    if (!MAPBOX_TOKEN || mapRef.current || !mapContainer.current) return

    mapboxgl.accessToken = MAPBOX_TOKEN

    const initSelected = initialSelectionRef.current
    const initLayer = initialLayerRef.current
    const defaultView = DEFAULT_VIEWS[initLayer] || DEFAULT_VIEWS.jesus
    const initialCenter = initSelected ? [initSelected.lng, initSelected.lat] : defaultView.center
    const initialZoom = initSelected ? SELECTED_ZOOM[initLayer] || 8.5 : defaultView.zoom

    let map
    try {
      map = new mapboxgl.Map({
        container: mapContainer.current,
        style: createMapStyle(),
        center: initialCenter,
        zoom: initialZoom,
        projection: 'globe',
        maxZoom: 16,
        minZoom: 1,
        attributionControl: false,
      })
    } catch {
      setTimeout(() => {
        setMapError('Unable to initialize the 3D globe. Please ensure WebGL is enabled in your browser.')
      }, 0)
      return
    }

    map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), 'bottom-right')
    map.addControl(new mapboxgl.AttributionControl({ compact: true }), 'bottom-right')

    map.on('style.load', () => {
      map.setFog({
        color: '#0a0a12',
        'high-color': '#1a1f36',
        'horizon-blend': 0.08,
        'space-color': '#0a0a12',
        'star-intensity': 0.28,
      })
    })

    map.on('load', () => {
      // Great-circle arcs beneath markers
      map.addSource('arcs', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      })
      map.addLayer({
        id: 'arcs-line',
        type: 'line',
        source: 'arcs',
        paint: {
          'line-color': ['get', '_color'],
          'line-opacity': 0.36,
          'line-width': 1.4,
          'line-dasharray': [2, 2],
        },
        layout: {
          'line-cap': 'round',
          'line-join': 'round',
        },
      })

      // Highlighted arcs connected to selected location
      map.addSource('arcs-highlight', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      })
      map.addLayer({
        id: 'arcs-highlight-line',
        type: 'line',
        source: 'arcs-highlight',
        paint: {
          'line-color': ['get', '_color'],
          'line-opacity': 0.85,
          'line-width': 2.4,
        },
        layout: {
          'line-cap': 'round',
          'line-join': 'round',
        },
      })

      // Points source & layers (buffer: 512 prevents tile clipping artifacts)
      map.addSource('points', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
        buffer: 512,
      })
      map.addLayer({
        id: 'points-glow',
        type: 'circle',
        source: 'points',
        paint: {
          'circle-radius': ['case', ['>', ['get', '_count'], 1], 16, 12],
          'circle-color': ['get', '_color'],
          'circle-opacity': 0.2,
          'circle-blur': 1,
        },
      })
      map.addLayer({
        id: 'points-circle',
        type: 'circle',
        source: 'points',
        paint: {
          'circle-radius': ['case', ['>', ['get', '_count'], 1], 7.5, 5],
          'circle-color': ['get', '_color'],
          'circle-opacity': 0.92,
          'circle-stroke-width': 1.5,
          'circle-stroke-color': 'rgba(255,255,255,0.35)',
        },
      })
      map.addLayer({
        id: 'points-count',
        type: 'symbol',
        source: 'points',
        filter: ['>', ['get', '_count'], 1],
        layout: {
          'text-field': ['to-string', ['get', '_count']],
          'text-font': ['DIN Pro Bold', 'Arial Unicode MS Bold'],
          'text-size': 9.5,
          'text-allow-overlap': true,
          'text-ignore-placement': true,
        },
        paint: {
          'text-color': '#0a0a12',
        },
      })

      // Selected ring source & layer
      map.addSource('selected-ring', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
        buffer: 512,
      })
      map.addLayer({
        id: 'selected-ring-layer',
        type: 'circle',
        source: 'selected-ring',
        paint: {
          'circle-radius': 18,
          'circle-color': 'transparent',
          'circle-stroke-width': 2,
          'circle-stroke-color': ['get', '_color'],
          'circle-stroke-opacity': 0.65,
        },
      })

      // Traveling light along great-circle arc paths
      map.addSource('traveler', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
        buffer: 512,
      })
      map.addLayer({
        id: 'traveler-glow',
        type: 'circle',
        source: 'traveler',
        paint: {
          'circle-radius': 20,
          'circle-color': ['get', '_color'],
          'circle-opacity': 0.3,
          'circle-blur': 1,
        },
      })
      map.addLayer({
        id: 'traveler-dot',
        type: 'circle',
        source: 'traveler',
        paint: {
          'circle-radius': 3,
          'circle-color': '#ffffff',
          'circle-opacity': 0.9,
        },
      })

      mapRef.current = map
      setMapReady(true)
    })

    // Hover cursor & tooltip (reads activeLayerRef so subtitles stay accurate across layers)
    map.on('mouseenter', 'points-circle', () => {
      map.getCanvas().style.cursor = 'pointer'
    })
    map.on('mouseleave', 'points-circle', () => {
      map.getCanvas().style.cursor = ''
      if (popupRef.current) {
        popupRef.current.remove()
        popupRef.current = null
      }
    })
    map.on('mousemove', 'points-circle', (e) => {
      if (!e.features || !e.features.length) return
      const props = e.features[0].properties
      const html = getTooltipHTML(props, activeLayerRef.current)

      if (popupRef.current) {
        popupRef.current.setLngLat(e.lngLat).setHTML(html)
      } else {
        popupRef.current = new mapboxgl.Popup({
          closeButton: false,
          closeOnClick: false,
          className: 'mercy-popup',
          offset: 12,
        })
          .setLngLat(e.lngLat)
          .setHTML(html)
          .addTo(map)
      }
    })

    // Gentle auto-rotation ONLY when zoomed out on the globe, idle, not zoomed by user, not flying, and no panel open
    let lastTimestamp = 0
    function spinGlobe(timestamp) {
      if (
        lastTimestamp &&
        !userInteractingRef.current &&
        !hasZoomedRef.current &&
        !isFlyingRef.current &&
        !selectedRef.current
      ) {
        const zoom = map.getZoom()
        if (zoom < 4.5 && !map.isMoving()) {
          const dt = Math.min(timestamp - lastTimestamp, 50)
          const center = map.getCenter()
          const speedFactor = Math.max(0.15, (4.5 - zoom) / 3.5)
          center.lng += 0.008 * speedFactor * (dt / 16.67)
          map.setCenter(center)
        }
      }
      lastTimestamp = timestamp
      rotationRef.current = requestAnimationFrame(spinGlobe)
    }
    rotationRef.current = requestAnimationFrame(spinGlobe)

    const pauseInteraction = () => {
      userInteractingRef.current = true
      clearTimeout(resumeTimeoutRef.current)
    }
    const resumeRotation = () => {
      clearTimeout(resumeTimeoutRef.current)
      resumeTimeoutRef.current = setTimeout(() => {
        userInteractingRef.current = false
      }, 5000)
    }

    map.on('mousedown', pauseInteraction)
    map.on('touchstart', pauseInteraction)
    map.on('dragstart', pauseInteraction)
    map.on('zoomstart', (e) => {
      if (e.originalEvent) {
        hasZoomedRef.current = true
      }
    })
    map.on('mouseup', resumeRotation)
    map.on('touchend', resumeRotation)
    map.on('dragend', resumeRotation)
    map.on('moveend', () => {
      isFlyingRef.current = false
    })

    return () => {
      cancelAnimationFrame(rotationRef.current)
      if (travelerRafRef.current) cancelAnimationFrame(travelerRafRef.current)
      clearTimeout(resumeTimeoutRef.current)
      if (popupRef.current) {
        popupRef.current.remove()
        popupRef.current = null
      }
      map.remove()
      mapRef.current = null
    }
  }, [])

  // Update GeoJSON sources when layer, filters, or timeline change
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return

    const pointsSrc = map.getSource('points')
    const arcsSrc = map.getSource('arcs')

    if (pointsSrc) {
      pointsSrc.setData(
        groupCoLocatedPoints(filteredPoints, (d) => getPointColor(d, activeLayer)),
      )
    }
    if (arcsSrc) {
      arcsSrc.setData(
        buildGreatCircleArcsGeoJSON(filteredArcs, (d) => getArcColor(d, activeLayer)),
      )
    }
  }, [filteredPoints, filteredArcs, activeLayer, mapReady])

  // Traveling light animation along great-circle arcs
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return

    const src = map.getSource('traveler')
    if (!filteredArcs.length) {
      if (src) src.setData({ type: 'FeatureCollection', features: [] })
      return
    }

    const path = buildTravelerPath(filteredArcs)
    if (!path.segments.length || path.totalDeg <= 0) {
      if (src) src.setData({ type: 'FeatureCollection', features: [] })
      return
    }

    const cycleDuration = Math.max(TRAVELER_MIN_MS, (path.totalDeg / TRAVELER_DEG_PER_SEC) * 1000)
    const color = getTravelerColor(activeLayer)

    let start = null
    function tick(ts) {
      if (!start) start = ts
      const t = ((ts - start) % cycleDuration) / cycleDuration
      const pos = sampleTravelerPosition(path, t)
      const travelerSrc = map.getSource('traveler')
      if (travelerSrc && pos) {
        travelerSrc.setData({
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              geometry: { type: 'Point', coordinates: pos },
              properties: { _color: color },
            },
          ],
        })
      }
      travelerRafRef.current = requestAnimationFrame(tick)
    }

    travelerRafRef.current = requestAnimationFrame(tick)

    return () => {
      if (travelerRafRef.current) cancelAnimationFrame(travelerRafRef.current)
      const travelerSrc = map.getSource('traveler')
      if (travelerSrc) travelerSrc.setData({ type: 'FeatureCollection', features: [] })
    }
  }, [filteredArcs, activeLayer, mapReady])

  // Sync selected ring and highlighted connected arcs
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return

    const ringSrc = map.getSource('selected-ring')
    const highlightSrc = map.getSource('arcs-highlight')

    if (!selected) {
      if (ringSrc) ringSrc.setData({ type: 'FeatureCollection', features: [] })
      if (highlightSrc) highlightSrc.setData({ type: 'FeatureCollection', features: [] })
      return
    }

    if (ringSrc) {
      ringSrc.setData({
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [selected.lng, selected.lat] },
            properties: { _color: getPointColor(selected, activeLayer) },
          },
        ],
      })
    }

    if (highlightSrc) {
      const selId = String(selected.id)
      const connected = filteredArcs.filter(
        (a) => String(a.fromId) === selId || String(a.toId) === selId,
      )
      highlightSrc.setData(
        buildGreatCircleArcsGeoJSON(connected, (d) => getArcColor(d, activeLayer)),
      )
    }
  }, [selected, filteredArcs, activeLayer, mapReady])

  // Handle point clicks (including stacked / overlapping markers within 8px)
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return

    const handleClick = (e) => {
      const hitRadius = 8
      const bbox = [
        [e.point.x - hitRadius, e.point.y - hitRadius],
        [e.point.x + hitRadius, e.point.y + hitRadius],
      ]
      const features = map.queryRenderedFeatures(bbox, { layers: ['points-circle'] })
      if (!features.length) return

      const clickedIds = new Set()
      for (const f of features) {
        const rawIds = f.properties && f.properties._ids
        if (rawIds) {
          try {
            const parsed = JSON.parse(rawIds)
            parsed.forEach((id) => clickedIds.add(String(id)))
          } catch {
            if (f.properties.id != null) clickedIds.add(String(f.properties.id))
          }
        } else if (f.properties && f.properties.id != null) {
          clickedIds.add(String(f.properties.id))
        }
      }

      const pool = filteredPointsRef.current
      const matchedItems = pool.filter((p) => clickedIds.has(String(p.id)))
      if (!matchedItems.length) return

      focusLocation(matchedItems[0], matchedItems)
    }

    map.on('click', 'points-circle', handleClick)
    return () => map.off('click', 'points-circle', handleClick)
  }, [mapReady, focusLocation])

  // Guided Prev / Next navigation across visible items in the active layer
  const selectedIndex = useMemo(() => {
    if (!selected) return -1
    return filteredPoints.findIndex((p) => String(p.id) === String(selected.id))
  }, [selected, filteredPoints])

  const handleStep = useCallback(
    (delta) => {
      if (!filteredPoints.length) return
      let nextIdx
      if (selectedIndex === -1) {
        nextIdx = delta > 0 ? 0 : filteredPoints.length - 1
      } else {
        nextIdx = (selectedIndex + delta + filteredPoints.length) % filteredPoints.length
      }
      focusLocation(filteredPoints[nextIdx])
    },
    [filteredPoints, selectedIndex, focusLocation],
  )

  const handleClosePanel = useCallback(() => {
    setSelected(null)
    setSelectedGroup([])
  }, [])

  // Keyboard shortcuts: Escape closes panel, Left/Right steps through locations
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) {
        return
      }
      if (e.key === 'Escape' && selectedRef.current) {
        handleClosePanel()
      } else if (e.key === 'ArrowRight' && selectedRef.current) {
        e.preventDefault()
        handleStep(1)
      } else if (e.key === 'ArrowLeft' && selectedRef.current) {
        e.preventDefault()
        handleStep(-1)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [handleClosePanel, handleStep])

  // Layer change handler
  const handleLayerChange = useCallback(
    (layer) => {
      setActiveLayer(layer)
      setSelected(null)
      setSelectedGroup([])
      setActiveFilter(null)
      setTimeRange(null)
      hasZoomedRef.current = false

      if (popupRef.current) {
        popupRef.current.remove()
        popupRef.current = null
      }

      const view = DEFAULT_VIEWS[layer]
      if (view) {
        flyCamera({
          center: view.center,
          zoom: view.zoom,
          duration: 1400,
        })
      }
    },
    [flyCamera],
  )

  // Atomic search selection across any layer
  const handleSearchSelect = useCallback(
    (result) => {
      const targetLayer = result.layer || activeLayerRef.current
      if (targetLayer !== activeLayerRef.current) {
        setActiveLayer(targetLayer)
        setActiveFilter(null)
        setTimeRange(null)
        hasZoomedRef.current = false
      }
      const { points } = getLayerDataset(targetLayer)
      const exactItem = points.find((p) => String(p.id) === String(result.id)) || result
      focusLocation(exactItem, null, targetLayer)
    },
    [focusLocation],
  )

  const handleFilterChange = useCallback((filterKey) => {
    setActiveFilter(filterKey)
    setSelected(null)
    setSelectedGroup([])
  }, [])

  const handleTimeRangeChange = useCallback((newRange) => {
    setTimeRange(newRange)
  }, [])

  const handleBeginTour = useCallback(() => {
    if (filteredPoints.length > 0) {
      focusLocation(filteredPoints[0])
    }
  }, [filteredPoints, focusLocation])

  const showFooter = !selected && !mapError && activeLayer === 'jesus'

  return (
    <div className="app">
      <header className="header">
        <h1 className="title">Mercy</h1>
        <p className="subtitle">{SUBTITLES[activeLayer]}</p>
      </header>

      <Search activeLayer={activeLayer} onSelectResult={handleSearchSelect} />

      <LayerToggle activeLayer={activeLayer} onLayerChange={handleLayerChange} />

      <div className="globe-container" ref={mapContainer} />

      {mapError && (
        <div className="map-fallback" role="alert">
          <p className="map-fallback-title">Map Unavailable</p>
          <p className="map-fallback-text">{mapError}</p>
        </div>
      )}

      <MapControls
        legendItems={legendItems}
        activeFilter={activeFilter}
        onFilterChange={handleFilterChange}
        panelOpen={Boolean(selected)}
      />

      <InfoPanel
        location={selected}
        layer={activeLayer}
        groupItems={selectedGroup}
        currentIndex={selectedIndex}
        totalCount={filteredPoints.length}
        onSelectItem={(item, grp) => focusLocation(item, grp)}
        onPrev={() => handleStep(-1)}
        onNext={() => handleStep(1)}
        onClose={handleClosePanel}
      />

      <Timeline
        key={activeLayer}
        activeLayer={activeLayer}
        pointsData={rawPoints}
        onTimeRangeChange={handleTimeRangeChange}
        onBeginTour={filteredPoints.length > 0 ? handleBeginTour : null}
        hidden={Boolean(selected)}
      />

      {showFooter && (
        <footer className="footer">
          <div className="footer-inner">
            <p className="hint">Click a point to explore &middot; Drag to rotate</p>
            {filteredPoints.length > 0 && (
              <button type="button" className="tour-start-btn" onClick={handleBeginTour}>
                Begin Tour &rarr;
              </button>
            )}
          </div>
        </footer>
      )}
    </div>
  )
}

export default App
