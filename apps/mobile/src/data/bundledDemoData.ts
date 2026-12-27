import demoJson from './bundledDemoData.json';
import {
  AreaSummary,
  CaseDetail,
  OfflinePackageMeta,
  PublicIncident,
  SourceMetadata,
  SystemMetadata,
} from '../types/shared';

export interface BundledDemoData {
  metadata: SystemMetadata & { dataset_version?: string };
  sources: SourceMetadata[];
  incidents: PublicIncident[];
  total_incidents?: number;
  aggregates: {
    type: string;
    features: any[];
  };
  area_summaries: Record<string, AreaSummary>;
  cases: Record<string, CaseDetail>;
  packages: OfflinePackageMeta[];
  download_bundle: any;
}

export const bundledDemoData: BundledDemoData = demoJson as unknown as BundledDemoData;
export default bundledDemoData;
