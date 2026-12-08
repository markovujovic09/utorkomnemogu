import { hasConflict } from './data.js'
import { dateLabel, escapeHtml, icon, pointName, progress, roleOptions, selectOptions, statusOptions } from './views.js'

const cancel = '<button type="button" class="button secondary" data-action="close-dialog">Otkaži</button>'
const error = '<p class="form-error" role="alert" hidden></p>'

function header(title, subheading) {
  return `<div class="dialog-header">
    <div><h2 id="dialog-title">${title}</h2>${subheading ? `<p>${subheading}</p>` : ''}</div>
    <button class="icon-button" type="button" data-action="close-dialog" aria-label="Zatvori">${icon('x')}</button>
  </div>`
}

function field(label, name, type, value, attributes = '') {
  return `<label class="field"><span>${label}</span><input name="${name}" type="${type}" value="${escapeHtml(value)}" ${attributes} /></label>`
}

function selectField(label, name, values, selected) {
  return `<label class="field"><span id="field-label-${name}">${label}</span><select name="${name}" aria-labelledby="field-label-${name}" required>${selectOptions(values, selected)}</select></label>`
}

export function volunteerForm(volunteer, assignedCount) {
  const title = volunteer ? 'Uredi prijavu' : 'Dodaj volontera'
  return `${header(title)}
    <form class="dialog-form" data-form="volunteer" data-id="${escapeHtml(volunteer?.id)}" novalidate>
      ${field('Ime i prezime', 'name', 'text', volunteer?.name, 'required autofocus maxlength="100" autocomplete="name" placeholder="npr. Ana Petrović"')}
      ${field('Imejl', 'email', 'email', volunteer?.email, 'required maxlength="180" autocomplete="email" placeholder="ime@example.com"')}
      ${field('Telefon (opciono)', 'phone', 'tel', volunteer?.phone, 'maxlength="45" autocomplete="tel" placeholder="+381"')}
      <div class="field-pair">${selectField('Željena uloga', 'role', roleOptions, volunteer?.role)}${selectField('Status', 'status', statusOptions, volunteer?.status ?? 'pending')}</div>
      <fieldset class="choice-field"><legend>Željeni način kontakta</legend>
        <label><input type="radio" name="preferredContact" value="email"${volunteer?.preferredContact !== 'phone' ? ' checked' : ''} /> Kontakt imejlom</label>
        <label><input type="radio" name="preferredContact" value="phone"${volunteer?.preferredContact === 'phone' ? ' checked' : ''} /> Kontakt telefonom</label>
      </fieldset>
      <label class="check-field"><input type="checkbox" name="firstTime"${volunteer?.firstTime ? ' checked' : ''} /> Prvi put volontira</label>
      ${assignedCount ? '<p class="form-hint">Promenom statusa iz „Potvrđen” volonter se uklanja iz dodeljenih smena.</p>' : ''}
      ${error}
      <div class="dialog-actions">
        ${volunteer ? `<button type="button" class="button text-danger" data-action="confirm-volunteer" data-id="${escapeHtml(volunteer.id)}">${icon('trash-2')}Obriši</button>` : ''}
        <div>${cancel}<button class="button primary" type="submit">Sačuvaj</button></div>
      </div>
    </form>`
}

export function pointForm(point, hasShifts, subheading) {
  return `${header(point ? 'Uredi punkt' : 'Dodaj punkt', subheading)}
    <form class="dialog-form" data-form="point" data-id="${escapeHtml(point?.id)}" novalidate>
      ${field('Naziv punkta', 'name', 'text', point?.name, 'required autofocus maxlength="100"')}
      ${field('Lokacija', 'location', 'text', point?.location, 'required maxlength="150"')}
      ${selectField('Uobičajeno zaduženje', 'role', roleOptions, point?.role)}
      <label class="field"><span>Opis (opciono)</span><textarea name="description" rows="3" maxlength="300">${escapeHtml(point?.description)}</textarea></label>
      ${hasShifts ? '<p class="form-hint">Punkt možeš obrisati kada premestiš ili obrišeš njegove smene.</p>' : ''}
      ${error}
      <div class="dialog-actions">
        ${point && !hasShifts ? `<button type="button" class="button text-danger" data-action="confirm-point" data-id="${escapeHtml(point.id)}">${icon('trash-2')}Obriši</button>` : ''}
        <div>${cancel}<button class="button primary" type="submit">Sačuvaj</button></div>
      </div>
    </form>`
}

