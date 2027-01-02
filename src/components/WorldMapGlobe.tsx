import { useEffect, useRef } from 'react';
import * as Cesium from 'cesium';
import type { LocationPreset } from '../types/flight';

const ESRI_WORLD_IMAGERY_URL =
  'https://services.arcgisonline.com/arcgis/rest/services/World_Imagery/MapServer';

interface WorldMapGlobeProps {
  airports: LocationPreset[];
  departure: LocationPreset;
  arrival: LocationPreset | null;
  focusAirport: LocationPreset | null;
  onSelectAirport: (preset: LocationPreset) => void;
}

function createPinCanvas(kind: 'default' | 'dep' | 'arr'): HTMLCanvasElement {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  const cx = 32;
  const cy = 32;

  const outerColor =
    kind === 'dep' ? '#22d3ee' : kind === 'arr' ? '#fbbf24' : '#38bdf8';
  const glowColor =
    kind === 'dep'
      ? 'rgba(34, 211, 238, 0.5)'
      : kind === 'arr'
        ? 'rgba(251, 191, 36, 0.5)'
        : 'rgba(56, 189, 248, 0.4)';

  // Outer halo
  const grad = ctx.createRadialGradient(cx, cy, 8, cx, cy, 30);
  grad.addColorStop(0, glowColor);
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, 30, 0, Math.PI * 2);
  ctx.fill();

  // Solid crisp ring matching MSFS World Map icon aesthetic
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cx, cy, kind === 'default' ? 14 : 17, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = outerColor;
  ctx.lineWidth = kind === 'default' ? 5 : 6;
  ctx.beginPath();
  ctx.arc(cx, cy, kind === 'default' ? 11 : 13.5, 0, Math.PI * 2);
  ctx.stroke();

  // Inner dot
  ctx.fillStyle = outerColor;
  ctx.beginPath();
  ctx.arc(cx, cy, kind === 'default' ? 4 : 5.5, 0, Math.PI * 2);
  ctx.fill();

  // Small gold star/badge accent for selected departure/arrival pins
  if (kind !== 'default') {
    ctx.fillStyle = kind === 'dep' ? '#00a8e8' : '#f59e0b';
    ctx.beginPath();
    ctx.arc(46, 16, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0b1118';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  return c;
}

/**
 * Interactive CesiumJS 3D Earth Globe for the World Map flight planner.
 * Cleanly destroys its WebGL context on unmount before launching the flight simulator.
 */
export function WorldMapGlobe({
  airports,
  departure,
  arrival,
  focusAirport,
  onSelectAirport,
}: WorldMapGlobeProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewerRef = useRef<Cesium.Viewer | null>(null);
  const onSelectRef = useRef(onSelectAirport);
  onSelectRef.current = onSelectAirport;

  const pinSpritesRef = useRef<{
    default: HTMLCanvasElement;
    dep: HTMLCanvasElement;
    arr: HTMLCanvasElement;
  } | null>(null);
  const routeEntityRef = useRef<Cesium.Entity | null>(null);
  const pinEntitiesRef = useRef<Map<string, Cesium.Entity>>(new Map());

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    Cesium.Ion.defaultAccessToken = '';
    pinSpritesRef.current = {
      default: createPinCanvas('default'),
      dep: createPinCanvas('dep'),
      arr: createPinCanvas('arr'),
    };

    const viewer = new Cesium.Viewer(container, {
      animation: false,
      baseLayerPicker: false,
      fullscreenButton: false,
      geocoder: false,
      homeButton: false,
      infoBox: false,
      sceneModePicker: false,
      selectionIndicator: false,
      timeline: false,
      navigationHelpButton: false,
      baseLayer: false,
      terrainProvider: new Cesium.EllipsoidTerrainProvider(),
      skyAtmosphere: new Cesium.SkyAtmosphere(),
      requestRenderMode: false,
      shouldAnimate: false,
      contextOptions: {
        webgl: {
          antialias: true,
          alpha: false,
          powerPreference: 'default',
        },
      },
    });
    viewerRef.current = viewer;

    const scene = viewer.scene;
    scene.backgroundColor = Cesium.Color.fromCssColorString('#03050a');
    scene.globe.baseColor = Cesium.Color.fromCssColorString('#0a2342');
    scene.globe.showGroundAtmosphere = true;
    scene.globe.enableLighting = false;
    if (scene.skyAtmosphere) {
      scene.skyAtmosphere.brightnessShift = 0.08;
    }

    // Crisp subtle starfield background canvas on sky
    const ctrl = scene.screenSpaceCameraController;
    ctrl.minimumZoomDistance = 1200000;
    ctrl.maximumZoomDistance = 24000000;

    // Load free no-token Esri World Imagery tiles
    let cancelled = false;
    Cesium.ArcGisMapServerImageryProvider.fromUrl(ESRI_WORLD_IMAGERY_URL, {
      enablePickFeatures: false,
    })
      .then((provider) => {
        if (cancelled || viewer.isDestroyed()) return;
        const layer = viewer.imageryLayers.addImageryProvider(provider, 0);
        layer.brightness = 1.08;
        layer.contrast = 1.06;
        layer.saturation = 1.1;
      })
      .catch(() => {
        // Fallback globe color stays cleanly visible
      });

    // Add interactive airport pins
    const pinMap = new Map<string, Cesium.Entity>();
    for (const ap of airports) {
      const entity = viewer.entities.add({
        id: ap.id,
        position: Cesium.Cartesian3.fromDegrees(ap.lng, ap.lat, 8000),
        billboard: {
          image: pinSpritesRef.current.default,
          width: 30,
          height: 30,
          verticalOrigin: Cesium.VerticalOrigin.CENTER,
          horizontalOrigin: Cesium.HorizontalOrigin.CENTER,
          disableDepthTestDistance: 1000000,
        },
        label: {
          text: ap.icao,
          font: '600 11px "JetBrains Mono", monospace',
          fillColor: Cesium.Color.WHITE,
          outlineColor: Cesium.Color.fromCssColorString('#040812'),
          outlineWidth: 3,
          style: Cesium.LabelStyle.FILL_AND_OUTLINE,
          pixelOffset: new Cesium.Cartesian2(0, 22),
          disableDepthTestDistance: 1000000,
          distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 18500000),
        },
      });
      pinMap.set(ap.id, entity);
    }
    pinEntitiesRef.current = pinMap;

    // Initial globe framing facing Europe/Atlantic/Americas clearly
    viewer.camera.setView({
      destination: Cesium.Cartesian3.fromDegrees(departure.lng - 12, departure.lat - 4, 14500000),
    });

    // Click handler to pick airports directly off the globe
    const handler = new Cesium.ScreenSpaceEventHandler(scene.canvas);
    handler.setInputAction((movement: Cesium.ScreenSpaceEventHandler.PositionedEvent) => {
      const picked = scene.pick(movement.position);
      if (Cesium.defined(picked) && picked.id?.id) {
        const match = airports.find((a) => a.id === picked.id.id);
        if (match) {
          onSelectRef.current(match);
        }
      }
    }, Cesium.ScreenSpaceEventType.LEFT_CLICK);

    const onResize = () => {
      if (!viewer.isDestroyed()) viewer.resize();
    };
    window.addEventListener('resize', onResize);

    return () => {
      cancelled = true;
      window.removeEventListener('resize', onResize);
      handler.destroy();
      try {
        if (!viewer.isDestroyed()) viewer.destroy();
      } catch {
        // Ignore teardown errors
      }
      viewerRef.current = null;
      pinEntitiesRef.current.clear();
      routeEntityRef.current = null;
    };
    // Initialize globe once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update pin styles & curved great-circle route arc when departure/arrival change
  useEffect(() => {
    const viewer = viewerRef.current;
    const sprites = pinSpritesRef.current;
    if (!viewer || viewer.isDestroyed() || !sprites) return;

    for (const [id, entity] of pinEntitiesRef.current.entries()) {
      const isDep = id === departure.id;
      const isArr = arrival?.id === id;
      if (entity.billboard) {
        entity.billboard.image = new Cesium.ConstantProperty(
          isDep ? sprites.dep : isArr ? sprites.arr : sprites.default,
        );
        entity.billboard.width = new Cesium.ConstantProperty(isDep || isArr ? 36 : 28);
        entity.billboard.height = new Cesium.ConstantProperty(isDep || isArr ? 36 : 28);
      }
      if (entity.label) {
        entity.label.fillColor = new Cesium.ConstantProperty(
          isDep
            ? Cesium.Color.fromCssColorString('#67e8f9')
            : isArr
              ? Cesium.Color.fromCssColorString('#fcd34d')
              : Cesium.Color.WHITE,
        );
      }
    }

    if (routeEntityRef.current) {
      viewer.entities.remove(routeEntityRef.current);
      routeEntityRef.current = null;
    }

    if (arrival && arrival.id !== departure.id) {
      // Sample a great-circle arc lifted gracefully above the globe
      const geodesic = new Cesium.EllipsoidGeodesic(
        Cesium.Cartographic.fromDegrees(departure.lng, departure.lat),
        Cesium.Cartographic.fromDegrees(arrival.lng, arrival.lat),
      );
      const totalDistM = geodesic.surfaceDistance;
      const maxArcHeight = Math.min(2200000, Math.max(180000, totalDistM * 0.2));
      const steps = 48;
      const pts: Cesium.Cartesian3[] = [];
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const carto = geodesic.interpolateUsingFraction(t);
        const h = Math.sin(t * Math.PI) * maxArcHeight + 12000;
        pts.push(Cesium.Cartesian3.fromRadians(carto.longitude, carto.latitude, h));
      }

      routeEntityRef.current = viewer.entities.add({
        polyline: {
          positions: pts,
          width: 3,
          material: new Cesium.PolylineDashMaterialProperty({
            color: Cesium.Color.fromCssColorString('#22d3ee'),
            gapColor: Cesium.Color.WHITE.withAlpha(0.18),
            dashLength: 14,
          }),
        },
      });
    }
  }, [departure, arrival]);

  // Smoothly pan globe camera when user searches or selects a departure airport
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || viewer.isDestroyed() || !focusAirport) return;
    viewer.camera.flyTo({
      destination: Cesium.Cartesian3.fromDegrees(focusAirport.lng, focusAirport.lat, 11800000),
      duration: 1.0,
    });
  }, [focusAirport]);

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 w-full h-full touch-none"
      aria-label="Interactive 3D World Map airport selector globe"
    />
  );
}
