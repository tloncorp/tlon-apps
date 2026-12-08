import { Client as AuthenticatedClient, readCookie } from './authenticated-client.mjs'

export { readCookie }
export const base = process.env.SHIP_URL || 'http://127.0.0.1'
const cookiePath = process.env.SHIP_COOKIE
if (!cookiePath) throw new Error('Set SHIP_COOKIE to an authenticated Netscape cookie file.')
export const cookie = await readCookie(cookiePath)

export class Client extends AuthenticatedClient {
  constructor({ url = base, auth = cookie, ...options } = {}) {
    super({ url, auth, ...options })
  }
}
