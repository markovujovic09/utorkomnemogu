import '@fontsource-variable/inter'
import { ArrowRight, Bell, CalendarDays, ChevronRight, CircleHelp, Copy, LayoutDashboard, LogOut, MapPin, Pencil, Plus, Search, Trash2, UserRoundCog, Users, X, createIcons } from 'lucide'
import { endSession, enterSession, fetchAccounts, fetchSession, fetchWorkspace, issueInvitation, revokeInvitation, writeWorkspace } from './api.js'
import { accountsPage } from './accounts.js'
import { authScreen, invitationToken, readCredentials } from './auth.js'
import { hasConflict, previousWorkspace } from './data.js'
import { confirmDeletion, pointForm, shiftDetails, shiftForm, volunteerForm } from './dialogs.js'
import { InputError, parsePoint, parseShift, parseVolunteer } from './validation.js'
import { dashboard, escapeHtml, guidePage, icon, pages, pointsPage, shell, shiftResults, shiftsPage, volunteerResults, volunteersPage } from './views.js'
import './style.css'

const icons = { ArrowRight, Bell, CalendarDays, ChevronRight, CircleHelp, Copy, LayoutDashboard, LogOut, MapPin, Pencil, Plus, Search, Trash2, UserRoundCog, Users, X }
const drawIcons = root => createIcons({ icons, root })
const app = document.querySelector('#app')
const startup = document.querySelector('#startup')
const dialog = document.querySelector('#dialog')
const toast = document.querySelector('#toast')
const volunteerFilters = { search: '', status: '', role: '' }
const shiftFilters = { date: '', point: '' }
const noticeKey = 'maratonhub-read-notices'
let data
let user
let saving = false
let loadingError = ''
let readNotices = ''
let accountRoster
let accountError = ''
let latestInvite
let modifyingInvites = false
let currentPage
let dialogTrigger
let toastTimer

try { readNotices = localStorage.getItem(noticeKey) ?? '' } catch { /* Browser storage is optional. */ }

app.innerHTML = `<div id="auth-screen"></div><div id="app-shell" hidden>${shell()}</div>`
const auth = document.querySelector('#auth-screen')
const appShell = document.querySelector('#app-shell')
const content = document.querySelector('#content')
const notices = document.querySelector('#notices')
drawIcons(appShell)

function activePage() {
  const hash = location.hash.slice(1)
  if (hash === 'koordinatori' && user?.role !== 'owner') return 'pregled'
  return Object.hasOwn(pages, hash) ? hash : 'pregled'
}

function renderPage(moveFocus = false) {
  const page = activePage()
  const changed = page !== currentPage
  currentPage = page
  document.title = `MaratonHUB | ${pages[page].title}`
  document.querySelector('#current-section').textContent = pages[page].title
  for (const link of app.querySelectorAll('[data-nav]')) {
    if (link.dataset.nav === page) link.setAttribute('aria-current', 'page')
    else link.removeAttribute('aria-current')
  }
  const renderers = {
    pregled: () => dashboard(data),
    volonteri: () => volunteersPage(volunteerFilters),
    smene: () => shiftsPage(data, shiftFilters),
    punktovi: () => pointsPage(data),
    uputstvo: guidePage,
    koordinatori: () => accountsPage(accountRoster, accountError, latestInvite?.link),
  }
  if (page !== 'uputstvo' && !data) {
    content.innerHTML = loadingError
      ? `<div class="panel empty-state"><h1>Baza nije dostupna</h1><p role="alert">${escapeHtml(loadingError)}</p><button class="button secondary retry-button" data-action="retry">Pokušaj ponovo</button></div>`
      : '<p class="panel empty-state" role="status">Učitavanje radnog prostora…</p>'
  } else content.innerHTML = renderers[page]()
  drawIcons(content)
  if (page === 'volonteri' && data) renderVolunteerResults()
  notices.hidden = !data
  if (data) renderNotices()
  if (changed && moveFocus) {
    window.scrollTo(0, 0)
    content.focus({ preventScroll: true })
  }
  if (changed && page === 'koordinatori') loadAccounts()
}

function renderVolunteerResults() {
  const results = document.querySelector('#volunteer-results')
  results.innerHTML = volunteerResults(data, volunteerFilters)
  drawIcons(results)
}

