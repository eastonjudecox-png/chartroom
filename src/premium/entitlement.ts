/**
 * Whether this session is entitled to Chartroom Premium.
 *
 * The flag starts false. `grantSessionPremium` is called only after Firebase
 * Auth reports a verified owner email (`VITE_OWNER_EMAIL`), or after that
 * user's Firestore `entitlements/{uid}` document says `premium: true`.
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
