import { useState } from 'react'
import './MapControls.css'

function MapControls({
  legendItems = [],
  activeFilter,
  onFilterChange,
  panelOpen = false,
}) {
  const [collapsed, setCollapsed] = useState(
    () => typeof window !== 'undefined' && window.innerWidth <= 1120,
  )

  if (!legendItems.length) return null

  return (
    <div className={`map-controls ${panelOpen ? 'panel-open' : ''}`}>
      <div className="map-control-card legend-card">
        <div className="legend-header">
          <button
            type="button"
            className="legend-toggle"
            onClick={() => setCollapsed((c) => !c)}
            aria-expanded={!collapsed}
          >
            <span>Legend</span>
            <span className="legend-chevron">{collapsed ? '+' : '−'}</span>
          </button>
          {activeFilter && (
            <button
              type="button"
              className="legend-reset"
              onClick={() => onFilterChange(null)}
            >
              All
            </button>
          )}
        </div>

        {!collapsed && (
          <div className="legend-list" role="group" aria-label="Filter by category">
            {legendItems.map((item) => {
              const isSelected = activeFilter === item.key
              const isDimmed = activeFilter && !isSelected
              return (
                <button
                  key={item.key}
                  type="button"
                  className={`legend-item ${isSelected ? 'active' : ''} ${isDimmed ? 'dimmed' : ''}`}
                  onClick={() => onFilterChange(isSelected ? null : item.key)}
                  aria-pressed={isSelected}
                >
                  <span className="legend-dot" style={{ backgroundColor: item.color }} />
                  <span className="legend-label">{item.label}</span>
                </button>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

export default MapControls
