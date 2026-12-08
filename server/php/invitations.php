<?php
declare(strict_types=1);

function accountsAndInvites(PDO $db): array
{
    $accounts = $db->query('SELECT id, email, role FROM coordinator ORDER BY id')->fetchAll();
    $invites = $db->query('SELECT id, email, expires_at AS expiresAt, used_at AS usedAt, revoked_at AS revokedAt FROM coordinator_invites ORDER BY id DESC')->fetchAll();
    return ['accounts' => $accounts, 'invites' => $invites];
}

function createInvite(PDO $db, int $ownerId, array $body): array
{
    $email = accountEmail($body);
    return atomic($db, static function () use ($db, $ownerId, $email) {
        $account = $db->prepare('SELECT 1 FROM coordinator WHERE email = ?');
        $account->execute([$email]);
        if ($account->fetchColumn()) inputError('Za ovaj imejl već postoji nalog.');

        $now = time();
        $existing = $db->prepare('SELECT 1 FROM coordinator_invites WHERE email = ? AND used_at IS NULL AND revoked_at IS NULL AND expires_at > ?');
        $existing->execute([$email, $now]);
        if ($existing->fetchColumn()) inputError('Za ovaj imejl već postoji aktivna pozivnica. Opozovi je pre pravljenja nove.');

        $token = bin2hex(random_bytes(32));
        $insert = $db->prepare('INSERT INTO coordinator_invites (email, token_hash, created_by, expires_at) VALUES (?, ?, ?, ?)');
        $insert->execute([$email, hash('sha256', $token), $ownerId, $now + 48 * 60 * 60]);
        return ['token' => $token, 'inviteId' => (int) $db->lastInsertId()] + accountsAndInvites($db);
    });
}

function revokeInvite(PDO $db, array $body): array
{
    $id = $body['id'] ?? null;
    if (!is_int($id) || $id < 1) inputError('Izaberi pozivnicu.');
    return atomic($db, static function () use ($db, $id) {
        $now = time();
        $query = $db->prepare('UPDATE coordinator_invites SET revoked_at = ? WHERE id = ? AND used_at IS NULL AND revoked_at IS NULL AND expires_at > ?');
        $query->execute([$now, $id, $now]);
        return accountsAndInvites($db);
    });
}

function activeInviteId(PDO $db, string $email, string $digest): int
{
    $query = $db->prepare('SELECT id FROM coordinator_invites WHERE token_hash = ? AND email = ? AND used_at IS NULL AND revoked_at IS NULL AND expires_at > ?');
    $query->execute([$digest, $email, time()]);
    $id = $query->fetchColumn();
    if (!$id) throw new RejectedRequest('Pozivnica je istekla, već je iskorišćena ili ne važi za ovaj imejl.', 403);
    return $id;
}

function redeemInvite(PDO $db, array $body, bool $local): array
{
    limitAuthAttempts($db);
    $email = accountEmail($body);
    $token = field($body, 'token', 64, 'Otvori link iz pozivnice.');
    if (!preg_match('/\A[a-f0-9]{64}\z/', $token)) inputError('Link pozivnice nije ispravan.');
    $digest = hash('sha256', $token);
    activeInviteId($db, $email, $digest);
    $passwordHash = passwordDigest(accountPassword($body, true));

    $id = atomic($db, static function () use ($db, $email, $digest, $passwordHash) {
        $inviteId = activeInviteId($db, $email, $digest);
        $insert = $db->prepare("INSERT INTO coordinator (email, password_hash, role) VALUES (?, ?, 'coordinator') ON CONFLICT(email) DO NOTHING");
        $insert->execute([$email, $passwordHash]);
        if ($insert->rowCount() !== 1) throw new RejectedRequest('Za ovaj imejl već postoji nalog. Prijavi se.', 409);
        $id = (int) $db->lastInsertId();
        $db->prepare('UPDATE coordinator_invites SET used_at = ? WHERE id = ?')->execute([time(), $inviteId]);
        return $id;
    });
    clearAuthAttempts($db);
    startSession($db, $local, $id);
    return ['user' => ['id' => $id, 'email' => $email, 'role' => 'coordinator'], 'setup' => false, 'requiresCode' => false];
}
