/**
 * Bengal Safety Map - Shared Type Definitions
 */

export type CaseEventStatus =
  | 'reported'
  | 'fir_registered'
  | 'investigation'
  | 'chargesheet'
  | 'trial'
  | 'convicted'
  | 'acquitted'
  | 'case_closed_untraced'
  | 'unknown';

export type TimeFilter = 'all' | 'night' | 'day';

export type TimePrecision = 'exact' | 'hour_only' | 'date_only' | 'month_only' | 'unknown';

export type SensitivityTier = 'standard' | 'high' | 'critical';

export type SpatialPrecision = 'exact_suppressed' | 'hex_500m' | 'ward_centroid' | 'district_centroid';

export interface PilotAreaConfig {
  area_code: string;
  area_name: string;
  center_lat: number;
  center_lon: number;
  default_zoom: number;
  bbox: number[];
}

export interface TemporalPolicyConfig {
  timezone: string;
  night_start_hour: number;
  night_end_hour: number;
  night_definition_label: string;
  missing_time_policy: string;
}

export interface SystemMetadata {
  app_name: string;
  version: string;
  environment: string;
  active_release_version: string;
  data_cutoff: string;
  pilot_area: PilotAreaConfig;
  temporal_policy: TemporalPolicyConfig;
  disclaimer: string;
  emergency_notice: string;
  privacy_safeguards: Record<string, unknown>;
}

export interface SourceMetadata {
  id: string;
  name: string;
  organization: string;
  source_type: string; // official, court, civic, media_evidence, synthetic_demo
  status: 'unconfigured' | 'disabled' | 'active_pilot' | 'synthetic_demo';
  canonical_url: string;
  license_terms: string;
  coverage_jurisdiction: string;
  coverage_period: string;
  verification_status: 'unverified' | 'reviewed' | 'verified' | 'rejected' | 'superseded';
}

export interface AdministrativeArea {
  id: string;
  name: string;
  parent_id?: string | null;
  area_type: string;
  center_lat: number;
  center_lon: number;
  population_2011?: number | null;
}

export interface CaseEvent {
  id: string;
  event_order: number;
  status: CaseEventStatus;
  status_label: string;
  effective_date: string;
  effective_date_precision: TimePrecision;
  recorded_at: string;
  source_id: string;
  source_name: string;
  source_url: string;
  source_excerpt?: string;
  is_guilt_finding: boolean;
  notes?: string;
}

export interface CaseDetail {
  id: string;
  public_id: string;
  category_code: string;
  category_name: string;
  primary_area_name: string;
  jurisdiction_name: string;
  current_status: CaseEventStatus;
  current_status_label: string;
  is_guilt_proven: boolean;
  disclaimer: string;
  timeline: CaseEvent[];
}

export interface PublicIncident {
  id?: string;
  public_id: string;
  category_code: string;
  category_name: string;
  sensitivity_tier: SensitivityTier;
  occurred_at: string | null;
  occurred_time_precision: TimePrecision;
  is_night: boolean | null;
  reported_at: string | null;
  published_at: string | null;
  latitude: number | null; // null if strictly suppressed
  longitude: number | null; // null if strictly suppressed
  spatial_precision: SpatialPrecision;
  administrative_area_name: string;
  district_name: string;
  source_name: string;
  source_url: string;
  source_verification: string;
  has_case_timeline: boolean;
  case_public_id?: string | null;
  is_synthetic: boolean;
}

export interface AreaSummary {
  area_id: string;
  area_name: string;
  area_type: string;
  district_name: string;
  total_records: number | string;
  night_records: number | string;
  day_records: number | string;
  unknown_time_records: number | string;
  night_time_share_pct: number | null;
  unknown_time_pct: number | null;
  is_suppressed?: boolean;
  available_court_outcomes_count: number;
  sources_count: number;
  freshness_latest_record: string;
  data_cutoff_date: string;
  denominator_used: string | null;
  rate_per_capita: number | null;
  uncertainty_notes: string[];
  caveats: string[];
}

export interface SpatialAggregateCell {
  cell_id: string;
  geometry: {
    type: 'Polygon' | 'Point';
    coordinates: number[] | number[][][];
  };
  total_count: number | string; // "<5" if suppressed
  night_count: number | string;
  day_count: number | string;
  unknown_time_count: number | string;
  is_suppressed: boolean;
  dominant_category?: string | null;
}

export interface AggregateFeature {
  type: 'Feature';
  id: string;
  geometry: {
    type: 'Polygon' | 'Point';
    coordinates: number[] | number[][][];
  };
  properties: {
    cell_id: string;
    area_id?: string;
    area_name?: string;
    total_count: number | string;
    night_count: number | string;
    day_count: number | string;
    unknown_time_count: number | string;
    is_suppressed: boolean;
    dominant_category?: string | null;
  };
}

export interface AggregateFeatureCollection {
  type: 'FeatureCollection';
  features: AggregateFeature[];
  metadata?: Record<string, unknown>;
}

export interface OfflinePackageMeta {
  package_id: string;
  area_code: string;
  area_name: string;
  release_version: string;
  data_cutoff: string;
  record_count: number;
  file_size_bytes: number;
  sha256_checksum: string;
  created_at: string;
  expires_at: string;
  is_stale: boolean;
  is_synthetic?: boolean;
  signature_es256?: string | null;
  download_url: string;
}

export interface OfflineBundlePayload {
  package_id: string;
  area_code: string;
  area_name: string;
  release_version: string;
  is_synthetic?: boolean;
  data_cutoff: string;
  created_at: string;
  expires_at: string;
  metadata?: SystemMetadata;
  methodology?: Record<string, unknown>;
  source_manifest: SourceMetadata[];
  areas?: AdministrativeArea[];
  area_summaries?: Record<string, AreaSummary>;
  cases?: Record<string, CaseDetail>;
  aggregates: AggregateFeatureCollection;
  incidents: {
    type: 'FeatureCollection';
    features: Array<{
      type: 'Feature';
      id: string;
      geometry: { type: 'Point'; coordinates: [number, number] } | null;
      properties: PublicIncident & { source_id?: string };
    }>;
  };
}
