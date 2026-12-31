import type { LocationPreset } from '../types/flight';

/**
 * Published AIP/FAA WGS-84 runway threshold coordinates, TRUE bearings (aligned
 * exactly with Esri satellite imagery), and real physical runway dimensions.
 */
export const LOCATION_PRESETS: LocationPreset[] = [
  {
    id: 'frankfurt',
    name: 'Frankfurt Intl',
    region: 'Germany · RWY 25C',
    icao: 'EDDF',
    lat: 50.04513,
    lng: 8.58698,
    groundElevationM: 110,
    headingDeg: 249.6,
    runwayLengthM: 4000,
    runwayWidthM: 60,
    cruiseAltitudeM: 3800,
  },
  {
    id: 'san-francisco',
    name: 'San Francisco Intl',
    region: 'USA · RWY 28R',
    icao: 'KSFO',
    lat: 37.61353,
    lng: -122.35714,
    groundElevationM: 4,
    headingDeg: 298.0,
    runwayLengthM: 3618,
    runwayWidthM: 61,
    cruiseAltitudeM: 3200,
  },
  {
    id: 'manhattan',
    name: 'JFK / New York',
    region: 'USA · RWY 31L',
    icao: 'KJFK',
    lat: 40.62799,
    lng: -73.77178,
    groundElevationM: 4,
    headingDeg: 301.0,
    runwayLengthM: 4423,
    runwayWidthM: 61,
    cruiseAltitudeM: 3400,
  },
  {
    id: 'london',
    name: 'London Heathrow',
    region: 'UK · RWY 27L',
    icao: 'EGLL',
    lat: 51.46495,
    lng: -0.43408,
    groundElevationM: 24,
    headingDeg: 267.3,
    runwayLengthM: 3658,
    runwayWidthM: 45,
    cruiseAltitudeM: 3500,
  },
  {
    id: 'tokyo',
    name: 'Tokyo Haneda',
    region: 'Japan · RWY 34R',
    icao: 'RJTT',
    lat: 35.54928,
    lng: 139.80315,
    groundElevationM: 6,
    headingDeg: 330.0,
    runwayLengthM: 3360,
    runwayWidthM: 60,
    cruiseAltitudeM: 3600,
  },
  {
    id: 'zurich-alps',
    name: 'Zurich / Alps',
    region: 'Switzerland · RWY 16',
    icao: 'LSZH',
    lat: 47.47572,
    lng: 8.53616,
    groundElevationM: 432,
    headingDeg: 154.0,
    runwayLengthM: 3700,
    runwayWidthM: 60,
    cruiseAltitudeM: 4400,
  },
];

export const DEFAULT_PRESET: LocationPreset = LOCATION_PRESETS[0];

/**
 * Only aircraft model requested by the user:
 * Unbranded Airbus A320-271N airframe (all white wireframe lines & livery stripped).
 */
export const AIRCRAFT_SPEC = {
  modelUrl: '/models/lufthansa_airbus_a320-271n.glb',
  name: 'Airbus A320-271N',
  registration: 'N320AS',
  lengthM: 37.57,
  wingspanM: 35.8,
  heightM: 11.76,
} as const;