function renderShiftResults() {
  const results = document.querySelector('#shift-results')
  results.innerHTML = shiftResults(data, shiftFilters)
  drawIcons(results)
}

function renderNotices() {
  const pending = data.volunteers.filter(volunteer => volunteer.status === 'pending').length
  const open = data.shifts.filter(shift => shift.members.length < shift.capacity).length
  const unread = Boolean(pending || open) && readNotices !== `${pending}:${open}`
  const panel = document.querySelector('#notice-items')
  panel.dataset.signature = `${pending}:${open}`
  document.querySelector('#notice-dot').hidden = !unread
  panel.innerHTML = `<div class="notice-heading"><strong>Obaveštenja</strong>${unread ? '<button data-action="read-notices">Označi kao pročitano</button>' : ''}</div>
    ${pending ? `<a href="#volonteri" data-volunteer-status="pending">${icon('users')}<span>Prijave na čekanju <strong>${pending}</strong></span></a>` : ''}
    ${open ? `<a href="#smene">${icon('calendar-days')}<span>Smene sa slobodnim mestima <strong>${open}</strong></span></a>` : ''}
    ${!pending && !open ? '<p>Nema novih obaveštenja.</p>' : ''}`
  drawIcons(panel)
}

function notify(message) {
  toast.textContent = message
  toast.classList.add('visible')
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => toast.classList.remove('visible'), 4400)
}

async function saveChange(update, message, form, afterSave = () => dialog.close()) {
  if (saving) return
  const next = structuredClone(data)
  update(next)
  const submit = form?.querySelector('[type="submit"]')
  saving = true
  if (submit) submit.disabled = true
  dialog.setAttribute('aria-busy', 'true')
  try {
    data = await writeWorkspace(next)
    afterSave()
    notify(message)
    refreshWorkspace()
  } catch (error) {
    if (error.status === 401) {
      showAuth({ setup: false }, 'Sesija je istekla. Prijavi se ponovo.')
      return
    }
    if (error.workspace) {
      data = error.workspace
      refreshWorkspace()
    }
    if (form?.isConnected && dialog.open) formError(form, error.message)
    else notify(error.message)
  } finally {
    saving = false
    if (submit) submit.disabled = false
    dialog.removeAttribute('aria-busy')
  }
}

function refreshWorkspace() {
  if (shiftFilters.date && !data.shifts.some(shift => shift.date === shiftFilters.date)) shiftFilters.date = ''
  if (shiftFilters.point && !data.points.some(point => point.id === shiftFilters.point)) shiftFilters.point = ''
  renderPage()
}

function showDialog(markup, trigger) {
  if (!dialog.open) dialogTrigger = trigger
  dialog.innerHTML = markup
  drawIcons(dialog)
  if (!dialog.open) dialog.showModal()
  else (dialog.querySelector('[autofocus], .assign-form select') ?? dialog.querySelector('button')).focus()
}

function formError(form, message) {
  const element = form.querySelector('.form-error')
  element.textContent = message
  element.hidden = false
}

function newId(prefix) {
  return `${prefix}-${crypto.getRandomValues(new Uint32Array(2)).join('-')}`
}

function removeFromShifts(workspace, volunteerId) {
  for (const shift of workspace.shifts) shift.members = shift.members.filter(member => member !== volunteerId)
}

function submitVolunteer(form, values) {
  const { id } = form.dataset
  const volunteer = { id: id || newId('v'), ...parseVolunteer(values) }
  if (data.volunteers.some(person => person.email === volunteer.email && person.id !== id)) {
    return formError(form, 'Volonter sa ovim imejlom je već prijavljen.')
  }
  saveChange(next => {
    if (id) {
      next.volunteers = next.volunteers.map(person => person.id === id ? volunteer : person)
      if (volunteer.status !== 'confirmed') removeFromShifts(next, id)
    } else next.volunteers.push(volunteer)
  }, id ? 'Prijava je ažurirana.' : 'Volonter je dodat.', form)
}

function submitPoint(form, values) {
  const { id } = form.dataset
  const point = { id: id || newId('p'), ...parsePoint(values) }
  if (data.points.some(item => item.name.toLocaleLowerCase('sr-Latn') === point.name.toLocaleLowerCase('sr-Latn') && item.id !== id)) {
    return formError(form, 'Punkt sa tim nazivom već postoji.')
  }
  saveChange(next => {
    if (id) next.points = next.points.map(item => item.id === id ? point : item)
    else next.points.push(point)
  }, id ? 'Punkt je ažuriran.' : 'Punkt je dodat.', form)
}

