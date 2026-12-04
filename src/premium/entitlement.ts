/**
 * Whether this session is entitled to Chartroom Premium.
 *
 * TODO: Replace this stub with a server-side payment verification check.
 * This static app cannot prove that anyone paid. Do not unlock Premium from
 * localStorage, URL parameters, or any other flag a visitor can set.
 */
export function hasPremium(): boolean {
  return false;
}
