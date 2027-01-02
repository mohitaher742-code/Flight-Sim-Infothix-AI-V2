import a320Thumb from '../assets/images/a320neo_studio_thumb_1798836087686.jpg';
import b737Thumb from '../assets/images/b737max_studio_thumb_1798836097484.jpg';
import type { AircraftSpec, LocationPreset } from '../types/flight';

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
 * Selectable aircraft models (sharing identical physics, gear retraction,
 * wheel rotation, daytime outdoor lighting, and camera behavior).
 */
export const AIRCRAFT_SPECS: AircraftSpec[] = [
  {
    id: 'a320neo',
    modelUrl: '/models/lufthansa_airbus_a320-271n.glb',
    thumbnailUrl: a320Thumb,
    name: 'Airbus A320-271N',
    shortName: 'A320neo',
    registration: 'N320AS',
    lengthM: 37.57,
    wingspanM: 35.8,
    heightM: 11.76,
    cockpitOffset: [15.2, 0, 4.35],
  },
  {
    id: 'b737max',
    modelUrl: '/models/air_canada_boeing_737_8_max.glb',
    thumbnailUrl: b737Thumb,
    name: 'Boeing 737-8 MAX',
    shortName: '737-8 MAX',
    registration: 'C-FMAX',
    lengthM: 39.52,
    wingspanM: 35.92,
    heightM: 12.3,
    cockpitOffset: [16.1, 0, 4.25],
  },
];

export const DEFAULT_AIRCRAFT: AircraftSpec = AIRCRAFT_SPECS[0];
export const AIRCRAFT_SPEC: AircraftSpec = DEFAULT_AIRCRAFT;
