import { useState, useRef, useEffect, useMemo } from 'react'
import { locations } from '../data/jesusLocations'
import { apparitions } from '../data/marianApparitions'
import { massParts } from '../data/massData'
import { spreadEvents } from '../data/spreadData'
import './Search.css'

const ALL_LAYERS_DATA = {
  jesus: locations,
  marian: apparitions,
  mass: massParts,
  spread: spreadEvents,
}

function SearchIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="11" cy="11" r="7.5" />
      <line x1="20.5" y1="20.5" x2="16.4" y2="16.4" />
    </svg>
  )
}

function getSubtitle(point, layer) {
  switch (layer) {
    case 'marian':
      return `${point.location} · ${point.yearDisplay || point.year}`
    case 'mass':
      return `${point.sectionLabel} · ${point.origin}`
    case 'spread':
      return `${point.location} · ${point.yearDisplay || point.year}`
    default:
      return point.site || point.period || ''
  }
}

function getLayerName(layer) {
  const names = {
    jesus: 'journeys of Jesus',
    marian: 'Marian apparitions',
    mass: 'Mass origins',
    spread: 'Christian history',
  }
  return names[layer] || 'locations'
}

function scoreMatch(text, searchTerm) {
  if (!text) return 0
  const lowerText = text.toLowerCase()

  if (lowerText === searchTerm) return 100
  if (lowerText.startsWith(searchTerm)) return 90
  if (lowerText.includes(` ${searchTerm}`)) return 80
  if (lowerText.includes(searchTerm)) return 60

  const words = searchTerm.split(/\s+/).filter(Boolean)
  const matches = words.filter((word) => lowerText.includes(word))
  if (matches.length > 0) return 40 * (matches.length / words.length)

  return 0
}

function highlightMatch(text, query) {
  if (!query || !text) return text

  const searchTerm = query.toLowerCase().trim()
  const lowerText = text.toLowerCase()
  const index = lowerText.indexOf(searchTerm)

  if (index === -1) return text

  const before = text.slice(0, index)
  const match = text.slice(index, index + searchTerm.length)
  const after = text.slice(index + searchTerm.length)

  return (
    <>
      {before}
      <mark className="search-highlight">{match}</mark>
      {after}
    </>
  )
}

