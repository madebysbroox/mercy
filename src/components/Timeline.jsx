import { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import './Timeline.css'

function getDataYearRange(pointsData) {
  if (!pointsData || pointsData.length === 0) return { min: 30, max: 2020 }

  const years = pointsData
    .map((point) => {
      if (point.year) return point.year
      if (point.yearDisplay) {
        const match = point.yearDisplay.match(/\d+/)
        return match ? parseInt(match[0], 10) : null
      }
      return null
    })
    .filter((year) => year && year > 0)

  if (years.length === 0) return { min: 30, max: 2020 }

  const min = Math.min(...years)
  const max = Math.max(...years)
  const padding = (max - min) * 0.05

  return {
    min: Math.max(1, Math.floor((min - padding) / 10) * 10),
    max: Math.ceil((max + padding) / 10) * 10,
  }
}

const LAYER_RANGES = {
  jesus: { min: 0, max: 50, step: 1 },
  marian: { min: 40, max: 2000, step: 10 },
  mass: { min: 30, max: 1100, step: 10 },
  spread: { min: 30, max: 1920, step: 20 },
}

function formatYear(year) {
  if (year < 100) return `AD ${year}`
  if (year < 1000) return `${year} AD`
  return `${year}`
}

function Timeline({
  pointsData,
  activeLayer,
  onTimeRangeChange,
  onBeginTour,
  hidden = false,
  className = '',
}) {
  const layerConfig = LAYER_RANGES[activeLayer] || LAYER_RANGES.spread
  const dataRange = useMemo(() => getDataYearRange(pointsData), [pointsData])

  const minYear = Math.min(layerConfig.min, dataRange.min)
  const maxYear = Math.max(layerConfig.max, dataRange.max)

  const [timeRange, setTimeRange] = useState([minYear, maxYear])
  const [isPlaying, setIsPlaying] = useState(false)
  const [playSpeed, setPlaySpeed] = useState(1)
  const timeRangeRef = useRef(timeRange)

  useEffect(() => {
    timeRangeRef.current = timeRange
  }, [timeRange])

  useEffect(() => {
    if (!isPlaying) return

    const interval = setInterval(() => {
      const [currentMin, currentMax] = timeRangeRef.current
      const step = layerConfig.step * playSpeed
      const newMax = Math.min(currentMax + step, maxYear)

      if (newMax >= maxYear) {
        setTimeRange([currentMin, maxYear])
        setIsPlaying(false)
        return
      }

      const windowSize = Math.min(350, (maxYear - minYear) * 0.35)
      const newMin = Math.max(minYear, newMax - windowSize)
      setTimeRange([newMin, newMax])
    }, 400 / playSpeed)

    return () => clearInterval(interval)
  }, [isPlaying, playSpeed, minYear, maxYear, layerConfig.step])

  useEffect(() => {
    const isFullRange = timeRange[0] <= minYear && timeRange[1] >= maxYear
    onTimeRangeChange?.(isFullRange ? null : timeRange)
  }, [timeRange, minYear, maxYear, onTimeRangeChange])

  const handleRangeChange = useCallback((newRange) => {
    setTimeRange(newRange)
    setIsPlaying(false)
  }, [])

  const togglePlay = () => {
    if (isPlaying) {
      setIsPlaying(false)
      return
    }
    if (timeRange[1] >= maxYear) {
      const windowSize = Math.min(200, (maxYear - minYear) * 0.2)
      setTimeRange([minYear, Math.min(maxYear, minYear + windowSize)])
    }
    setIsPlaying(true)
  }

  const reset = () => {
    setTimeRange([minYear, maxYear])
    setIsPlaying(false)
  }

  const markers = useMemo(() => {
    const span = maxYear - minYear
    let interval
    if (span <= 50) interval = 10
    else if (span <= 200) interval = 25
    else if (span <= 500) interval = 50
    else if (span <= 1000) interval = 100
    else interval = 250

    const list = []
    for (let year = Math.ceil(minYear / interval) * interval; year <= maxYear; year += interval) {
      list.push(year)
    }
    return list
  }, [minYear, maxYear])

  const filteredCount = useMemo(
    () =>
      pointsData.filter((point) => {
        const year =
          point.year || (point.yearDisplay ? parseInt(point.yearDisplay.match(/\d+/)?.[0], 10) : null)
        return year && year >= timeRange[0] && year <= timeRange[1]
      }).length,
    [pointsData, timeRange],
  )

  if (activeLayer === 'jesus') return null

  return (
    <div className={`timeline ${className} ${hidden ? 'timeline-hidden' : ''}`}>
      <div className="timeline-header">
        <div className="timeline-title">
          Timeline &middot; {formatYear(timeRange[0])} &ndash; {formatYear(timeRange[1])}
        </div>
        <div className="timeline-count">
          {filteredCount} of {pointsData.length} events
        </div>
      </div>

      <div className="timeline-controls">
        <button
          type="button"
          className={`timeline-play-btn ${isPlaying ? 'playing' : ''}`}
          onClick={togglePlay}
          title={isPlaying ? 'Pause' : 'Play through time'}
          aria-label={isPlaying ? 'Pause timeline' : 'Play timeline'}
        >
          {isPlaying ? '❚❚' : '▶'}
        </button>

        <div className="timeline-speed">
          <label htmlFor="timeline-speed-select">Speed:</label>
          <select
            id="timeline-speed-select"
            value={playSpeed}
            onChange={(e) => setPlaySpeed(Number(e.target.value))}
          >
            <option value={0.5}>0.5x</option>
            <option value={1}>1x</option>
            <option value={2}>2x</option>
            <option value={3}>3x</option>
          </select>
        </div>

        <button
          type="button"
          className="timeline-reset-btn"
          onClick={reset}
          title="Show all events"
        >
          Reset
        </button>

        {onBeginTour && (
          <button
            type="button"
            className="timeline-tour-btn"
            onClick={onBeginTour}
            title="Step through each location in order"
          >
            Begin Tour &rarr;
          </button>
        )}
      </div>

      <div className="timeline-slider-container">
        <div className="timeline-markers">
          {markers.map((year) => (
            <div
              key={year}
              className="timeline-marker"
              style={{ left: `${((year - minYear) / (maxYear - minYear)) * 100}%` }}
            >
              <div className="timeline-marker-line" />
              <div className="timeline-marker-label">{formatYear(year)}</div>
            </div>
          ))}
        </div>

        <DualRangeSlider
          min={minYear}
          max={maxYear}
          value={timeRange}
          onChange={handleRangeChange}
          step={layerConfig.step}
        />
      </div>
    </div>
  )
}

function DualRangeSlider({ min, max, value, onChange, step = 1 }) {
  const [minVal, maxVal] = value

  const handleMinChange = (e) => {
    const val = Math.min(Number(e.target.value), maxVal - step)
    onChange([val, maxVal])
  }

  const handleMaxChange = (e) => {
    const val = Math.max(Number(e.target.value), minVal + step)
    onChange([minVal, val])
  }

  const minPercent = ((minVal - min) / (max - min)) * 100
  const maxPercent = ((maxVal - min) / (max - min)) * 100

  return (
    <div className="dual-range-slider">
      <input
        type="range"
        min={min}
        max={max}
        value={minVal}
        step={step}
        onChange={handleMinChange}
        className="range-slider range-slider-min"
        aria-label="Start year"
      />
      <input
        type="range"
        min={min}
        max={max}
        value={maxVal}
        step={step}
        onChange={handleMaxChange}
        className="range-slider range-slider-max"
        aria-label="End year"
      />

      <div className="range-track">
        <div
          className="range-track-highlight"
          style={{
            left: `${minPercent}%`,
            width: `${maxPercent - minPercent}%`,
          }}
        />
      </div>

      <div className="range-thumb range-thumb-min" style={{ left: `${minPercent}%` }} />
      <div className="range-thumb range-thumb-max" style={{ left: `${maxPercent}%` }} />
    </div>
  )
}

export default Timeline
