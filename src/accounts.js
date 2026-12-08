import { escapeHtml, icon } from './views.js'

const dateFormat = new Intl.DateTimeFormat('sr-Latn-RS', { dateStyle: 'medium', timeStyle: 'short' })

function invitationRow(invite) {
  const active = !invite.usedAt && !invite.revokedAt && invite.expiresAt > Date.now() / 1000
  const status = invite.usedAt ? 'Iskorišćena' : invite.revokedAt ? 'Opozvana' : active ? 'Aktivna' : 'Istekla'
  return `<li><span><strong>${escapeHtml(invite.email)}</strong><small>${status}${active ? ` do ${dateFormat.format(invite.expiresAt * 1000)}` : ''}</small></span>
    ${active ? `<button class="button secondary" data-action="revoke-invite" data-id="${invite.id}">Opozovi</button>` : ''}</li>`
}

export function accountsPage(accounts, error, link) {
  return `<div class="page-heading"><div><h1>Koordinatori</h1><p>Nalozi i pozivnice za pristup MaratonHUB-u</p></div></div>
    ${accounts && error ? `<p class="form-error accounts-error" role="alert">${escapeHtml(error)}</p>` : ''}
    ${accounts ? `<div class="accounts-grid">
      <section class="panel accounts-panel">
        <h2>Pozovi koordinatora</h2>
        <form class="invite-form" data-form="invite" novalidate>
          <label class="field"><span>Imejl osobe koju pozivaš</span><input type="email" name="email" maxlength="180" required></label>
          <button type="submit" class="button primary">${icon('plus')}Napravi pozivnicu</button>
          <p class="form-error" role="alert" hidden></p>
        </form>
        ${link ? `<div class="invite-link"><label class="field"><span>Link za pozivnicu</span><input readonly value="${escapeHtml(link)}"></label>
          <button type="button" class="button secondary" data-action="copy-invite">${icon('copy')}Kopiraj link</button></div>` : ''}
        <p class="accounts-note">Pozivnica važi 48 sati i može da se iskoristi jednom. Prosledi link osobi koju pozivaš.</p>
      </section>
      <section class="panel accounts-panel">
        <h2>Postojeći nalozi</h2>
        <ul class="accounts-list">${accounts.accounts.map(account => `<li><span><strong>${escapeHtml(account.email)}</strong><small>${account.role === 'owner' ? 'Prvi koordinator' : 'Koordinator'}</small></span></li>`).join('')}</ul>
      </section>
      <section class="panel accounts-panel accounts-history">
        <h2>Pozivnice</h2>
        ${accounts.invites.length ? `<ul class="accounts-list">${accounts.invites.map(invitationRow).join('')}</ul>` : '<p class="accounts-note">Još nema pozivnica.</p>'}
      </section>
    </div>` : `<div class="panel widget-empty">${error ? `<p role="alert">${escapeHtml(error)}</p><button class="button secondary retry-button" data-action="retry-accounts">Pokušaj ponovo</button>` : '<p role="status">Učitavanje naloga…</p>'}</div>`}`
}