function submitShift(form, values) {
  const { id } = form.dataset
  const original = data.shifts.find(shift => shift.id === id)
  if (!data.points.some(point => point.id === values.point)) return formError(form, 'Izaberi postojeći punkt.')
  const shift = { id: id || newId('s'), ...parseShift(values), members: original?.members ?? [] }
  if (shift.capacity < shift.members.length) return formError(form, 'Kapacitet ne može biti manji od broja raspoređenih volontera.')
  if (shift.members.some(member => hasConflict(data.shifts, shift, member))) return formError(form, 'Novi termin se preklapa sa drugom smenom dodeljenog volontera.')
  saveChange(next => {
    if (id) next.shifts = next.shifts.map(item => item.id === id ? shift : item)
    else next.shifts.push(shift)
  }, id ? 'Smena je ažurirana.' : 'Smena je dodata.', form, () => {
    if (currentPage === 'smene') {
      if (shiftFilters.date) shiftFilters.date = shift.date
      if (shiftFilters.point) shiftFilters.point = shift.point
    }
    dialog.close()
  })
}

function submitAssignment(form, values) {
  const shift = data.shifts.find(item => item.id === form.dataset.id)
  const member = data.volunteers.find(volunteer => volunteer.id === values.volunteer)
  if (!shift || member?.status !== 'confirmed' || shift.members.includes(member.id)) return formError(form, 'Izaberi slobodnog potvrđenog volontera.')
  if (shift.members.length >= shift.capacity) return formError(form, 'Smena je popunjena.')
  if (hasConflict(data.shifts, shift, member.id)) return formError(form, 'Volonter je već raspoređen u tom terminu.')
  saveChange(next => {
    next.shifts.find(item => item.id === shift.id).members.push(member.id)
  }, 'Volonter je raspoređen.', form, () => refreshShiftDialog(shift.id))
}

function refreshShiftDialog(id) {
  if (dialog.open) showDialog(shiftDetails(data.shifts.find(shift => shift.id === id), data))
}

dialog.addEventListener('submit', event => {
  event.preventDefault()
  if (saving) return
  const form = event.target
  const values = Object.fromEntries(new FormData(form))
  const { id } = form.dataset
  try {
    switch (form.dataset.form) {
      case 'volunteer': submitVolunteer(form, values); break
      case 'point': submitPoint(form, values); break
      case 'shift': submitShift(form, values); break
      case 'assign': submitAssignment(form, values); break
      case 'delete-volunteer':
        saveChange(next => {
          next.volunteers = next.volunteers.filter(volunteer => volunteer.id !== id)
          removeFromShifts(next, id)
        }, 'Prijava je obrisana.', form)
        break
      case 'delete-shift':
        saveChange(next => { next.shifts = next.shifts.filter(shift => shift.id !== id) }, 'Smena je obrisana.', form)
        break
      case 'delete-point':
        if (data.shifts.some(shift => shift.point === id)) return formError(form, 'Prvo premesti ili obriši smene na ovom punktu.')
        saveChange(next => { next.points = next.points.filter(point => point.id !== id) }, 'Punkt je obrisan.', form)
        break
    }
  } catch (error) {
    if (!(error instanceof InputError)) throw error
    formError(form, error.message)
  }
})

dialog.addEventListener('change', event => {
  const field = event.target
  if (field.name !== 'point' || field.form?.dataset.form !== 'shift' || field.form.dataset.id) return
  const role = field.form.elements.namedItem('role')
  if (!role.value) role.value = data.points.find(point => point.id === field.value)?.role ?? ''
})

dialog.addEventListener('close', () => {
  const { action, id, point } = dialogTrigger?.dataset ?? {}
  const replacement = action && [...app.querySelectorAll('[data-action]')].find(button => button.dataset.action === action && button.dataset.id === id && button.dataset.point === point)
  const focusTarget = dialogTrigger?.isConnected ? dialogTrigger : replacement || content
  focusTarget.focus({ preventScroll: true })
  dialogTrigger = undefined
})

