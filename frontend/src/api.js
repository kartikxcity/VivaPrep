const base = import.meta.env.VITE_API_URL || '/api'
export const account = () => JSON.parse(sessionStorage.getItem('viva') || 'null')
export const save = data => data ? sessionStorage.setItem('viva', JSON.stringify(data)) : sessionStorage.removeItem('viva')

let refreshing

export async function api(path, data, retry = true) {
  const auth = account()
  const headers = {}
  if (auth && path !== 'refresh') headers.Authorization = 'Bearer ' + auth.access
  const form = data instanceof FormData
  if (data && !form) headers['Content-Type'] = 'application/json'
  let res
  try {
    res = await fetch(base + '/' + path + '/', {
      headers, method: data ? 'POST' : 'GET',
      body: form ? data : JSON.stringify(data), signal: AbortSignal.timeout(45000),
    })
  } catch {
    throw Error('Could not reach VivaPrep. Check your connection and try again.')
  }
  if (res.status === 401 && auth && retry) {
    try {
      refreshing ??= api('refresh', { refresh: auth.refresh }, false).finally(() => { refreshing = null })
      const { access } = await refreshing
      if (account()?.refresh !== auth.refresh) throw Error('Signed out.')
      save({ ...auth, access })
      return api(path, data, false)
    } catch {
      if (account()?.refresh === auth.refresh) {
        save(null)
        location.replace('/')
      }
      throw Error('Please sign in again.')
    }
  }
  if (res.status === 204) return
  const body = await res.json().catch(() => null)
  if (!res.ok || body === null) {
    throw Error(body?.detail || Object.values(body || {}).flat()[0] || 'Something went wrong. Please try again.')
  }
  return body
}
