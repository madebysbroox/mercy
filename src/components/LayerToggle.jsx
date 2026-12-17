import './LayerToggle.css'

function GlobeIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9.5" />
      <ellipse cx="12" cy="12" rx="4.2" ry="9.5" />
      <line x1="2.5" y1="12" x2="21.5" y2="12" />
      <path d="M4.2 7.2h15.6" />
      <path d="M4.2 16.8h15.6" />
    </svg>
  )
}

const layers = [
  { id: 'jesus', label: 'Journeys of Jesus', shortLabel: 'Jesus', icon: '✝' },
  { id: 'marian', label: 'Marian Apparitions', shortLabel: 'Marian', icon: '✦' },
  { id: 'mass', label: 'The Holy Mass', shortLabel: 'Mass', icon: '☧' },
  { id: 'spread', label: 'Spread of Christianity', shortLabel: 'Spread', icon: <GlobeIcon /> },
]

function LayerToggle({ activeLayer, onLayerChange }) {
  return (
    <nav className="layer-toggle" aria-label="Data layers">
      {layers.map((layer) => (
        <button
          key={layer.id}
          type="button"
          className={`layer-toggle-btn ${activeLayer === layer.id ? 'active' : ''}`}
          onClick={() => onLayerChange(layer.id)}
          aria-pressed={activeLayer === layer.id}
          title={layer.label}
        >
          <span className="layer-toggle-icon">{layer.icon}</span>
          <span className="layer-toggle-label">{layer.label}</span>
          <span className="layer-toggle-short">{layer.shortLabel}</span>
        </button>
      ))}
    </nav>
  )
}

export default LayerToggle
