import { useState, useCallback } from 'react'
import { categoryColors } from '../data/jesusLocations'
import { massPartColors } from '../data/massData'
import { eraColors } from '../data/spreadData'
import { formatCoords, parseScriptureLinks } from '../utils/geo'
import './InfoPanel.css'

const MARIAN_ACCENT = '#6ba4c9'

function getAccentColor(location, layer) {
  if (layer === 'spread') return eraColors[location.era] || '#c9a0dc'
  if (layer === 'mass') return massPartColors[location.section] || '#c4a35a'
  if (layer === 'marian') return MARIAN_ACCENT
  return categoryColors[location.category] || '#c9a0dc'
}

function cleanUrl(url) {
  try {
    const u = new URL(url)
    const path = u.pathname.replace(/\/$/, '')
    return u.host + decodeURIComponent(path)
  } catch {
    return url
  }
}

function MoreLink({ link }) {
  const [hovered, setHovered] = useState(false)
  if (!link) return null

  let hostname = ''
  try {
    hostname = new URL(link).hostname
  } catch {
    hostname = ''
  }

  return (
    <div
      className="info-panel-more-wrap"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <a
        href={link}
        target="_blank"
        rel="noopener noreferrer"
        className="info-panel-more"
      >
        more&hellip;
      </a>
      {hovered && (
        <div className="info-panel-link-preview">
          {hostname && (
            <img
              className="info-panel-link-favicon"
              src={`https://www.google.com/s2/favicons?sz=32&domain=${hostname}`}
              alt=""
              width="16"
              height="16"
            />
          )}
          <span className="info-panel-link-url">{cleanUrl(link)}</span>
        </div>
      )}
    </div>
  )
}

function ScriptureLinks({ scripture }) {
  const refs = parseScriptureLinks(scripture)
  if (!refs.length) return null

  return (
    <p className="info-panel-scripture">
      {refs.map((ref, idx) => (
        <span key={ref.label}>
          {idx > 0 && <span className="info-panel-scripture-sep"> &middot; </span>}
          <a
            href={ref.url}
            target="_blank"
            rel="noopener noreferrer"
            className="info-panel-scripture-link"
            title={`Read ${ref.label} (RSVCE)`}
          >
            {ref.label}
          </a>
        </span>
      ))}
    </p>
  )
}

function InfoPanel({
  location,
  layer,
  groupItems = [],
  currentIndex = -1,
  totalCount = 0,
  onSelectItem,
  onPrev,
  onNext,
  onClose,
}) {
  const [copiedId, setCopiedId] = useState(null)

  const handleShare = useCallback(() => {
    if (!location) return
    const url = window.location.href
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(() => {
        setCopiedId(location.id)
        setTimeout(() => {
          setCopiedId((prev) => (prev === location.id ? null : prev))
        }, 1800)
      })
    }
  }, [location])

  if (!location) return null

  const accentColor = getAccentColor(location, layer)
  const copied = copiedId === location.id
  const mapsUrl = `https://www.google.com/maps?q=${location.lat},${location.lng}`
  const hasGroup = groupItems.length > 1

  return (
    <aside className="info-panel" aria-label={location.name}>
      <div className="info-panel-top-actions">
        <button
          type="button"
          className="info-panel-action-btn"
          onClick={handleShare}
          title="Copy link to this location"
          aria-label="Copy link to this location"
        >
          {copied ? 'Copied' : 'Share'}
        </button>
        <button
          type="button"
          className="info-panel-close"
          onClick={onClose}
          aria-label="Close panel"
        >
          &times;
        </button>
      </div>

      <div className="info-panel-accent" style={{ backgroundColor: accentColor }} />

      {hasGroup && (
        <div className="info-panel-group" role="tablist" aria-label="Items at this location">
          <span className="info-panel-group-label">{groupItems.length} at this site</span>
          <div className="info-panel-group-pills">
            {groupItems.map((item) => {
              const isCurrent = String(item.id) === String(location.id)
              const itemAccent = getAccentColor(item, layer)
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={isCurrent}
                  className={`info-panel-group-pill ${isCurrent ? 'active' : ''}`}
                  style={
                    isCurrent
                      ? { borderColor: itemAccent, color: 'rgba(255,255,255,0.92)' }
                      : undefined
                  }
                  onClick={() => onSelectItem(item, groupItems)}
                >
                  {layer === 'mass' && item.order ? `${item.order}. ` : ''}
                  {item.name}
                </button>
              )
            })}
          </div>
        </div>
      )}

      {layer === 'spread' && (
        <>
          <p className="info-panel-period">
            <span
              className="info-panel-section-badge"
              style={{ borderColor: accentColor, color: accentColor }}
            >
              {location.eraLabel}
            </span>
            {' '}{location.yearDisplay}
          </p>
          <h2 className="info-panel-title">{location.name}</h2>
          <p className="info-panel-location-line">
            {location.site ? `${location.site} · ${location.location}` : location.location}
          </p>
          <p className="info-panel-description">{location.description}</p>
          <div className="info-panel-meta">
            <p className="info-panel-visionary">{location.keyFigure}</p>
            <ScriptureLinks scripture={location.scripture} />
          </div>
        </>
      )}

      {layer === 'mass' && (
        <>
          <p className="info-panel-period">
            <span
              className="info-panel-section-badge"
              style={{ borderColor: accentColor, color: accentColor }}
            >
              {location.sectionLabel}
            </span>
            {' '}{location.origin} &middot; {location.century}
          </p>
          <h2 className="info-panel-title">
            {location.order ? `${location.order}. ` : ''}
            {location.name}
          </h2>
          {location.site && <p className="info-panel-location-line">{location.site}</p>}
          <p className="info-panel-description">{location.description}</p>
          <p className="info-panel-liturgical">{location.liturgicalText}</p>
          <ScriptureLinks scripture={location.scripture} />
        </>
      )}

      {layer === 'marian' && (
        <>
          <p className="info-panel-period">{location.yearDisplay}</p>
          <h2 className="info-panel-title">{location.name}</h2>
          <p className="info-panel-location-line">
            {location.site ? `${location.site} · ${location.location}` : location.location}
          </p>
          <p className="info-panel-description">{location.description}</p>
          <div className="info-panel-meta">
            <p className="info-panel-visionary">{location.visionary}</p>
            <p className="info-panel-approval">{location.approval}</p>
          </div>
        </>
      )}

      {layer === 'jesus' && (
        <>
          <p className="info-panel-period">{location.period}</p>
          <h2 className="info-panel-title">{location.name}</h2>
          {location.site && <p className="info-panel-location-line">{location.site}</p>}
          <p className="info-panel-description">{location.description}</p>
          <ScriptureLinks scripture={location.scripture} />
        </>
      )}

      <MoreLink link={location.link} />

      <div className="info-panel-footer">
        <a
          href={mapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="info-panel-coords"
          title="View exact coordinates on Google Maps"
        >
          {formatCoords(location.lat, location.lng)}
        </a>

        {totalCount > 1 && (
          <div className="info-panel-nav">
            <button
              type="button"
              className="info-panel-nav-btn"
              onClick={onPrev}
              aria-label="Previous stop"
              title="Previous (←)"
            >
              &larr;
            </button>
            <span className="info-panel-counter">
              {currentIndex >= 0 ? `${currentIndex + 1} / ${totalCount}` : `— / ${totalCount}`}
            </span>
            <button
              type="button"
              className="info-panel-nav-btn"
              onClick={onNext}
              aria-label="Next stop"
              title="Next (→)"
            >
              &rarr;
            </button>
          </div>
        )}
      </div>
    </aside>
  )
}

export default InfoPanel
