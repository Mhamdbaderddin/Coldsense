import { useEffect, useRef, useState } from 'react'
import { CircleMarker, MapContainer, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import { TONE_COLOR } from '../ui/labels'
import 'leaflet/dist/leaflet.css'

type Hit = { label: string; lat: number; lng: number; area: string }

function ClickCatch({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(event) {
      onPick(event.latlng.lat, event.latlng.lng)
    },
  })
  return null
}

function MoveTo({ lat, lng }: { lat: number; lng: number }) {
  const map = useMap()
  useEffect(() => {
    map.setView([lat, lng], Math.max(map.getZoom(), 12))
  }, [map, lat, lng])
  return null
}

function shortArea(row: {
  display_name?: string
  address?: Record<string, string>
}): string {
  const address = row.address ?? {}
  const place =
    address.city ||
    address.town ||
    address.village ||
    address.suburb ||
    address.municipality ||
    address.county ||
    ''
  if (place) {
    return place
  }
  const name = String(row.display_name ?? '')
  return name.split(',')[0]?.trim() || 'Lebanon'
}

async function searchLebanon(text: string): Promise<Hit[]> {
  const response = await fetch(
    `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&countrycodes=lb&limit=5&q=${encodeURIComponent(text)}`,
    { headers: { Accept: 'application/json' } },
  )
  if (!response.ok) {
    throw new Error('search failed')
  }
  const rows = (await response.json()) as {
    display_name?: string
    lat?: string
    lon?: string
    address?: Record<string, string>
  }[]
  return rows.flatMap((row) => {
    const lat = Number(row.lat)
    const lng = Number(row.lon)
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return []
    }
    return [
      {
        label: String(row.display_name ?? 'Place'),
        lat,
        lng,
        area: shortArea(row),
      },
    ]
  })
}

async function areaName(lat: number, lng: number): Promise<string> {
  const response = await fetch(
    `https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&lat=${lat}&lon=${lng}`,
    { headers: { Accept: 'application/json' } },
  )
  if (!response.ok) {
    return 'Lebanon'
  }
  const row = (await response.json()) as {
    display_name?: string
    address?: Record<string, string>
  }
  return shortArea(row)
}

export function PlacePicker({
  latitude,
  longitude,
  area,
  onPick,
}: {
  latitude: number | null
  longitude: number | null
  area: string
  onPick: (latitude: number, longitude: number, area: string) => void
}) {
  const [query, setQuery] = useState('')
  const [hits, setHits] = useState<Hit[]>([])
  const [searchError, setSearchError] = useState('')
  const [searching, setSearching] = useState(false)
  const onPickRef = useRef(onPick)
  onPickRef.current = onPick
  const center: [number, number] =
    latitude !== null && longitude !== null ? [latitude, longitude] : [33.89, 35.5]

  async function choose(lat: number, lng: number, knownArea?: string) {
    const roundedLat = Number(lat.toFixed(5))
    const roundedLng = Number(lng.toFixed(5))
    const nextArea = knownArea || (await areaName(roundedLat, roundedLng).catch(() => 'Lebanon'))
    onPick(roundedLat, roundedLng, nextArea)
    setHits([])
  }

  async function runSearch(text: string) {
    const trimmed = text.trim()
    if (trimmed.length < 2) {
      setHits([])
      setSearchError(trimmed ? 'Type a city or village.' : '')
      return
    }
    setSearching(true)
    setSearchError('')
    try {
      const next = await searchLebanon(trimmed)
      setHits(next)
      if (next.length === 0) {
        setSearchError('No match in Lebanon. Click the map instead.')
      }
    } catch {
      setHits([])
      setSearchError('Search is unavailable. Click the map or use your location.')
    } finally {
      setSearching(false)
    }
  }

  useEffect(() => {
    if (query.trim().length < 2) {
      return
    }
    const timer = window.setTimeout(() => {
      void runSearch(query)
    }, 400)
    return () => window.clearTimeout(timer)
  }, [query])

  useEffect(() => {
    if (area || latitude === null || longitude === null) {
      return
    }
    let cancel = false
    void areaName(latitude, longitude)
      .then((name) => {
        if (!cancel && name) {
          onPickRef.current(latitude, longitude, name)
        }
      })
      .catch(() => undefined)
    return () => {
      cancel = true
    }
  }, [area, latitude, longitude])

  function useMyLocation() {
    if (!navigator.geolocation) {
      setSearchError('This browser cannot read your location. Search or click the map.')
      return
    }
    setSearching(true)
    setSearchError('')
    navigator.geolocation.getCurrentPosition(
      (position) => {
        void choose(position.coords.latitude, position.coords.longitude).finally(() =>
          setSearching(false),
        )
      },
      () => {
        setSearching(false)
        setSearchError('Location was blocked. Search for a city or click the map.')
      },
      { enableHighAccuracy: true, timeout: 8000 },
    )
  }

  return (
    <div className="picker">
      <div className="picker-search">
        <label>
          City or village
          <input
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              if (!event.target.value) {
                setHits([])
                setSearchError('')
              }
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                void runSearch(query)
              }
            }}
            placeholder="Tripoli"
            autoComplete="off"
          />
        </label>
        <button type="button" className="button button-quiet" disabled={searching} onClick={() => void runSearch(query)}>
          {searching ? 'Searching' : 'Search'}
        </button>
      </div>
      {searchError ? <p className="quiet">{searchError}</p> : null}
      {hits.length > 0 ? (
        <ul className="hits">
          {hits.map((hit) => (
            <li key={`${hit.lat}-${hit.lng}`}>
              <button type="button" onClick={() => void choose(hit.lat, hit.lng, hit.area)}>
                {hit.label}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <button type="button" className="button button-quiet button-small" onClick={useMyLocation}>
        Use my location
      </button>
      <MapContainer center={center} zoom={latitude === null ? 8 : 13} className="map map-small">
        <TileLayer attribution="&copy; OpenStreetMap" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        <ClickCatch onPick={(lat, lng) => void choose(lat, lng)} />
        {latitude !== null && longitude !== null ? (
          <>
            <MoveTo lat={latitude} lng={longitude} />
            <CircleMarker
              center={[latitude, longitude]}
              radius={11}
              pathOptions={{ color: '#ffffff', weight: 3, fillColor: TONE_COLOR.waiting, fillOpacity: 1 }}
            />
          </>
        ) : null}
      </MapContainer>
      <p className="quiet">
        {area
          ? `Near ${area}. Click the map to move the pin.`
          : latitude !== null && longitude !== null
            ? 'Pin set. Click the map to move it.'
            : 'Search, use your location, or click the map to set the pin.'}
      </p>
    </div>
  )
}
