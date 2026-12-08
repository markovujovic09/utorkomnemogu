export const roles = {
  start: { name: 'Organizacija starta' },
  okrepa: { name: 'Okrepa trkača' },
  trasa: { name: 'Usmeravanje na trasi' },
  paketi: { name: 'Podela startnih paketa' },
  cilj: { name: 'Podrška na cilju' },
}

export const statuses = {
  confirmed: { name: 'Potvrđen', tone: 'green' },
  pending: { name: 'Na čekanju', tone: 'orange' },
  unavailable: { name: 'Nedostupan', tone: 'gray' },
}

const defaultPoints = [
  { id: 'start', name: 'Start', location: 'Bulevar kralja Aleksandra', description: 'Doček trkača i usmeravanje ka startnim zonama.', role: 'start' },
  { id: 'usce', name: 'Ušće', location: 'Bulevar Nikole Tesle', description: 'Podela vode i osveženja trkačima na trasi.', role: 'okrepa' },
  { id: 'most', name: 'Brankov most', location: 'Prilaz sa novobeogradske strane', description: 'Usmeravanje učesnika na ulazu na most.', role: 'trasa' },
  { id: 'trasa', name: 'Novi Beograd', location: 'Bulevar Mihajla Pupina', description: 'Pomoć učesnicima kod raskrsnice i informisanje publike.', role: 'trasa' },
  { id: 'cilj', name: 'Cilj', location: 'Terazije', description: 'Podela medalja i usmeravanje kroz ciljnu zonu.', role: 'cilj' },
  { id: 'expo', name: 'Maratonski EXPO', location: 'Beogradski sajam', description: 'Preuzimanje startnih brojeva i paketa uoči trke.', role: 'paketi' },
]

const people = [
  ['Ana Jovanović', 'ana.jovanovic', 'start'],
  ['Marko Petrović', 'marko.petrovic', 'start'],
  ['Milica Stojanović', 'milica.stojanovic', 'cilj'],
  ['Luka Nikolić', 'luka.nikolic', 'cilj'],
  ['Jelena Pavlović', 'jelena.pavlovic', 'start'],
  ['Stefan Ilić', 'stefan.ilic', 'cilj'],
  ['Sara Marković', 'sara.markovic', 'okrepa'],
  ['Nikola Đorđević', 'nikola.djordjevic', 'okrepa'],
  ['Teodora Simić', 'teodora.simic', 'okrepa'],
  ['Petar Vasić', 'petar.vasic', 'okrepa'],
  ['Katarina Matić', 'katarina.matic', 'okrepa'],
  ['Vuk Kostić', 'vuk.kostic', 'okrepa'],
  ['Marija Savić', 'marija.savic', 'trasa'],
  ['Filip Lukić', 'filip.lukic', 'trasa'],
  ['Tijana Popović', 'tijana.popovic', 'trasa'],
  ['Miloš Ristić', 'milos.ristic', 'paketi'],
  ['Una Tomić', 'una.tomic', 'paketi'],
  ['Aleksandar Radić', 'aleksandar.radic', 'paketi'],
  ['Ivana Milić', 'ivana.milic', 'paketi'],
  ['Ognjen Savić', 'ognjen.savic', 'okrepa'],
  ['Nevena Đurić', 'nevena.djuric', 'start'],
  ['Mina Kovačević', 'mina.kovacevic', 'okrepa'],
  ['Jovan Cvetković', 'jovan.cvetkovic', 'trasa'],
  ['Sofija Janković', 'sofija.jankovic', 'cilj'],
]

const raceDay = '2027-04-18'
const expoDay = '2027-04-17'

// Used only to recognize unchanged starter shifts from the previous version.
const legacyShifts = [
  { id: 'expo1', name: 'Preuzimanje paketa · jutro', point: 'expo', role: 'paketi', date: expoDay, start: '09:00', end: '13:00', capacity: 5, members: [1, 2, 16, 17, 18] },
  { id: 'expo2', name: 'Preuzimanje paketa · popodne', point: 'expo', role: 'paketi', date: expoDay, start: '13:00', end: '17:00', capacity: 5, members: [3, 4, 5, 16, 17] },
  { id: 'prep', name: 'Priprema startne zone', point: 'start', role: 'start', date: raceDay, start: '06:00', end: '07:00', capacity: 3, members: [13, 14, 15] },
  { id: 'start', name: 'Doček na startu', point: 'start', role: 'start', date: raceDay, start: '07:00', end: '09:30', capacity: 6, members: [1, 2, 3, 4, 5, 6] },
  { id: 'usce', name: 'Osveženje na Ušću', point: 'usce', role: 'okrepa', date: raceDay, start: '08:30', end: '12:30', capacity: 8, members: [7, 8, 9, 10, 11, 12] },
  { id: 'trasa', name: 'Usmeravanje trkača', point: 'trasa', role: 'trasa', date: raceDay, start: '09:00', end: '13:00', capacity: 5, members: [13, 14, 15] },
  { id: 'most', name: 'Podrška na mostu', point: 'most', role: 'trasa', date: raceDay, start: '09:30', end: '12:30', capacity: 4, members: [] },
  { id: 'cilj', name: 'Podela medalja', point: 'cilj', role: 'cilj', date: raceDay, start: '10:30', end: '15:30', capacity: 6, members: [1, 2, 3, 4, 5, 6] },
]

const storageKey = 'maratonhub-v2'

function readData(key) {
  try {
    const saved = JSON.parse(localStorage.getItem(key))
    if (Array.isArray(saved?.volunteers) && Array.isArray(saved.shifts)) return saved
  } catch {
    // The app can run without browser storage.
  }
  return null
}

function isUnchangedLegacyShift(shift) {
  const original = legacyShifts.find(item => item.id === shift.id)
  if (!original) return false
  const { members, ...fields } = original
  return Object.entries(fields).every(([field, value]) => shift[field] === value)
    && shift.members.length === members.length
    && members.every((member, index) => shift.members[index] === `v${member}`)
}

export function previousWorkspace() {
  const saved = readData(storageKey)
  if (Array.isArray(saved?.points)) return saved

  const legacy = readData('maratonhub-v1')
  if (!legacy) return null
  return {
    volunteers: legacy.volunteers,
    shifts: legacy.shifts.filter(shift => !isUnchangedLegacyShift(shift)),
    points: initialWorkspace().points,
  }
}

export function initialWorkspace() {
  return {
    volunteers: people.map(([name, email, role], index) => ({
      id: `v${index + 1}`,
      name,
      email: `${email}@example.com`,
      phone: '',
      role,
      status: index < 18 ? 'confirmed' : 'pending',
      preferredContact: 'email',
      firstTime: false,
    })),
    shifts: [],
    points: defaultPoints.map(point => ({ ...point })),
  }
}

export function compareShifts(a, b) {
  return `${a.date} ${a.start}`.localeCompare(`${b.date} ${b.start}`)
}

export function pointCoverage(pointId, shifts) {
  const matching = shifts.filter(shift => shift.point === pointId)
  const filled = matching.reduce((sum, shift) => sum + shift.members.length, 0)
  const capacity = matching.reduce((sum, shift) => sum + shift.capacity, 0)
  const status = matching.length === 0 ? 'unscheduled' : filled === 0 ? 'empty' : filled === capacity ? 'full' : 'partial'
  return { status, filled, capacity, count: matching.length }
}

export function hasConflict(shifts, candidate, volunteerId) {
  return shifts.some(shift => shift.id !== candidate.id && shift.members.includes(volunteerId)
    && shift.date === candidate.date && shift.start < candidate.end && candidate.start < shift.end)
}