function handleAction(button) {
  const { action, id, point: pointId, volunteer: volunteerId } = button.dataset
  if (action === 'retry-auth') return loadSession()
  if (action === 'logout') return logout(button)
  if (action === 'retry') return loadWorkspace()
  if (action === 'retry-accounts') return loadAccounts()
  if (action === 'revoke-invite') return changeInvites(button, () => revokeInvitation(Number(id)))
  if (action === 'copy-invite') return copyInvite()
  if (!data || (saving && action !== 'close-dialog')) return
  const person = id && data.volunteers.find(volunteer => volunteer.id === id)
  const shift = id && data.shifts.find(item => item.id === id)
  const point = id && data.points.find(item => item.id === id)
  switch (action) {
    case 'close-dialog': dialog.close(); break
    case 'volunteer-form':
      if (!id || person) showDialog(volunteerForm(person, data.shifts.filter(item => item.members.includes(id)).length), button)
      break
    case 'point-form':
      if (!id || point) showDialog(pointForm(point, data.shifts.some(item => item.point === id)), button)
      break
    case 'shift-form': {
      const filters = currentPage === 'smene' ? shiftFilters : { date: '', point: '' }
      if (!data.points.length) showDialog(pointForm(undefined, false, 'Dodaj punkt na kojem će se održavati smena.'), button)
      else if (!id || shift) showDialog(shiftForm(shift, { ...filters, point: pointId ?? filters.point }, data.points), button)
      break
    }
    case 'shift-details':
      if (shift) showDialog(shiftDetails(shift, data), button)
      break
    case 'confirm-volunteer':
      if (person) showDialog(confirmDeletion('volunteer', person), button)
      break
    case 'confirm-shift':
      if (shift) showDialog(confirmDeletion('shift', shift), button)
      break
    case 'confirm-point':
      if (point && !data.shifts.some(item => item.point === id)) showDialog(confirmDeletion('point', point), button)
      break
    case 'unassign':
      if (!shift) break
      saveChange(next => {
        const changed = next.shifts.find(item => item.id === id)
        changed.members = changed.members.filter(member => member !== volunteerId)
      }, 'Volonter je uklonjen iz smene.', undefined, () => refreshShiftDialog(id))
      break
    case 'read-notices':
      readNotices = document.querySelector('#notice-items').dataset.signature
      try { localStorage.setItem(noticeKey, readNotices) } catch { /* Browser storage is optional. */ }
      renderNotices()
      notices.querySelector('summary').focus()
      break
  }
}

document.addEventListener('click', event => {
  if (notices.open && !notices.contains(event.target)) notices.open = false
  const button = event.target.closest('button[data-action]')
  if (button) handleAction(button)
  if (event.target === dialog) dialog.close()

  const link = event.target.closest('a[href^="#"]')
  if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
  if (link.classList.contains('skip-link')) {
    event.preventDefault()
    content.focus()
    return
  }
  if (link.hash === '#volonteri') Object.assign(volunteerFilters, { search: '', status: link.dataset.volunteerStatus ?? '', role: '' })
  if (link.hash === '#smene') Object.assign(shiftFilters, { date: '', point: link.dataset.point ?? '' })
  notices.open = false
  if (link.hash === location.hash) renderPage()
})

app.addEventListener('input', event => {
  if (event.target.dataset.filter !== 'search') return
  volunteerFilters.search = event.target.value
  renderVolunteerResults()
})

appShell.addEventListener('submit', event => {
  const form = event.target
  if (form.dataset.form !== 'invite') return
  event.preventDefault()
  const email = form.elements.email.value.trim()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return formError(form, 'Unesi ispravan imejl.')
  changeInvites(form.querySelector('[type="submit"]'), () => issueInvitation(email), form)
})

app.addEventListener('change', event => {
  const { filter } = event.target.dataset
  if (filter === 'status' || filter === 'role') {
    volunteerFilters[filter] = event.target.value
    renderVolunteerResults()
  } else if (filter === 'point' || filter === 'date') {
    shiftFilters[filter] = event.target.value
    renderShiftResults()
  }
})

document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || dialog.open) return
  if (notices.open) {
    notices.open = false
    notices.querySelector('summary').focus()
  }
})

window.addEventListener('hashchange', () => {
  if (invitationToken() || (!user && auth.querySelector('[data-mode="join"]'))) loadSession()
  else if (user) renderPage(true)
})

