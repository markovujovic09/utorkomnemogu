import { roles, statuses } from './data.js'

export class InputError extends Error {}

function text(value, max, message, required = true) {
  const normalized = typeof value === 'string' ? value.trim() : ''
  if ((required && !normalized) || normalized.length > max) throw new InputError(message)
  return normalized
}

function role(value) {
  if (!Object.hasOwn(roles, value)) throw new InputError('Izaberi ulogu.')
  return value
}

export function parseVolunteer(values) {
  const name = text(values.name, 100, 'Unesi ime i prezime (najviše 100 znakova).')
  const email = text(values.email, 180, 'Unesi imejl adresu.').toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new InputError('Unesi ispravan imejl, na primer ime@example.com.')
  const preferredContact = values.preferredContact ?? 'email'
  if (!['email', 'phone'].includes(preferredContact)) throw new InputError('Izaberi način kontakta.')
  const phone = text(values.phone, 45, 'Telefon može da ima najviše 45 znakova.', false)
  if (preferredContact === 'phone' && !phone) throw new InputError('Unesi telefon ako je izabran kontakt telefonom.')
  if (phone && (!/^\+?[\d().\s-]+$/.test(phone) || phone.replace(/\D/g, '').length < 6)) throw new InputError('Unesi ispravan broj telefona.')
  if (!Object.hasOwn(statuses, values.status)) throw new InputError('Izaberi status prijave.')
  return { name, email, phone, role: role(values.role), status: values.status, preferredContact, firstTime: [true, 'on'].includes(values.firstTime) }
}

export function parsePoint(values) {
  return {
    name: text(values.name, 100, 'Unesi naziv punkta (najviše 100 znakova).'),
    location: text(values.location, 150, 'Unesi lokaciju punkta (najviše 150 znakova).'),
    role: role(values.role),
    description: text(values.description, 300, 'Opis može imati najviše 300 znakova.', false),
  }
}

export function parseShift(values) {
  const name = text(values.name, 100, 'Unesi naziv smene (najviše 100 znakova).')
  const date = values.date
  const parsedDay = new Date(`${date}T00:00:00Z`)
  if (!/^20\d{2}-\d{2}-\d{2}$/.test(date) || Number.isNaN(parsedDay.valueOf()) || parsedDay.toISOString().slice(0, 10) !== date) {
    throw new InputError('Izaberi ispravan datum smene.')
  }
  const time = /^([01]\d|2[0-3]):[0-5]\d$/
  if (!time.test(values.start) || !time.test(values.end)) throw new InputError('Unesi vreme početka i kraja smene.')
  if (values.end <= values.start) throw new InputError('Kraj smene mora biti posle početka.')
  const capacity = Number(values.capacity)
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 200) throw new InputError('Kapacitet mora biti ceo broj između 1 i 200.')
  return { name, date, capacity, start: values.start, end: values.end, role: role(values.role), point: recordId(values.point) }
}

function recordId(value) {
  if (typeof value !== 'string' || !/^[a-z0-9-]{1,80}$/i.test(value)) throw new InputError('Zapis ili izbor nije ispravan.')
  return value
}
