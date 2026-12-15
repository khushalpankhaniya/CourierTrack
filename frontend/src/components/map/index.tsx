import { useEffect } from 'react'
import L from 'leaflet'
import { MapContainer as LeafletMap, Marker, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet'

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

function MapClickSelector({ onSelect }: { onSelect: (position: [number, number]) => void }) {
  useMapEvents({
    click(event) {
      onSelect([Number(event.latlng.lat.toFixed(6)), Number(event.latlng.lng.toFixed(6))])
    },
  })
  return null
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

function CenterOnLocation({ position }: { position: [number, number] }) {
  const map = useMap()
  useEffect(() => {
    map.setView(position, Math.max(map.getZoom(), 15), { animate: true })
  }, [map, position[0], position[1]])
  return null
}

function SelectableLocationMarker({
  position,
  onPositionSelect,
}: {
  position: [number, number]
  onPositionSelect: (position: [number, number]) => void
}) {
  return (
    <Marker
      position={position}
      icon={destinationIcon}
      draggable
      eventHandlers={{
        dragend(event) {
          const marker = event.target as L.Marker
          const selected = marker.getLatLng()
          onPositionSelect([
            Number(selected.lat.toFixed(6)),
            Number(selected.lng.toFixed(6)),
          ])
        },
      }}
    >
      <Popup>Selected delivery location</Popup>
    </Marker>
  )
}

export function MapContainer({
  center,
  zoom = 12,
  riders = [],
  destinations = [],
  className = '',
  selectedPosition,
  onPositionSelect,
}: {
  center: [number, number]
  zoom?: number
  riders?: MapPoint[]
  destinations?: MapPoint[]
  className?: string
  selectedPosition?: [number, number] | null
  onPositionSelect?: (position: [number, number]) => void
}) {
  const points = [
    ...riders,
    ...destinations,
    ...(selectedPosition
      ? [{ position: selectedPosition, label: 'Selected destination' }]
      : []),
  ]
  return (
    <div className={`h-80 overflow-hidden rounded-xl border border-default ${className}`}>
      <LeafletMap center={center} zoom={zoom} scrollWheelZoom={false} className="h-full w-full">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitMapBounds points={points} />
        {onPositionSelect && <MapClickSelector onSelect={onPositionSelect} />}
        {riders.map((point) => <RiderMarker key={`${point.label}-${point.position.join(',')}`} {...point} />)}
        {destinations.map((point) => <DestinationMarker key={`${point.label}-${point.position.join(',')}`} {...point} />)}
        {selectedPosition && <DestinationMarker position={selectedPosition} label="Delivery destination" />}
      </LeafletMap>
    </div>
  )
}

export function LocationPickerMap({
  position,
  tileApiKey,
  onPositionSelect,
  onTileError,
}: {
  position: [number, number]
  tileApiKey: string
  onPositionSelect: (position: [number, number]) => void
  onTileError?: () => void
}) {
  const tileUrl = `https://maps.geoapify.com/v1/tile/osm-carto/{z}/{x}/{y}.png?apiKey=${encodeURIComponent(tileApiKey)}`
  return (
    <div className="h-80 overflow-hidden rounded-xl border border-default">
      <LeafletMap center={position} zoom={15} scrollWheelZoom className="h-full w-full">
        <TileLayer
          attribution='&copy; <a href="https://www.geoapify.com/">Geoapify</a> | &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url={tileUrl}
          eventHandlers={{ tileerror: () => onTileError?.() }}
        />
        <CenterOnLocation position={position} />
        <MapClickSelector onSelect={onPositionSelect} />
        <SelectableLocationMarker position={position} onPositionSelect={onPositionSelect} />
      </LeafletMap>
    </div>
  )
}
