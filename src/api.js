export class WorkspaceError extends Error {
  constructor(message, status = 0, workspace) {
    super(message)
    this.status = status
    this.workspace = workspace
  }
}

async function requestApi(route, method = 'GET', payload) {
  let response, json
  try {
    response = await fetch(`${import.meta.env.BASE_URL}api/index.php?route=${route}`, {
      method,
      headers: payload === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: payload === undefined ? undefined : JSON.stringify(payload),
      credentials: 'same-origin',
    })
  } catch {
    throw new WorkspaceError('Server trenutno nije dostupan. Proveri vezu i pokušaj ponovo.')
  }
  try {
    json = await response.json()
  } catch {
    throw new WorkspaceError('API aplikacije nije pronađen. Na hostingu postavi ceo paket, uključujući folder api.', response.status)
  }
  if (response.status === 409 && json.conflict) throw new WorkspaceError('Raspored je u međuvremenu promenjen. Pregled je osvežen, pa pokušaj ponovo.', 409, json)
  if (!response.ok) throw new WorkspaceError(json.error ?? 'Promena nije sačuvana.', response.status)
  return json
}

export const fetchWorkspace = () => requestApi('workspace')
export const writeWorkspace = workspace => requestApi('workspace', 'PUT', workspace)
export const fetchSession = () => requestApi('session')
export const enterSession = (mode, credentials) => requestApi(mode, 'POST', credentials)
export const endSession = () => requestApi('logout', 'POST', {})
export const fetchAccounts = () => requestApi('accounts')
export const issueInvitation = email => requestApi('accounts', 'POST', { email })
export const revokeInvitation = id => requestApi('accounts', 'DELETE', { id })
