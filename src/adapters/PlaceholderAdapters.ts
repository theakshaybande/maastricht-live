import type {
  AdapterSourceMetadata,
  GeoJsonFeatureCollection,
} from '../types/adapter.ts';
import {
  AdapterNotConfiguredError,
  BaseDataAdapter,
  createEmptyFeatureCollection,
} from './BaseDataAdapter.ts';

/**
 * Unconnected Phase 1 adapter stub.
 * Preserves the full DataAdapter contract while honestly reporting `not_connected`
 * and never generating simulated or fabricated live telemetry.
 */
export class UnconnectedDataAdapter extends BaseDataAdapter<null, Record<string, unknown>> {
  constructor(metadata: AdapterSourceMetadata) {
    super(metadata);
  }

  public async fetchRaw(_signal?: AbortSignal): Promise<null> {
    throw new AdapterNotConfiguredError(this.id);
  }

  public normalize(_raw: null): GeoJsonFeatureCollection<Record<string, unknown>> {
    return createEmptyFeatureCollection();
  }
}

export const PHASE_1_ADAPTER_METADATA: ReadonlyArray<AdapterSourceMetadata> = [
  {
    id: 'live-buses',
    name: 'Live Buses',
    provider: 'NDOV Loket / Arriva Limburg (Planned)',
    protocol: 'GTFS-RT',
    license: 'Open Data (CC0 / NDOV)',
    refreshIntervalMs: 10_000,
    staleAfterMs: 45_000,
  },
  {
    id: 'trains',
    name: 'Trains',
    provider: 'NS Virtual Train API / ProRail (Planned)',
    protocol: 'REST',
    license: 'Open Mobility Data',
    refreshIntervalMs: 15_000,
    staleAfterMs: 60_000,
  },
  {
    id: 'traffic',
    name: 'Traffic',
    provider: 'NDW Open Data (Planned)',
    protocol: 'NDW-DATEX2',
    license: 'CC0 Public Domain',
    refreshIntervalMs: 60_000,
    staleAfterMs: 180_000,
  },
  {
    id: 'roadworks',
    name: 'Roadworks',
    provider: 'NDW Melvin / Gemeente Maastricht (Planned)',
    protocol: 'NDW-DATEX2',
    license: 'CC0 Public Domain',
    refreshIntervalMs: 300_000,
    staleAfterMs: 900_000,
  },
  {
    id: 'aircraft',
    name: 'Aircraft',
    provider: 'OpenSky Network / Maastricht Aachen Airport Corridor (Planned)',
    protocol: 'ADS-B',
    license: 'OpenSky Open Data',
    refreshIntervalMs: 10_000,
    staleAfterMs: 45_000,
  },
  {
    id: 'river-vessels',
    name: 'River Vessels',
    provider: 'Rijkswaterstaat Maas Corridor AIS (Planned)',
    protocol: 'AIS',
    license: 'Open Maritime Telemetry',
    refreshIntervalMs: 30_000,
    staleAfterMs: 120_000,
  },
  {
    id: 'weather',
    name: 'Weather',
    provider: 'KNMI Open Data — Station Maastricht (Planned)',
    protocol: 'REST',
    license: 'CC BY 4.0 (KNMI)',
    refreshIntervalMs: 300_000,
    staleAfterMs: 900_000,
  },
  {
    id: 'parking',
    name: 'Parking',
    provider: 'RDW Open Parking / Gemeente Maastricht (Planned)',
    protocol: 'REST',
    license: 'CC0 Public Domain',
    refreshIntervalMs: 60_000,
    staleAfterMs: 300_000,
  },
  {
    id: 'city-infrastructure',
    name: 'City Infrastructure',
    provider: 'PDOK / BAG / Gemeente Maastricht GIS (Planned)',
    protocol: 'WFS',
    license: 'CC0 / Public Geo Data',
    refreshIntervalMs: 3_600_000,
    staleAfterMs: 86_400_000,
  },
];

export function createPhase1Adapters(): UnconnectedDataAdapter[] {
  return PHASE_1_ADAPTER_METADATA.map((meta) => new UnconnectedDataAdapter(meta));
}
