/**
 * Whether this session is entitled to Chartroom Premium.
 *
 * The flag starts false. `grantSessionPremium` is called only after Firebase
 * Auth reports a uid that matches `VITE_OWNER_UID`, or after that uid's
 * Firestore `entitlements/{uid}` document says `premium: true`.
 * Do not unlock Premium from localStorage, URL parameters, or a client-set flag.
 * A modified copy of this static app can still show Pro controls. Firestore
 * rules are what stop a visitor from writing their own entitlement.
 */
let sessionPremium = false;

export function grantSessionPremium(on: boolean): void {
  sessionPremium = on;
}

export function hasPremium(): boolean {
  return sessionPremium;
}
