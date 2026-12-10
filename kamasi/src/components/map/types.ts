export type MapProviderId = "leaflet" | "mapbox";

export interface VolcanoMapMarker {
  code: string;
  name: string;
  lat: number;
  lon: number;
  statusLevel: number;
  statusText: string;
  statusSince: string | null;
  kab: string | null;
  prov: string | null;
  rekomendasi?: string | null;
}

export interface QuakeMapMarker {
  id: string;
  judul: string;
  lat: number;
  lon: number;
  magnitude: number | null;
  kedalamanKm: number | null;
  berpotensiTsunami: boolean;
  localDatetime: string | null;
  kotaTerdekat: string | null;
}

export interface GroundMovementMapMarker {
  id: string;
  judul: string;
  lat: number;
  lon: number;
  provinsi: string | null;
  kabupatenKota: string | null;
  localDatetime: string | null;
}

export interface ShelterMapMarker {
  id: string;
  name: string;
  type: string;
  address: string;
  lat: number;
  lng: number;
  source: string;
  verifiedAt: string;
}

export interface GeohazardMapProps {
  center?: [number, number];
  zoom?: number;
  heightClassName?: string;
  volcanoes: VolcanoMapMarker[];
  quakes?: QuakeMapMarker[];
  groundMovements?: GroundMovementMapMarker[];
  shelters?: ShelterMapMarker[];
  selectedCoord?: { lat: number; lng: number } | null;
  showVolcanoes?: boolean;
  showQuakes?: boolean;
  showGroundMovements?: boolean;
  showShelters?: boolean;
  showWmsLayer?: boolean;
  wmsLayers?: string;
  onCoordinatePick?: (lat: number, lng: number) => void;
}