function Search({ activeLayer, onSelectResult }) {
  const [query, setQuery] = useState('')
  const [isOpen, setIsOpen] = useState(false)
  const [selectedIndex, setSelectedIndex] = useState(-1)
  const inputRef = useRef(null)
  const resultsRef = useRef(null)

  const searchResults = useMemo(() => {
    const searchTerm = query.toLowerCase().trim()
    if (searchTerm.length < 2) return []

    const results = []

    Object.entries(ALL_LAYERS_DATA).forEach(([layerId, layerData]) => {
      layerData.forEach((point) => {
        let score = 0
        let matchField = ''

        const searchFields = {
          name: point.name || '',
          site: point.site || '',
          location: point.location || '',
          visionary: point.visionary || '',
          keyFigure: point.keyFigure || '',
          title: point.title || '',
          period: point.period || '',
          sectionLabel: point.sectionLabel || '',
          origin: point.origin || '',
          scripture: point.scripture || '',
        }

        Object.entries(searchFields).forEach(([field, value]) => {
          const fieldScore = scoreMatch(value, searchTerm)
          if (fieldScore > score) {
            score = fieldScore
            matchField = field
          }
        })

        if (score > 30) {
          const isCurrentLayer = layerId === activeLayer
          const finalScore = isCurrentLayer ? score : score * 0.8

          results.push({
            ...point,
            score: finalScore,
            matchField,
            layer: layerId,
            displayText: point.name || point.title || 'Unknown',
            subtitle: getSubtitle(point, layerId),
            isCurrentLayer,
            needsLayerSwitch: !isCurrentLayer,
          })
        }
      })
    })

    return results
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score
        if (a.isCurrentLayer !== b.isCurrentLayer) return a.isCurrentLayer ? -1 : 1
        return a.displayText.localeCompare(b.displayText)
      })
      .slice(0, 10)
  }, [query, activeLayer])

  const selectResult = (result) => {
    onSelectResult(result)
    setQuery('')
    setIsOpen(false)
    setSelectedIndex(-1)
    inputRef.current?.blur()
  }

  const handleInputChange = (e) => {
    const val = e.target.value
    setQuery(val)
    setSelectedIndex(-1)
    setIsOpen(val.trim().length >= 2)
  }

  const handleKeyDown = (e) => {
    if (!isOpen || searchResults.length === 0) {
      if (e.key === 'Escape') {
        setQuery('')
        setIsOpen(false)
        inputRef.current?.blur()
      }
      return
    }

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault()
        setSelectedIndex((prev) => (prev < searchResults.length - 1 ? prev + 1 : 0))
        break
      case 'ArrowUp':
        e.preventDefault()
        setSelectedIndex((prev) => (prev > 0 ? prev - 1 : searchResults.length - 1))
        break
      case 'Enter':
        e.preventDefault()
        if (selectedIndex >= 0) {
          selectResult(searchResults[selectedIndex])
        } else if (searchResults.length > 0) {
          selectResult(searchResults[0])
        }
        break
      case 'Escape':
        setQuery('')
        setIsOpen(false)
        inputRef.current?.blur()
        break
    }
  }

  useEffect(() => {
    if (selectedIndex >= 0 && resultsRef.current) {
      const selectedElement = resultsRef.current.children[selectedIndex]
      if (selectedElement) {
        selectedElement.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
      }
    }
  }, [selectedIndex])

  return (
    <div className="search-container">
      <div className="search-input-wrapper">
        <input
          ref={inputRef}
          type="text"
          className="search-input"
          placeholder={`Search ${getLayerName(activeLayer)}...`}
          value={query}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          onFocus={() => {
            if (query.trim().length >= 2) setIsOpen(true)
          }}
          onBlur={() => {
            setTimeout(() => setIsOpen(false), 150)
          }}
          aria-label="Search locations across all layers"
        />
        <div className="search-icon">
          <SearchIcon />
        </div>
        {query && (
          <button
            type="button"
            className="search-clear"
            onClick={() => {
              setQuery('')
              setIsOpen(false)
              inputRef.current?.focus()
            }}
            title="Clear search"
            aria-label="Clear search"
          >
            &times;
          </button>
        )}
      </div>

      {isOpen && searchResults.length > 0 && (
        <div className="search-results" ref={resultsRef}>
          {searchResults.map((result, index) => (
            <button
              type="button"
              key={`${result.id}-${result.layer}`}
              className={`search-result ${index === selectedIndex ? 'selected' : ''} ${result.needsLayerSwitch ? 'cross-layer' : ''}`}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => selectResult(result)}
              onMouseEnter={() => setSelectedIndex(index)}
            >
              <div className="search-result-main">
                <span className="search-result-name">
                  {highlightMatch(result.displayText, query)}
                  {result.needsLayerSwitch && (
                    <span className="search-result-layer-badge">
                      {getLayerName(result.layer)}
                    </span>
                  )}
                </span>
                {result.matchField !== 'name' && result[result.matchField] && (
                  <span className="search-result-field">
                    {highlightMatch(result[result.matchField], query)}
                  </span>
                )}
              </div>
              <div className="search-result-subtitle">
                {result.subtitle}
                {result.needsLayerSwitch && (
                  <span className="search-result-switch-hint"> · Switch layer</span>
                )}
              </div>
            </button>
          ))}
        </div>
      )}

      {isOpen && query.trim().length >= 2 && searchResults.length === 0 && (
        <div className="search-no-results">
          <div className="search-no-results-text">No results for &ldquo;{query}&rdquo;</div>
          <div className="search-no-results-hint">Try another place, saint, or scripture</div>
        </div>
      )}
    </div>
  )
}

export default Search
