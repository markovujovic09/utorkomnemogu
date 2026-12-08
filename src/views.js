import { compareShifts, pointCoverage, roles, statuses } from './data.js'

export const pages = {
  pregled: { title: 'Pregled', icon: 'layout-dashboard' },
  volonteri: { title: 'Volonteri', icon: 'users' },
  smene: { title: 'Raspored smena', icon: 'calendar-days' },
  punktovi: { title: 'Punktovi', icon: 'map-pin' },
  koordinatori: { title: 'Koordinatori', icon: 'user-round-cog' },
  uputstvo: { title: 'Uputstvo', icon: 'circle-help' },
}

const coverageLabels = {
  unscheduled: { label: 'Bez smena', tone: 'gray' },
  full: { label: 'Popunjen', tone: 'green' },
  partial: { label: 'Delimično popunjen', tone: 'blue' },
  empty: { label: 'Bez volontera', tone: 'orange' },
}

const longDate = new Intl.DateTimeFormat('sr-Latn-RS', { day: 'numeric', month: 'long', weekday: 'long', year: 'numeric' })
const shortDate = new Intl.DateTimeFormat('sr-Latn-RS', { day: 'numeric', month: 'short', year: 'numeric' })

export function dateLabel(date, detailed = false) {
  const label = (detailed ? longDate : shortDate).format(new Date(`${date}T12:00:00`))
  return label.charAt(0).toLocaleUpperCase('sr-Latn') + label.slice(1)
}

