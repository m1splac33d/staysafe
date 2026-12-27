export const GREATER_KOLKATA_ZONES = {
  type: 'FeatureCollection' as const,
  features: [
    {
      type: 'Feature' as const,
      id: 'ward_kmc_central',
      properties: { area_id: 'ward_kmc_central', name: 'Kolkata Central Commercial Core', division: 'KMC Central' },
      geometry: {
        type: 'Polygon' as const,
        coordinates: [[[88.338, 22.556], [88.366, 22.556], [88.366, 22.584], [88.338, 22.584], [88.338, 22.556]]],
      },
    },
    {
      type: 'Feature' as const,
      id: 'ward_kmc_north',
      properties: { area_id: 'ward_kmc_north', name: 'Kolkata North Heritage Zone', division: 'KMC North' },
      geometry: {
        type: 'Polygon' as const,
        coordinates: [[[88.352, 22.585], [88.392, 22.585], [88.392, 22.620], [88.352, 22.620], [88.352, 22.585]]],
      },
    },
    {
      type: 'Feature' as const,
      id: 'ward_kmc_south',
      properties: { area_id: 'ward_kmc_south', name: 'Kolkata South Residential Hub', division: 'KMC South' },
      geometry: {
        type: 'Polygon' as const,
        coordinates: [[[88.342, 22.506], [88.390, 22.506], [88.390, 22.550], [88.342, 22.550], [88.342, 22.506]]],
      },
    },
    {
      type: 'Feature' as const,
      id: 'ward_kmc_port',
      properties: { area_id: 'ward_kmc_port', name: 'Kolkata Port & Kidderpore Zone', division: 'KMC Port' },
      geometry: {
        type: 'Polygon' as const,
        coordinates: [[[88.295, 22.515], [88.337, 22.515], [88.337, 22.554], [88.295, 22.554], [88.295, 22.515]]],
      },
    },
    {
      type: 'Feature' as const,
      id: 'ward_saltlake_sector5',
      properties: { area_id: 'ward_saltlake_sector5', name: 'Bidhannagar Sector V IT Hub', division: 'Bidhannagar' },
      geometry: {
        type: 'Polygon' as const,
        coordinates: [[[88.412, 22.562], [88.452, 22.562], [88.452, 22.596], [88.412, 22.596], [88.412, 22.562]]],
      },
    },
    {
      type: 'Feature' as const,
      id: 'ward_newtown_actionarea1',
      properties: { area_id: 'ward_newtown_actionarea1', name: 'New Town Action Area 1', division: 'NKDA' },
      geometry: {
        type: 'Polygon' as const,
        coordinates: [[[88.453, 22.570], [88.496, 22.570], [88.496, 22.612], [88.453, 22.612], [88.453, 22.570]]],
      },
    },
    {
      type: 'Feature' as const,
      id: 'ward_howrah_station',
      properties: { area_id: 'ward_howrah_station', name: 'Howrah Station Riverfront', division: 'Howrah' },
      geometry: {
        type: 'Polygon' as const,
        coordinates: [[[88.316, 22.572], [88.342, 22.572], [88.342, 22.605], [88.316, 22.605], [88.316, 22.572]]],
      },
    },
  ],
};

export const HOOGHLY_RIVER_CORRIDOR = {
  type: 'FeatureCollection' as const,
  features: [
    {
      type: 'Feature' as const,
      id: 'hooghly_river',
      properties: { name: 'Hooghly River (Ganga)' },
      geometry: {
        type: 'LineString' as const,
        coordinates: [
          [88.356, 22.642],
          [88.353, 22.615],
          [88.345, 22.592],
          [88.340, 22.574],
          [88.329, 22.559],
          [88.308, 22.548],
          [88.282, 22.536],
          [88.260, 22.512],
        ],
      },
    },
  ],
};
