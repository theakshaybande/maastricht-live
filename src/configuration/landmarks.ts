import type { LandmarkPreset } from '../types/map';
import { MAASTRICHT_DEFAULT_VIEWPORT } from './maastrichtConfig';

/**
 * Curated Maastricht landmarks with coordinates verified against OpenStreetMap
 * (Nominatim / OSM object lookup). Styled map overlays use simplified
 * illustrative 3D extrusions anchored to these coordinates rather than measured
 * architectural CAD models.
 */
export const MAASTRICHT_LANDMARKS: ReadonlyArray<LandmarkPreset> = [
  {
    id: 'overview',
    name: 'Maastricht Center',
    shortName: 'Maastricht',
    category: 'overview',
    subtitle: 'Historic heart of Maastricht, its bridges, and the turquoise Maas',
    coordinates: MAASTRICHT_DEFAULT_VIEWPORT.center,
    zoom: MAASTRICHT_DEFAULT_VIEWPORT.zoom,
    pitch: MAASTRICHT_DEFAULT_VIEWPORT.pitch,
    bearing: MAASTRICHT_DEFAULT_VIEWPORT.bearing,
  },
  {
    id: 'sint-servaasbrug',
    name: 'Sint Servaasbrug',
    shortName: 'Servaasbrug',
    category: 'bridge',
    subtitle: '13th-century stone arch bridge linking Binnenstad and Wyck across the Maas',
    // Verified OSM relation/9168318 midpoint over the Maas
    coordinates: { lat: 50.84942, lng: 5.69595 },
    zoom: 16.8,
    pitch: 48,
    bearing: -28,
  },
  {
    id: 'hoge-brug',
    name: 'Hoge Brug',
    shortName: 'Hoge Brug',
    category: 'bridge',
    subtitle: 'Arched steel pedestrian and cycling bridge linking Céramique to the old city',
    // Verified OSM way/543655167
    coordinates: { lat: 50.84621, lng: 5.69727 },
    zoom: 16.9,
    pitch: 48,
    bearing: -22,
  },
  {
    id: 'basilica-saint-servatius',
    name: 'Basilica of Saint Servatius',
    shortName: 'St. Servatius',
    category: 'landmark',
    subtitle: 'Romanesque limestone basilica and monumental westwork overlooking the Vrijthof',
    // Verified OSM relation/10150897 (Sint-Servaasbasiliek)
    coordinates: { lat: 50.84899, lng: 5.68739 },
    zoom: 17.1,
    pitch: 48,
    bearing: 24,
  },
  {
    id: 'sint-janskerk',
    name: 'Sint-Janskerk',
    shortName: 'Sint-Janskerk',
    category: 'landmark',
    subtitle: 'Gothic church with Maastricht’s iconic red tower standing beside Saint Servatius on the Vrijthof',
    // Verified OSM way/275825565 (Sint-Janskerk, Vrijthof)
    coordinates: { lat: 50.84839, lng: 5.68757 },
    zoom: 17.2,
    pitch: 48,
    bearing: 24,
  },
  {
    id: 'vrijthof',
    name: 'Vrijthof',
    shortName: 'Vrijthof',
    category: 'square',
    subtitle: 'Grand linden-framed civic square at the cultural heart of Maastricht',
    // Verified OSM way/649265816
    coordinates: { lat: 50.84907, lng: 5.68863 },
    zoom: 16.8,
    pitch: 46,
    bearing: 16,
  },
  {
    id: 'maastricht-station',
    name: 'Maastricht Railway Station',
    shortName: 'Station',
    category: 'landmark',
    subtitle: '1915 brick rail gateway with square clock tower at the eastern edge of Wyck',
    // Verified OSM way/276401124 (Station Maastricht)
    coordinates: { lat: 50.84972, lng: 5.70545 },
    zoom: 16.5,
    pitch: 46,
    bearing: -38,
  },
  {
    id: 'bonnefantenmuseum',
    name: 'Bonnefantenmuseum',
    shortName: 'Bonnefanten',
    category: 'landmark',
    subtitle: 'Aldo Rossi riverside museum topped by its distinctive zinc cupola',
    // Verified OSM node/2809857335
    coordinates: { lat: 50.84248, lng: 5.70134 },
    zoom: 16.8,
    pitch: 48,
    bearing: -36,
  },
  {
    id: 'onze-lieve-vrouweplein',
    name: 'Onze-Lieve-Vrouweplein',
    shortName: 'OLV-Plein',
    category: 'square',
    subtitle: 'Shaded terrace square beside the fortified twin-tower Basilica of Our Lady',
    // Verified OSM way/343920568
    coordinates: { lat: 50.84749, lng: 5.69298 },
    zoom: 17.0,
    pitch: 47,
    bearing: -14,
  },
  {
    id: 'markt',
    name: 'Markt & Town Hall',
    shortName: 'Markt',
    category: 'square',
    subtitle: 'Pieter Post’s 1664 classical limestone Stadhuis and bell cupola on the market square',
    // Verified OSM node/13719180437 (Stadhuis Maastricht, Markt 78)
    coordinates: { lat: 50.85135, lng: 5.69137 },
    zoom: 17.0,
    pitch: 47,
    bearing: 12,
  },
  {
    id: 'helpoort',
    name: 'Helpoort',
    shortName: 'Helpoort',
    category: 'landmark',
    subtitle: 'Built in 1229 — oldest surviving medieval twin-tower city gate in the Netherlands',
    // Verified OSM way/277218936
    coordinates: { lat: 50.84557, lng: 5.69445 },
    zoom: 17.2,
    pitch: 48,
    bearing: -18,
  },
  {
    id: 'maastricht-university',
    name: 'Maastricht University',
    shortName: 'University',
    category: 'landmark',
    subtitle: 'Historic Minderbroedersberg courtyard and inner-city university heritage building',
    // Verified OSM way/1066422998 (Minderbroedersberg 4-6)
    coordinates: { lat: 50.84721, lng: 5.68595 },
    zoom: 16.9,
    pitch: 46,
    bearing: 18,
  },
];

export function getLandmarkById(id: string): LandmarkPreset | undefined {
  return MAASTRICHT_LANDMARKS.find((item) => item.id === id);
}
