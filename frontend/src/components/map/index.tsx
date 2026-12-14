import { useEffect } from 'react'
import L from 'leaflet'
import { MapContainer as LeafletMap, Marker, Popup, TileLayer, useMap } from 'react-leaflet'

export interface MapPoint {
  position: [number, number]
  label: string
  description?: string
}

function createMarker(className: string) {
  return L.divIcon({ className, html: '<span></span>', iconSize: [24, 24], iconAnchor: [12, 12] })
}

const riderIcon = createMarker('courier-map-marker courier-map-marker-rider')
const destinationIcon = createMarker('courier-map-marker courier-map-marker-destination')

export function RiderMarker({ position, label, description }: MapPoint) {
  return <Marker position={position} icon={riderIcon}><Popup><strong>{label}</strong>{description && <div>{description}</div>}</Popup></Marker>
}

export function DestinationMarker({ position, label, description }: MapPoint) {
  return <Marker position={position} icon={destinationIcon}><Popup><strong>{label}</strong>{description && <div>{description}</div>}</Popup></Marker>
}

function FitMapBounds({ points }: { points: MapPoint[] }) {
  const map = useMap()
  const signature = points.map(({ position }) => position.join(',')).join('|')
  useEffect(() => {
    if (points.length > 1) map.fitBounds(points.map((point) => point.position), { padding: [32, 32] })
    else if (points[0]) map.setView(points[0].position, 13)
  }, [map, signature])
  return null
}

export function MapContainer({
  center,
  zoom = 12,
  riders = [],
  destinations = [],
  className = '',
}: {
  center: [number, number]
  zoom?: number
  riders?: MapPoint[]
  destinations?: MapPoint[]
  className?: string
}) {
  const points = [...riders, ...destinations]
  return (
    <div className={`h-80 overflow-hidden rounded-xl border border-default ${className}`}>
      <LeafletMap center={center} zoom={zoom} scrollWheelZoom={false} className="h-full w-full">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitMapBounds points={points} />
        {riders.map((point) => <RiderMarker key={`${point.label}-${point.position.join(',')}`} {...point} />)}
        {destinations.map((point) => <DestinationMarker key={`${point.label}-${point.position.join(',')}`} {...point} />)}
      </LeafletMap>
    </div>
  )
}
