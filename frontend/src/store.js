// Ilova holati (oddiy kuzatiladigan obyekt)
const state = {
  user: null,
  properties: [],
  favorites: new Set(),
  offline: false,
  selectedId: null,
  tour: null,
  filters: { deal: 'all', kind: 'all', search: '', sort: 'default', maxPrice: '', bedrooms: '' },
};

const subs = new Set();

export const store = {
  get: () => state,
  set(patch) {
    Object.assign(state, patch);
    for (const fn of subs) fn(state, patch);
  },
  subscribe(fn) {
    subs.add(fn);
    return () => subs.delete(fn);
  },
};

export function filtered() {
  const f = state.filters;
  let list = state.properties.filter((p) => {
    if (f.deal !== 'all' && p.dealType !== f.deal) return false;
    if (f.kind === 'house' && (p.kind || 'house') !== 'house') return false;
    // Kvartiralar — Sensey Tower; Binolar — Markaz Tower va biznes markaz minoralarining qavatlari
    if (f.kind === 'apartment' && !(p.kind === 'apartment' && !p.slot)) return false;
    if (f.kind === 'building' && !(p.kind === 'building' || (p.kind === 'apartment' && p.slot))) return false;
    if (f.kind === 'village' && !(p.plot >= 101)) return false;
    if (f.kind === 'pool' && !p.pool) return false;
    if (f.kind === 'mine' && !(p.holders || []).some((h) => String(h.user) === String(state.user?._id))) return false;
    if (f.maxPrice && p.dealType === 'sale' && p.price > Number(f.maxPrice)) return false;
    if (f.bedrooms && p.bedrooms < Number(f.bedrooms)) return false;
    if (f.search) {
      const q = f.search.toLowerCase();
      if (!`${p.title} ${p.district} ${p.address}`.toLowerCase().includes(q)) return false;
    }
    return true;
  });
  const sorters = {
    price_asc: (a, b) => a.price - b.price,
    price_desc: (a, b) => b.price - a.price,
    area_desc: (a, b) => b.area - a.area,
  };
  if (sorters[f.sort]) list = [...list].sort(sorters[f.sort]);
  return list;
}