export function escapeHtml(value = '') {
  const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
  return String(value).replace(/[&<>"']/g, char => entities[char])
}

export function icon(name) {
  return `<i data-lucide="${name}" aria-hidden="true"></i>`
}

export function selectOptions(values, selected) {
  return values.map(([value, label]) => `<option value="${escapeHtml(value)}"${value === selected ? ' selected' : ''}>${escapeHtml(label)}</option>`).join('')
}

function badge(name, tone) {
  return `<span class="badge tone-${tone}">${name}</span>`
}

export function pointName(points, id) {
  return points.find(point => point.id === id)?.name ?? 'Nepoznat punkt'
}

function quantity(number, [one, few, many]) {
  const lastTwo = number % 100
  const last = number % 10
  const word = lastTwo >= 11 && lastTwo <= 14 ? many : last === 1 ? one : last >= 2 && last <= 4 ? few : many
  return `${number} ${word}`
}

const shiftWords = ['smena', 'smene', 'smena']
const placeWords = ['mesto', 'mesta', 'mesta']
const primaryPages = ['pregled', 'volonteri', 'smene', 'punktovi']

function navLink(id, title = pages[id].title, attributes = '') {
  const page = pages[id]
  return `<a class="nav-link" href="#${id}" data-nav="${id}" ${attributes}>${icon(page.icon)}<span>${title}</span></a>`
}

export function marathonLogo() {
  return `<img src="${import.meta.env.BASE_URL}logo-beogradski-maraton.png" alt="Beogradski maraton" width="519" height="193" />`
}

export function marathonPhoto(placement) {
  return `<figure class="race-photo ${placement}">
    <img src="${import.meta.env.BASE_URL}beogradski-maraton-2021.jpg" alt="Trkači na Brankovom mostu tokom Beogradskog maratona 2021." width="1280" height="811" />
    <figcaption><a href="https://commons.wikimedia.org/wiki/File:34_BG_maraton_002.jpg">Srđan Popović</a> · <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a></figcaption>
  </figure>`
}

export function shell() {
  const logo = marathonLogo()
  return `
    <a class="skip-link" href="#content">Pređi na sadržaj</a>
    <aside class="sidebar" id="sidebar" aria-label="Bočna navigacija">
      <a class="brand" href="#pregled" aria-label="MaratonHUB, pregled">${logo}</a>
      <nav aria-label="Glavna navigacija">${primaryPages.map(id => navLink(id)).join('')}${navLink('koordinatori', undefined, 'data-owner-only hidden')}</nav>
      <div class="sidebar-footer">${navLink('uputstvo')}</div>
    </aside>
    <div class="workspace">
      <header class="topbar">
        <div class="topbar-inner">
          <div class="breadcrumbs"><a href="#pregled" class="app-name">MaratonHUB</a>${icon('chevron-right')}<span id="current-section"></span></div>
          <a href="#pregled" class="mobile-brand" aria-label="MaratonHUB, pregled">${logo}</a>
          <div class="topbar-tools">
          <a class="icon-button mobile-guide" href="#uputstvo" data-nav="uputstvo" aria-label="Uputstvo">${icon('circle-help')}</a>
          <details class="notices" id="notices">
            <summary class="icon-button notice-button" aria-label="Obaveštenja">${icon('bell')}<span class="notice-dot" id="notice-dot" hidden></span></summary>
            <div class="notice-panel" id="notice-items"></div>
          </details>
          <button class="icon-button logout-button" data-action="logout" type="button" aria-label="Odjavi se" title="Odjavi se">${icon('log-out')}</button>
          </div>
        </div>
      </header>
      <main id="content" class="content" tabindex="-1"></main>
    </div>
    <nav class="bottom-nav" aria-label="Glavna navigacija">${primaryPages.map(id => navLink(id, id === 'smene' ? 'Smene' : pages[id].title)).join('')}${navLink('koordinatori', 'Nalozi', 'aria-label="Koordinatori" data-owner-only hidden')}</nav>`
}

function pageHeading(title, description, action, actionLabel) {
  return `<div class="page-heading"><div><h1>${title}</h1>${description ? `<p>${description}</p>` : ''}</div>
    ${action ? `<button class="button primary" data-action="${action}">${icon('plus')}${actionLabel}</button>` : ''}</div>`
}

function metric(title, value, note, href) {
  return `<a href="#${href}" class="panel metric"><span>${title}</span><strong>${value}</strong><small>${note}</small><span class="metric-icon">${icon(pages[href].icon)}</span></a>`
}

function sectionHeading(title, href, linkLabel, attributes = '') {
  return `<header class="section-heading"><h2>${title}</h2><a class="text-link" href="#${href}" ${attributes}>${linkLabel}${icon('arrow-right')}</a></header>`
}

export function progress(filled, capacity) {
  const percent = capacity ? Math.round(100 * filled / capacity) : 0
  return `<span class="progress" role="progressbar" aria-label="Popunjenost" aria-valuenow="${percent}" style="--progress:${percent}%"><span></span></span>`
}

function pointStatus(coverage) {
  const status = coverageLabels[coverage.status]
  return badge(status.label, status.tone)
}

function initials(name) {
  const letters = name.trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join('').toLocaleUpperCase('sr-Latn')
  return `<span class="avatar" aria-hidden="true">${escapeHtml(letters)}</span>`
}

function coveragePanel(points) {
  const ready = points.filter(item => item.coverage.status === 'full').length
  const scheduled = points.filter(item => item.coverage.count > 0).length
  const readyPercent = ready / points.length * 100
  const plannedPercent = scheduled / points.length * 100
  const sorted = [...points].sort((a, b) => Number(b.coverage.count > 0) - Number(a.coverage.count > 0))
  return `<div class="coverage-chart">
    <div class="coverage-ring" style="--ready:${readyPercent}%;--planned:${plannedPercent}%" aria-hidden="true"><span><strong>${points.length}</strong><small>punktova</small></span></div>
    <dl class="coverage-legend"><div><dt class="legend-ready">Popunjeni</dt><dd>${ready}</dd></div><div><dt class="legend-open">Sa slobodnim mestima</dt><dd>${scheduled - ready}</dd></div><div><dt>Bez smena</dt><dd>${points.length - scheduled}</dd></div></dl>
    </div><ul class="coverage-list">${sorted.slice(0, 6).map(({ point, coverage }) => `<li><a href="#smene" data-point="${escapeHtml(point.id)}"><span>${escapeHtml(point.name)}</span>${pointStatus(coverage)}</a></li>`).join('')}</ul>`
}

export function dashboard(data) {
  const { volunteers, shifts, points } = data
  const confirmed = volunteers.filter(volunteer => volunteer.status === 'confirmed').length
  const missing = shifts.reduce((open, shift) => open + shift.capacity - shift.members.length, 0)
  const activePoints = new Set(shifts.map(shift => shift.point)).size
  const overviewShifts = [...shifts].sort(compareShifts).slice(0, 5)
  const pending = volunteers.filter(volunteer => volunteer.status === 'pending').slice(-3).reverse()
  const coverage = points.map(point => ({ point, coverage: pointCoverage(point.id, shifts) }))
  return `
    <section class="event-header" aria-labelledby="overview-title"><div class="event-copy">
      <p>Beogradski maraton</p><h1 id="overview-title">Organizacija volontera</h1>
      <div class="event-actions">
        <button class="button primary" data-action="shift-form">${icon('plus')}Dodaj smenu</button>
        <button class="button secondary" data-action="volunteer-form">${icon('users')}Dodaj volontera</button>
      </div>
    </div>${marathonPhoto('event-photo')}</section>
    <section class="metrics" aria-label="Sažetak organizacije">
      ${metric('Volonteri', volunteers.length, `${confirmed} potvrđeno`, 'volonteri')}
      ${metric('Smene', shifts.length, shifts.length ? `Slobodno ${quantity(missing, placeWords)}` : 'Bez smena', 'smene')}
      ${metric('Punktovi', points.length, `${activePoints} sa smenama`, 'punktovi')}
    </section>
    <div class="dashboard-grid">
      <div class="dashboard-stack">
      <section class="panel widget">
        ${sectionHeading('Raspored smena', 'smene', 'Otvori raspored')}
        ${overviewShifts.length ? `<ul class="schedule-preview">${overviewShifts.map(shift => `<li><button data-action="shift-details" data-id="${escapeHtml(shift.id)}">
          <span><strong>${escapeHtml(shift.name)}</strong><small>${dateLabel(shift.date)} · ${shift.start}–${shift.end}</small></span>
          <span class="schedule-fill numeric">${shift.members.length} / ${shift.capacity}${progress(shift.members.length, shift.capacity)}</span>${icon('chevron-right')}
        </button></li>`).join('')}</ul>` : `<div class="schedule-empty">${icon('calendar-days')}<div><strong>Raspored je prazan</strong><p>Dodaj smenu i odredi punkt, termin i kapacitet.</p></div></div>`}
      </section>
      <section class="panel widget">
        ${sectionHeading('Prijave na čekanju', 'volonteri', 'Sve prijave', 'data-volunteer-status="pending"')}
        ${pending.length ? `<ul class="pending-list">${pending.map(person => `<li><button data-action="volunteer-form" data-id="${escapeHtml(person.id)}">
          ${initials(person.name)}<span><strong>${escapeHtml(person.name)}</strong><small>${roles[person.role].name}</small></span>${icon('chevron-right')}
        </button></li>`).join('')}</ul>` : '<p class="widget-empty">Nema prijava koje čekaju potvrdu.</p>'}
      </section>
      </div>
      <section class="panel widget">
        ${sectionHeading('Popunjenost punktova', 'punktovi', 'Svi punktovi')}
        ${points.length ? coveragePanel(coverage) : '<p class="widget-empty">Dodaj punkt da bi mogao da mu dodeliš smene.</p>'}
      </section>
    </div>`
}

function volunteerTable(volunteers, shifts) {
  return `<div class="table-scroll" tabindex="0" role="region" aria-label="Tabela volontera"><table class="volunteer-table"><thead><tr><th scope="col">Volonter</th><th scope="col">Željena uloga</th><th scope="col">Status</th><th scope="col">Smene</th><th scope="col"><span class="sr-only">Radnje</span></th></tr></thead>
    <tbody>${volunteers.map(volunteer => {
      const status = statuses[volunteer.status]
      const assigned = shifts.filter(shift => shift.members.includes(volunteer.id)).length
      return `<tr><td><span class="person">${initials(volunteer.name)}<span><strong>${escapeHtml(volunteer.name)}</strong><small>${escapeHtml(volunteer.email)}</small></span></span></td>
        <td>${roles[volunteer.role].name}</td><td>${badge(status.name, status.tone)}</td><td class="numeric">${assigned}</td>
        <td class="table-action"><button class="icon-button" data-action="volunteer-form" data-id="${escapeHtml(volunteer.id)}" aria-label="Uredi prijavu za ${escapeHtml(volunteer.name)}" title="Uredi prijavu">${icon('pencil')}</button></td></tr>`
    }).join('')}</tbody></table></div>`
}

function filterSelect(term, label, values, selected) {
  return `<label class="filter-select"><span>${label}</span><select data-filter="${term}" aria-label="${label}">${selectOptions(values, selected)}</select></label>`
}

export const roleOptions = Object.entries(roles).map(([id, role]) => [id, role.name])
export const statusOptions = Object.entries(statuses).map(([id, status]) => [id, status.name])

export function volunteersPage(filters) {
  return `
    ${pageHeading('Volonteri', 'Prijave i kontakti volontera', 'volunteer-form', 'Dodaj volontera')}
    <section class="panel directory" aria-label="Spisak volontera">
      <div class="table-toolbar">
        <label class="search-box">${icon('search')}<span class="sr-only">Pretraži po imenu ili imejlu</span><input data-filter="search" type="search" placeholder="Ime ili imejl" value="${escapeHtml(filters.search)}" /></label>
        <div class="filters">${filterSelect('status', 'Status', [['', 'Svi statusi'], ...statusOptions], filters.status)}${filterSelect('role', 'Uloga', [['', 'Sve uloge'], ...roleOptions], filters.role)}</div>
      </div>
      <div id="volunteer-results"></div>
    </section>`
}

function searchKey(value) {
  return value.toLocaleLowerCase('sr-Latn').normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'dj')
}

export function volunteerResults(data, filters) {
  const query = searchKey(filters.search.trim())
  const matching = data.volunteers.filter(volunteer => (!filters.status || volunteer.status === filters.status)
    && (!filters.role || volunteer.role === filters.role)
    && searchKey(`${volunteer.name} ${volunteer.email}`).includes(query))
    .sort((a, b) => a.name.localeCompare(b.name, 'sr-Latn'))
  const results = matching.length ? volunteerTable(matching, data.shifts) : data.volunteers.length
    ? emptyState('Nema rezultata', 'Promeni upit ili filtere.')
    : emptyState('Nema prijava', 'Klikni na „Dodaj volontera” da uneseš prvu prijavu.')
  return `${results}<div class="table-footer" role="status">Prikazano: ${matching.length} od ${data.volunteers.length}</div>`
}

function shiftRow(shift, points) {
  return `<li class="shift-row">
    <span class="shift-time numeric">${shift.start}–${shift.end}</span>
    <div class="shift-title"><strong>${escapeHtml(shift.name)}</strong><small>${escapeHtml(pointName(points, shift.point))} · ${roles[shift.role].name}</small></div>
    <span class="shift-capacity numeric" aria-label="Raspoređeni volonteri: ${shift.members.length} od ${shift.capacity}">${shift.members.length} / ${shift.capacity}</span>
    <button class="button secondary" data-action="shift-details" data-id="${escapeHtml(shift.id)}" aria-label="Otvori smenu: ${escapeHtml(shift.name)}">Otvori smenu${icon('chevron-right')}</button>
  </li>`
}

export function shiftsPage(data, filters) {
  const dates = [...new Set(data.shifts.map(shift => shift.date))].sort()
  return `
    ${pageHeading('Raspored smena', 'Termini i dodela volontera', 'shift-form', 'Dodaj smenu')}
    ${dates.length ? `<div class="shift-toolbar filters">
      ${filterSelect('date', 'Datum', [['', 'Svi dani'], ...dates.map(date => [date, dateLabel(date)])], filters.date)}
      ${filterSelect('point', 'Punkt', [['', 'Svi punktovi'], ...data.points.map(point => [point.id, point.name])], filters.point)}
    </div>` : ''}
    <div id="shift-results">${shiftResults(data, filters)}</div>`
}

export function shiftResults(data, filters) {
  const { shifts, points } = data
  const matching = shifts.filter(shift => (!filters.date || shift.date === filters.date) && (!filters.point || shift.point === filters.point)).sort(compareShifts)
  if (matching.length === 0) {
    const title = filters.point ? `Nema smena za punkt ${escapeHtml(pointName(points, filters.point))}` : 'Nema smena'
    const description = shifts.length ? 'Promeni filtere ili dodaj smenu.' : 'Raspored se popunjava kada dodaš smene.'
    return `<div class="panel">${emptyState(title, description)}</div>`
  }
  const groups = new Map()
  for (const shift of matching) {
    if (!groups.has(shift.date)) groups.set(shift.date, [])
    groups.get(shift.date).push(shift)
  }
  return Array.from(groups, ([date, dayShifts]) => `<section class="panel shift-group">
    <header class="section-heading"><h2>${dateLabel(date, true)}</h2><small>${quantity(dayShifts.length, shiftWords)}</small></header>
    <ul>${dayShifts.map(shift => shiftRow(shift, points)).join('')}</ul>
  </section>`).join('')
}

export function pointsPage(data) {
  return `${pageHeading('Punktovi', 'Lokacije, zaduženja i popunjenost', 'point-form', 'Dodaj punkt')}
    ${data.points.length ? `<div class="points-grid">${data.points.map(point => {
      const coverage = pointCoverage(point.id, data.shifts)
      return `<article class="panel point-card">
        <div class="point-heading"><div><h2>${escapeHtml(point.name)}</h2><p>${escapeHtml(point.location)}</p></div>
          <button class="icon-button" data-action="point-form" data-id="${escapeHtml(point.id)}" aria-label="Uredi punkt ${escapeHtml(point.name)}" title="Uredi punkt">${icon('pencil')}</button></div>
        ${point.description ? `<p class="point-description">${escapeHtml(point.description)}</p>` : ''}
        <div class="point-coverage">${pointStatus(coverage)}${coverage.count ? `<span class="numeric">${coverage.filled} / ${coverage.capacity} mesta</span>` : ''}</div>
        ${coverage.count ? progress(coverage.filled, coverage.capacity) : ''}
        <div class="point-actions">
          <button class="button secondary" data-action="shift-form" data-point="${escapeHtml(point.id)}">${icon('plus')}Dodaj smenu</button>
          <a class="text-link" href="#smene" data-point="${escapeHtml(point.id)}">Otvori raspored${icon('arrow-right')}</a>
        </div>
      </article>`
    }).join('')}</div>` : `<div class="panel">${emptyState('Nema punktova', 'Dodaj lokaciju na kojoj će raditi volonteri.')}</div>`}`
}

export function guidePage() {
  return `${pageHeading('Uputstvo za koordinatore', 'Od prijave volontera do popunjenog rasporeda')}
    <ol class="panel guide-list">
      <li><h2>Unesi i potvrdi prijavu</h2><p>U modulu Volonteri klikni „Dodaj volontera”. Unesi ime, imejl i željenu ulogu. Kada potvrdi dolazak, otvori prijavu i sačuvaj status „Potvrđen”.</p><a class="text-link" href="#volonteri">Otvori volontere${icon('arrow-right')}</a></li>
      <li><h2>Pripremi punkt</h2><p>U modulu Punktovi izaberi postojeću lokaciju ili dodaj novu. Upiši naziv, lokaciju i uobičajeno zaduženje na tom punktu.</p><a class="text-link" href="#punktovi">Otvori punktove${icon('arrow-right')}</a></li>
      <li><h2>Napravi smenu</h2><p>Klikni „Dodaj smenu” u rasporedu ili na izabranom punktu. Odredi datum, vreme početka i kraja, zaduženje i broj potrebnih ljudi.</p><a class="text-link" href="#smene">Otvori raspored${icon('arrow-right')}</a></li>
      <li><h2>Rasporedi volontere</h2><p>Otvori smenu, izaberi volontera i klikni „Rasporedi”. Lista prikazuje potvrđene volontere koji su slobodni u izabranom terminu. Dodeljenog volontera možeš ukloniti na istom ekranu.</p></li>
      <li><h2>Proveri popunjenost</h2><p>Na Pregledu proveri broj slobodnih mesta. U modulu Punktovi možeš da otvoriš raspored za jednu lokaciju i dopuniš smene.</p><a class="text-link" href="#pregled">Otvori pregled${icon('arrow-right')}</a></li>
    </ol>`
}

function emptyState(title, description) {
  return `<div class="empty-state"><h2>${title}</h2><p>${description}</p></div>`
}
