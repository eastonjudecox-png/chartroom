export interface ActionParams {
  mode: string;
  oobCode: string;
}

/** Firebase appends mode and oobCode as a query string, or inside the hash. */
export function readActionParams(search: string, hash: string): ActionParams {
  const fromSearch = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const hashQuery = hash.includes('?') ? hash.slice(hash.indexOf('?') + 1) : '';
  const fromHash = new URLSearchParams(hashQuery);
  return {
    mode: fromSearch.get('mode') || fromHash.get('mode') || '',
    oobCode: fromSearch.get('oobCode') || fromHash.get('oobCode') || '',
  };
}