async function loadAccounts() {
  const owner = user
  if (owner?.role !== 'owner' || modifyingInvites) return
  if (accountError) {
    accountError = ''
    renderPage()
  }
  try {
    const result = await fetchAccounts()
    if (user !== owner || modifyingInvites) return
    accountRoster = result
  } catch (error) {
    if (user !== owner) return
    if (error.status === 401) return showAuth({ setup: false }, 'Sesija je istekla. Prijavi se ponovo.')
    accountError = error.message
  }
  if (activePage() === 'koordinatori') renderPage()
}

async function changeInvites(button, update, form) {
  const owner = user
  if (owner?.role !== 'owner' || modifyingInvites) return
  modifyingInvites = true
  button.disabled = true
  try {
    const { token, inviteId, ...result } = await update()
    if (user !== owner) return
    accountRoster = result
    if (token) {
      const link = new URL(import.meta.env.BASE_URL, location.origin)
      link.hash = `pozivnica=${token}`
      latestInvite = { id: inviteId, link: link.href }
    } else if (latestInvite?.id === Number(button.dataset.id)) latestInvite = undefined
    if (activePage() === 'koordinatori') {
      renderPage()
      if (token) content.querySelector('.invite-link input').focus()
    }
    notify(token ? 'Pozivnica je napravljena.' : 'Pozivnica je opozvana.')
  } catch (error) {
    if (user !== owner) return
    if (error.status === 401) return showAuth({ setup: false }, 'Sesija je istekla. Prijavi se ponovo.')
    if (form?.isConnected) formError(form, error.message)
    else notify(error.message)
  } finally {
    modifyingInvites = false
    button.disabled = false
  }
}

async function copyInvite() {
  if (!latestInvite) return
  try {
    await navigator.clipboard.writeText(latestInvite.link)
    notify('Link je kopiran.')
  } catch {
    const input = content.querySelector('.invite-link input')
    input?.focus()
    input?.select()
  }
}

async function loadWorkspace() {
  loadingError = ''
  renderPage()
  try {
    data = await fetchWorkspace()
    const previous = user?.role === 'owner' && data.revision === 0 && previousWorkspace()
    if (previous) {
      try {
        data = await writeWorkspace({ ...previous, revision: 0 })
      } catch (error) {
        if (error.workspace) data = error.workspace
        else notify('Prethodni podaci ostali su u pregledaču jer automatski uvoz nije uspeo.')
      }
    }
  } catch (error) {
    if (error.status === 401) return showAuth({ setup: false }, 'Sesija je istekla. Prijavi se ponovo.')
    loadingError = error.message
  }
  renderPage()
}

function showAuth(session, message) {
  user = undefined
  data = undefined
  accountRoster = undefined
  accountError = ''
  latestInvite = undefined
  if (dialog.open) dialog.close()
  appShell.hidden = true
  auth.hidden = false
  document.title = 'MaratonHUB | Prijava'
  auth.innerHTML = authScreen(session, message)
  drawIcons(auth)
  startup.hidden = true
  app.hidden = false
}

function showWorkspace(session) {
  user = session.user
  for (const link of appShell.querySelectorAll('[data-owner-only]')) link.hidden = user.role !== 'owner'
  auth.innerHTML = ''
  auth.hidden = true
  appShell.hidden = false
  currentPage = undefined
  loadWorkspace()
}

async function loadSession(message = '') {
  showAuth()
  try {
    const session = await fetchSession()
    if (session.user && !invitationToken()) showWorkspace(session)
    else showAuth(session, message)
  } catch (error) {
    showAuth(null, error.message)
  }
}

async function logout(button) {
  if (saving || button.disabled) return
  button.disabled = true
  try {
    const session = await endSession()
    showAuth(session)
  } catch (error) {
    notify(error.message)
  } finally {
    button.disabled = false
  }
}

auth.addEventListener('submit', async event => {
  event.preventDefault()
  const form = event.target
  const button = form.querySelector('[type="submit"]')
  if (button.disabled) return
  button.disabled = true
  try {
    const credentials = readCredentials(form)
    const session = await enterSession(form.dataset.mode, credentials)
    if (form.dataset.mode === 'join') history.replaceState(null, '', '#pregled')
    showWorkspace(session)
  } catch (error) {
    if (error.status === 409 && form.dataset.mode !== 'join') await loadSession(error.message)
    else formError(form, error.message)
  } finally {
    button.disabled = false
  }
})

loadSession()
