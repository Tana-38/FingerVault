// laptopFingerprint.ts: uses the laptop's fingerprint sensor instead of the
// R307. The browser reaches it through Windows Hello (the WebAuthn API). When
// connected through the laptop app, that app does the scan (see BridgeSource.ts).
//
//   person touches laptop sensor -> Windows says OK -> key 1-9 goes to the Uno
//
// With no R307 the firmware cannot enroll ('e' shows ENROLL FAILED) and boots
// with an empty table, but keys 1-9 run the normal accessGranted() path. So the
// browser keeps the people (ID -> credential + nickname) and the Uno keeps doing
// IN/OUT, the counter, the LCD and the buzzer.
//
// Windows only reports "a finger set up on this Windows account passed". It
// never says whose finger it was, so the person picks their name first.

import { useStore } from './store'

export const MAX_PEOPLE = 9 // the firmware only accepts keys 1-9
const ADMIN_ID = 1          // the firmware's ADMIN_ID: the first person added
const WAIT_MS = 60000       // how long Windows waits for a finger

// Example rows for the Employees tab. They have no fingerprint, so they cannot
// scan, and their IDs are above MAX_PEOPLE so real people never collide with them.
const SAMPLE_EMPLOYEES: Record<number, string> = { 10: 'Asha', 11: 'Rahul', 12: 'Priya' }

function randomBytes(n: number): Uint8Array<ArrayBuffer> {
  return crypto.getRandomValues(new Uint8Array(new ArrayBuffer(n)))
}

function toBase64(bytes: ArrayBuffer): string {
  return btoa(String.fromCharCode(...new Uint8Array(bytes)))
}

function fromBase64(text: string): Uint8Array<ArrayBuffer> {
  const raw = atob(text)
  const bytes = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
  return bytes
}

/** The first free ID, or null when every ID the firmware accepts is taken. */
export function nextFreeId(fingerprints: Record<number, string>): number | null {
  for (let id = 1; id <= MAX_PEOPLE; id++) if (!(id in fingerprints)) return id
  return null
}

/** Everyday words for what went wrong with Windows Hello. */
export function fingerprintErrorText(e: unknown): string {
  const name = e instanceof Error ? e.name : ''
  if (name === 'NotAllowedError') return 'The finger was not read, or the box was closed. Please try again.'
  if (name === 'SecurityError') return 'Please open this website using the address http://localhost:5173'
  if (name === 'InvalidStateError') return 'This finger is already added.'
  return 'The fingerprint sensor did not answer. Please try again.'
}

/** True if this laptop has Windows Hello set up. */
export async function laptopSensorReady(): Promise<boolean> {
  if (!window.PublicKeyCredential) return false
  return PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()
}

/** Ask Windows to tie a new key to this finger. Returns the key's ID. */
async function createCredential(id: number, name: string): Promise<string> {
  const created = await navigator.credentials.create({
    publicKey: {
      rp: { name: 'FingerVault' },
      user: { id: randomBytes(16), name: `${id}-${name}`, displayName: name },
      challenge: randomBytes(32),
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required' },
      timeout: WAIT_MS,
    },
  })
  return toBase64((created as PublicKeyCredential).rawId)
}

/** Ask Windows for a finger. Rejects if it fails or is cancelled. */
async function checkCredential(credentialId: string): Promise<void> {
  await navigator.credentials.get({
    publicKey: {
      challenge: randomBytes(32),
      allowCredentials: [{ type: 'public-key', id: fromBase64(credentialId), transports: ['internal'] }],
      userVerification: 'required',
      timeout: WAIT_MS,
    },
  })
}

/** Show a person in the employee table (the Uno forgets them on every boot). */
function showEmployee(id: number, name = `EMP${String(id).padStart(2, '0')}`) {
  useStore.getState().handleEvent({
    kind: 'EmployeeLine',
    employee: { id, name, inside: false, entries: 0, lastUptime: 0, admin: id === ADMIN_ID },
  })
}

/** Called once at startup: fill the employee table, which the Uno leaves empty. */
export function restorePeople() {
  for (const [id, name] of Object.entries(SAMPLE_EMPLOYEES)) showEmployee(Number(id), name)
  for (const id of Object.keys(useStore.getState().fingerprints)) showEmployee(Number(id))
}

/** Add a person. The first one becomes the admin. */
export async function addPerson(name: string): Promise<void> {
  const id = nextFreeId(useStore.getState().fingerprints)
  if (id === null) throw new Error('full')
  const credentialId = await createCredential(id, name)
  const s = useStore.getState()
  useStore.setState({ fingerprints: { ...s.fingerprints, [id]: credentialId } })
  s.setNickname(id, name)
  showEmployee(id)
}

/** Check the finger of person `id`. Rejects if Windows says no. */
export async function checkFinger(id: number): Promise<void> {
  await checkCredential(useStore.getState().fingerprints[id])
}

/**
 * Forget a person. Anyone inside must be walked out on the Uno first, or the
 * headcount stays too high. Windows keeps its key until it is removed in
 * Settings > Accounts > Passkeys, but the website never uses it again.
 */
export function removePerson(id: number) {
  const s = useStore.getState()
  const { [id]: _credential, ...fingerprints } = s.fingerprints
  const { [id]: _employee, ...employees } = s.employees
  useStore.setState({ fingerprints, employees })
  s.setNickname(id, '')
}
