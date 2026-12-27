const tables = new Map();

function getTable(name) {
  if (!tables.has(name)) tables.set(name, new Map());
  return tables.get(name);
}

module.exports = {
  openDatabaseAsync: jest.fn().mockImplementation(async () => ({
    execAsync: jest.fn().mockResolvedValue(undefined),
    runAsync: jest.fn().mockImplementation(async (sql, params = []) => {
      const s = sql.trim();
      if (s.startsWith('DELETE FROM ')) {
        const table = s.split(' ')[2].replace(';', '');
        getTable(table).clear();
      } else if (s.startsWith('INSERT OR REPLACE INTO incidents')) {
        getTable('incidents').set(params[0], {
          id: params[0],
          public_id: params[1],
          category_code: params[2],
          category_name: params[3],
          is_night: params[4],
          occurred_at: params[5],
          latitude: params[6],
          longitude: params[7],
          payload: params[8],
        });
      } else if (s.startsWith('INSERT OR REPLACE INTO area_summaries')) {
        getTable('area_summaries').set(params[0], { area_id: params[0], payload: params[1] });
      } else if (s.startsWith('INSERT OR REPLACE INTO cases')) {
        getTable('cases').set(params[0], { public_id: params[0], payload: params[1] });
      } else if (s.startsWith('INSERT OR REPLACE INTO sources')) {
        getTable('sources').set(params[0], { id: params[0], payload: params[1] });
      } else if (s.startsWith('INSERT OR REPLACE INTO metadata')) {
        const keyMatch = s.match(/VALUES\s*\('([^']+)'/);
        const key = keyMatch ? keyMatch[1] : 'default';
        getTable('metadata').set(key, { key, value: params[0] });
      } else if (s.startsWith('INSERT OR REPLACE INTO sync_meta')) {
        getTable('sync_meta').set(1, {
          id: 1,
          data_mode: params[0],
          dataset_version: params[1],
          last_updated: params[2],
          source_type: params[3],
        });
      } else if (s.startsWith('INSERT OR REPLACE INTO offline_bundles')) {
        getTable('offline_bundles').set(params[0], { package_id: params[0], payload: params[1] });
      }
    }),
    getFirstAsync: jest.fn().mockImplementation(async (sql, params = []) => {
      if (sql.includes('SELECT count(*) as count FROM incidents')) {
        return { count: getTable('incidents').size };
      }
      if (sql.includes('FROM sync_meta WHERE id = 1')) {
        return getTable('sync_meta').get(1) || null;
      }
      if (sql.includes('FROM metadata WHERE key =')) {
        const keyMatch = sql.match(/key = '([^']+)'/);
        return keyMatch ? getTable('metadata').get(keyMatch[1]) || null : null;
      }
      if (sql.includes('FROM area_summaries WHERE area_id = ?')) {
        return getTable('area_summaries').get(params[0]) || null;
      }
      if (sql.includes('FROM cases WHERE public_id = ?')) {
        return getTable('cases').get(params[0]) || null;
      }
      if (sql.includes('FROM offline_bundles WHERE package_id = ?')) {
        return getTable('offline_bundles').get(params[0]) || null;
      }
      return null;
    }),
    getAllAsync: jest.fn().mockImplementation(async (sql, params = []) => {
      if (sql.includes('FROM sources')) {
        return Array.from(getTable('sources').values());
      }
      if (sql.includes('FROM incidents')) {
        let rows = Array.from(getTable('incidents').values());
        let pIdx = 0;
        if (sql.includes('is_night = 1')) {
          rows = rows.filter((r) => r.is_night === 1);
        } else if (sql.includes('is_night = 0')) {
          rows = rows.filter((r) => r.is_night === 0);
        }
        if (sql.includes('category_code = ?')) {
          const cat = params[pIdx];
          rows = rows.filter((r) => r.category_code === cat);
        }
        return rows.map((r) => ({ payload: r.payload }));
      }
      return [];
    }),
  })),
};
