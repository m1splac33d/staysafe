import type { AggregateFeature, PublicIncident } from '../../../../packages/shared/types';

export const CRITICAL_CATEGORY_CODES = new Set([
  'sexual_offenses_harassment',
  'domestic_violence_family',
  'offenses_against_minors',
]);

export interface QuickZoneTarget {
  id: string;
  label: string;
  center: [number, number]; // [lon, lat]
  zoom: number;
}

export const PILOT_QUICK_ZONES: QuickZoneTarget[] = [
  { id: 'all', label: 'All Greater Kolkata (Pilot Overview)', center: [88.385, 22.565], zoom: 11.4 },
  { id: 'ward_kmc_central', label: 'Kolkata Central (B.B.D. Bagh / Esplanade)', center: [88.3512, 22.5718], zoom: 13.6 },
  { id: 'ward_kmc_north', label: 'Kolkata North (Shyambazar / Hatibagan)', center: [88.3712, 22.6015], zoom: 13.5 },
  { id: 'ward_kmc_south', label: 'Kolkata South (Ballygunge / Gariahat)', center: [88.365, 22.528], zoom: 13.5 },
  { id: 'ward_kmc_port', label: 'Kolkata Port & Kidderpore', center: [88.32, 22.535], zoom: 13.5 },
  { id: 'ward_saltlake_sector5', label: 'Bidhannagar Sector V IT Hub', center: [88.4344, 22.5768], zoom: 13.6 },
  { id: 'ward_newtown_actionarea1', label: 'New Town Action Area 1', center: [88.472, 22.589], zoom: 13.6 },
  { id: 'ward_howrah_station', label: 'Howrah Station & Riverfront', center: [88.341, 22.586], zoom: 13.8 },
];

export function isIncidentLocationSuppressed(inc: PublicIncident): boolean {
  return (
    CRITICAL_CATEGORY_CODES.has(inc.category_code) ||
    inc.sensitivity_tier === 'critical' ||
    inc.spatial_precision === 'exact_suppressed' ||
    inc.latitude === null ||
    inc.longitude === null ||
    typeof inc.latitude !== 'number' ||
    typeof inc.longitude !== 'number'
  );
}

export interface PrivacySafeMapData {
  incidentsGeoJson: {
    type: 'FeatureCollection';
    features: Array<{
      type: 'Feature';
      id: string;
      geometry: { type: 'Point'; coordinates: [number, number] };
      properties: {
        public_id: string;
        category_name: string;
        is_night: 'night' | 'day' | 'unknown';
        spatial_precision: string;
        is_zone_suppressed: boolean;
      };
    }>;
  };
  aggregatesGeoJson: {
    type: 'FeatureCollection';
    features: Array<{
      type: 'Feature';
      id: string;
      geometry: AggregateFeature['geometry'];
      properties: AggregateFeature['properties'] & { label: string };
    }>;
  };
  plottableCount: number;
  suppressedCount: number;
}

/**
 * Strips all restricted/critical category coordinates completely before passing GeoJSON to MapLibre,
 * and snaps points belonging to small-cell suppressed (<5) wards strictly to generalized ward centroids
 * so zooming or clustering can never expose exact incident locations.
 */
export function buildPrivacySafeMapData(
  incidents: PublicIncident[],
  aggregates: AggregateFeature[]
): PrivacySafeMapData {
  const aggregateByAreaName = new Map<string, AggregateFeature>();
  for (const agg of aggregates) {
    const areaName = (agg.properties.area_name || '').trim().toLowerCase();
    if (areaName) {
      aggregateByAreaName.set(areaName, agg);
    }
  }

  let suppressedCount = 0;
  const incidentFeatures: PrivacySafeMapData['incidentsGeoJson']['features'] = [];

  for (const inc of incidents) {
    if (isIncidentLocationSuppressed(inc)) {
      suppressedCount += 1;
      continue;
    }

    const areaKey = (inc.administrative_area_name || '').trim().toLowerCase();
    const matchedAgg = aggregateByAreaName.get(areaKey);
    const zoneSuppressed = Boolean(matchedAgg?.properties.is_suppressed);

    let lon = inc.longitude as number;
    let lat = inc.latitude as number;
    let precisionLabel: string = inc.spatial_precision;

    if (zoneSuppressed && matchedAgg && Array.isArray(matchedAgg.geometry.coordinates)) {
      lon = Number(matchedAgg.geometry.coordinates[0]);
      lat = Number(matchedAgg.geometry.coordinates[1]);
      precisionLabel = 'ward_centroid (<5 cell)';
    }

    incidentFeatures.push({
      type: 'Feature',
      id: inc.public_id,
      geometry: {
        type: 'Point',
        coordinates: [lon, lat],
      },
      properties: {
        public_id: inc.public_id,
        category_name: inc.category_name,
        is_night: inc.is_night === true ? 'night' : inc.is_night === false ? 'day' : 'unknown',
        spatial_precision: precisionLabel,
        is_zone_suppressed: zoneSuppressed,
      },
    });
  }

  return {
    incidentsGeoJson: {
      type: 'FeatureCollection',
      features: incidentFeatures,
    },
    aggregatesGeoJson: {
      type: 'FeatureCollection',
      features: aggregates.map((agg) => ({
        type: 'Feature',
        id: agg.id,
        geometry: agg.geometry,
        properties: {
          ...agg.properties,
          label: String(agg.properties.total_count),
        },
      })),
    },
    plottableCount: incidentFeatures.length,
    suppressedCount,
  };
}
