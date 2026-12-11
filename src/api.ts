/**
 * The demo's API: answers the same requests the map would send to a monitoring backend, from the sample network in
 * demo/ instead of the wire. To connect a real backend, replace `answer` with a fetch() of `path`.
 */
import { liveNetwork, pbxSummary, search, serversLive } from './demo/live'

export class ApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

function answer(path: string): unknown {
  const url = new URL(path, 'http://demo')
  switch (url.pathname) {
    case '/api/live':
      return liveNetwork()
    case '/api/live/search':
      return search(url.searchParams.get('q') ?? '')
    case '/api/servers/live':
      return serversLive()
    case '/api/pbx/summary':
      return pbxSummary()
    default:
      throw new ApiError(404, `Not in the demo: ${url.pathname}`)
  }
}

/** A short delay, like a real request, so loading states and re-polls behave as they would. */
const later = <T,>(fn: () => T) => new Promise<T>((resolve, reject) => setTimeout(() => {
  try {
    resolve(fn())
  } catch (e) {
    reject(e)
  }
}, 120))

export const api = {
  get: <T,>(path: string) => later(() => answer(path) as T),
}
