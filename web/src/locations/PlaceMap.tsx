import { useEffect, type ReactNode } from 'react'
import { CircleMarker, MapContainer, Popup, TileLayer, Tooltip, useMap } from 'react-leaflet'
import { TONE_COLOR, type Tone } from '../ui/labels'
import 'leaflet/dist/leaflet.css'

export type MapPin = {
  id: string
  name: string
  latitude: number
  longitude: number
  tone: Tone
  popup?: ReactNode
}

function FitPins({ pins }: { pins: MapPin[] }) {
  const map = useMap()
  const key = pins.map((pin) => `${pin.id}:${pin.latitude}:${pin.longitude}`).join('|')
  useEffect(() => {
    const spots = key
      .split('|')
      .filter(Boolean)
      .map((part): [number, number] => {
        const [, latitude, longitude] = part.split(':')
        return [Number(latitude), Number(longitude)]
      })
    if (spots.length === 1) {
      map.setView(spots[0], 13)
    } else if (spots.length > 1) {
      map.fitBounds(spots, { padding: [50, 50], maxZoom: 14 })
    }
  }, [map, key])
  return null
}

export function PlaceMap({ pins, small = false }: { pins: MapPin[]; small?: boolean }) {
  return (
    <MapContainer
      center={pins[0] ? [pins[0].latitude, pins[0].longitude] : [33.9, 35.8]}
      zoom={pins.length > 0 ? 12 : 8}
      scrollWheelZoom={!small}
      className={small ? 'map map-small' : 'map'}
    >
      <FitPins pins={pins} />
      <TileLayer attribution="&copy; OpenStreetMap" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
      {pins.map((pin) => (
        <CircleMarker
          key={`${pin.id}-${pin.tone}`}
          center={[pin.latitude, pin.longitude]}
          radius={11}
          pathOptions={{ color: '#ffffff', weight: 3, fillColor: TONE_COLOR[pin.tone], fillOpacity: 1 }}
        >
          {small ? null : (
            <Tooltip permanent direction="right" offset={[12, 0]}>
              {pin.name}
            </Tooltip>
          )}
          {pin.popup ? <Popup>{pin.popup}</Popup> : null}
        </CircleMarker>
      ))}
    </MapContainer>
  )
}