export function shiftForm(shift, defaults, points) {
  const pointId = shift?.point ?? defaults.point
  const role = shift?.role ?? points.find(point => point.id === pointId)?.role ?? ''
  const pointOptions = [['', 'Izaberi punkt'], ...points.map(point => [point.id, point.name])]
  return `${header(shift ? 'Uredi smenu' : 'Dodaj smenu')}
    <form class="dialog-form" data-form="shift" data-id="${escapeHtml(shift?.id)}" novalidate>
      ${field('Naziv smene', 'name', 'text', shift?.name, 'required autofocus maxlength="100"')}
      <div class="field-pair">${selectField('Punkt', 'point', pointOptions, pointId)}${selectField('Zaduženje', 'role', [['', 'Izaberi zaduženje'], ...roleOptions], role)}</div>
      <div class="field-pair">${field('Datum', 'date', 'date', shift?.date ?? defaults.date, 'required min="2000-01-01" max="2099-12-31"')}${field('Kapacitet', 'capacity', 'number', shift?.capacity, 'required min="1" max="200" step="1"')}</div>
      <div class="field-pair">${field('Početak', 'start', 'time', shift?.start, 'required')}${field('Kraj', 'end', 'time', shift?.end, 'required')}</div>
      ${error}
      <div class="dialog-actions">
        ${shift ? `<button type="button" class="button text-danger" data-action="confirm-shift" data-id="${escapeHtml(shift.id)}">${icon('trash-2')}Obriši</button>` : ''}
        <div>${cancel}<button class="button primary" type="submit">Sačuvaj</button></div>
      </div>
    </form>`
}

export function shiftDetails(shift, data) {
  const members = shift.members.map(id => data.volunteers.find(volunteer => volunteer.id === id)).filter(Boolean)
  const available = data.volunteers.filter(volunteer => volunteer.status === 'confirmed' && !shift.members.includes(volunteer.id)
    && !hasConflict(data.shifts, shift, volunteer.id)).sort((a, b) => a.name.localeCompare(b.name, 'sr-Latn'))
  return `${header(escapeHtml(shift.name), `${dateLabel(shift.date)} · ${shift.start}–${shift.end} · ${escapeHtml(pointName(data.points, shift.point))}`)}
    <div class="dialog-form shift-details">
      <div class="detail-coverage"><div class="card-coverage"><span>Raspoređeni volonteri</span><strong>${members.length} / ${shift.capacity}</strong></div>${progress(members.length, shift.capacity)}</div>
      ${members.length ? `<ul class="member-list">${members.map(volunteer => `<li>
        <strong>${escapeHtml(volunteer.name)}</strong>
        <button type="button" class="icon-button" data-action="unassign" data-id="${escapeHtml(shift.id)}" data-volunteer="${escapeHtml(volunteer.id)}" aria-label="Ukloni iz smene: ${escapeHtml(volunteer.name)}" title="Ukloni iz smene">${icon('x')}</button>
      </li>`).join('')}</ul>` : '<p class="form-hint">Ova smena još nema volontere.</p>'}
      ${members.length < shift.capacity && available.length ? `<form class="assign-form" data-form="assign" data-id="${escapeHtml(shift.id)}" novalidate>
        ${selectField('Slobodni potvrđeni volonteri', 'volunteer', [['', 'Izaberi volontera'], ...available.map(volunteer => [volunteer.id, volunteer.name])])}
        <button class="button primary" type="submit">${icon('plus')}Rasporedi</button>${error}
      </form>` : members.length < shift.capacity ? '<p class="form-hint">Trenutno nema slobodnih potvrđenih volontera za ovaj termin.</p>' : '<p class="form-hint">Sva mesta u ovoj smeni su popunjena.</p>'}
      <div class="dialog-actions"><div><button class="button secondary" type="button" data-action="shift-form" data-id="${escapeHtml(shift.id)}">${icon('pencil')}Uredi smenu</button></div></div>
    </div>`
}

export function confirmDeletion(kind, item) {
  const deletion = {
    volunteer: ['prijavu', 'Prijava će biti obrisana, a volonter uklonjen iz svih dodeljenih smena.'],
    shift: ['smenu', 'Smena i sva zaduženja u toj smeni biće obrisani.'],
    point: ['punkt', 'Punkt će biti uklonjen sa spiska lokacija.'],
  }[kind]
  return `${header(`Obriši ${deletion[0]}?`, escapeHtml(item.name))}
    <form class="dialog-form" data-form="delete-${kind}" data-id="${escapeHtml(item.id)}">
      <p class="form-hint">${deletion[1]}</p>${error}
      <div class="dialog-actions"><div>
        <button type="button" class="button secondary" data-action="${kind}-form" data-id="${escapeHtml(item.id)}" autofocus>Nazad</button>
        <button class="button danger" type="submit">Obriši</button>
      </div></div>
    </form>`
}
