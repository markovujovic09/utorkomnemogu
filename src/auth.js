import { icon, escapeHtml, marathonLogo, marathonPhoto } from './views.js'

export function authScreen(session, message = '') {
  const setup = session?.setup
  const joining = Boolean(session && invitationToken())
  const creating = setup || joining
  const title = joining ? 'Prihvati pozivnicu' : setup ? 'Napravi nalog koordinatora' : 'Prijava koordinatora'
  const form = `<form class="auth-form" data-mode="${joining ? 'join' : setup ? 'setup' : 'login'}" novalidate>
    <label class="field"><span>Imejl</span><input name="email" type="email" autocomplete="username" required /></label>
    <label class="field"><span>Lozinka</span><input name="password" type="password" autocomplete="${creating ? 'new-password' : 'current-password'}" required /></label>
    ${creating ? '<label class="field"><span>Ponovi lozinku</span><input name="confirmation" type="password" autocomplete="new-password" required /></label><p class="auth-hint">Lozinka mora imati najmanje 12 znakova.</p>' : ''}
    ${setup && !joining && session?.requiresCode ? '<label class="field"><span>Kod za podešavanje</span><input name="code" type="text" autocomplete="off" required /></label>' : ''}
    <p class="form-error" role="alert"${message ? '' : ' hidden'}>${escapeHtml(message)}</p>
    <button class="button primary" type="submit">${creating ? 'Napravi nalog' : 'Prijavi se'}${icon('arrow-right')}</button>
    ${joining ? '<a class="text-link" href="#pregled">Nazad na prijavu</a>' : ''}
  </form>`
  return `<main class="auth-layout">
    <section class="auth-card" aria-labelledby="auth-title">
      <div class="auth-logo">${marathonLogo()}</div>
      <h1 id="auth-title">${session ? title : message ? 'Server nije dostupan' : 'MaratonHUB'}</h1>
      ${session ? `<p class="auth-subtitle">${joining ? 'Upiši imejl na koji je pozivnica napravljena i izaberi lozinku.' : setup ? 'Ovaj nalog ima pristup prijavama volontera, rasporedu i pozivnicama.' : 'Upravljanje volonterima i smenama Beogradskog maratona.'}</p>${form}` : message ? `<p class="auth-subtitle" role="alert">${escapeHtml(message)}</p><button class="button secondary retry-button" data-action="retry-auth">Pokušaj ponovo</button>` : '<p class="auth-subtitle" role="status">Provera sesije…</p>'}
    </section>
    ${marathonPhoto('auth-photo')}
  </main>`
}

export function invitationToken() {
  return /^#pozivnica=([a-f0-9]{64})$/.exec(location.hash)?.[1] ?? ''
}

export function readCredentials(form) {
  const values = Object.fromEntries(new FormData(form))
  const email = values.email.trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Unesi ispravan imejl.')
  if (!values.password) throw new Error('Unesi lozinku.')
  if (new TextEncoder().encode(values.password).length > 72) throw new Error('Lozinka može imati do 72 bajta.')
  if (form.dataset.mode !== 'login') {
    if (Array.from(values.password).length < 12) throw new Error('Lozinka mora imati najmanje 12 znakova.')
    if (values.password !== values.confirmation) throw new Error('Lozinke se ne podudaraju.')
  }
  const code = values.code?.trim()
  if (values.code !== undefined && !code) throw new Error('Unesi kod iz fajla za podešavanje.')
  return { email, password: values.password, code, token: form.dataset.mode === 'join' ? invitationToken() : undefined }
}
