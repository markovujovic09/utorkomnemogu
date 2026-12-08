<?php
declare(strict_types=1);

function ownerExists(PDO $db): bool
{
    return (bool) $db->query("SELECT 1 FROM coordinator WHERE role = 'owner' LIMIT 1")->fetchColumn();
}

function sessionToken(bool $local): ?string
{
    $token = $_COOKIE[$local ? 'maratonhub-session' : '__Host-MaratonHUB'] ?? null;
    return is_string($token) && preg_match('/\A[a-f0-9]{64}\z/', $token) ? $token : null;
}

function authenticatedUser(PDO $db, bool $local): ?array
{
    $token = sessionToken($local);
    if ($token === null) return null;
    $query = $db->prepare('SELECT coordinator.id, coordinator.email, coordinator.role FROM sessions JOIN coordinator ON coordinator.id = sessions.coordinator_id WHERE token_hash = ? AND expires_at > ?');
    $query->execute([hash('sha256', $token), time()]);
    return $query->fetch() ?: null;
}

function authStatus(PDO $db, bool $local): array
{
    $setup = !ownerExists($db);
    return ['user' => authenticatedUser($db, $local), 'setup' => $setup, 'requiresCode' => $setup && !$local];
}

function sessionCookie(string $token, int $expiry, bool $local): void
{
    setcookie($local ? 'maratonhub-session' : '__Host-MaratonHUB', $token, [
        'expires' => $expiry, 'path' => '/', 'secure' => !$local, 'httponly' => true, 'samesite' => 'Strict',
    ]);
}

function startSession(PDO $db, bool $local, int $accountId): void
{
    $token = bin2hex(random_bytes(32));
    $expiry = time() + 8 * 60 * 60;
    $old = sessionToken($local);
    atomic($db, static function () use ($db, $token, $expiry, $old, $accountId) {
        $delete = $db->prepare('DELETE FROM sessions WHERE expires_at <= ? OR token_hash = ?');
        $delete->execute([time(), $old === null ? '' : hash('sha256', $old)]);
        $insert = $db->prepare('INSERT INTO sessions VALUES (?, ?, ?)');
        $insert->execute([hash('sha256', $token), $accountId, $expiry]);
    });
    sessionCookie($token, $expiry, $local);
}

function endSession(PDO $db, bool $local): void
{
    $token = sessionToken($local);
    if ($token !== null) {
        $delete = $db->prepare('DELETE FROM sessions WHERE token_hash = ?');
        $delete->execute([hash('sha256', $token)]);
    }
    sessionCookie('', time() - 3600, $local);
}

function limitAuthAttempts(PDO $db): void
{
    $window = intdiv(time(), 900) * 900;
    $client = (string) ($_SERVER['REMOTE_ADDR'] ?? 'unknown');
    $count = atomic($db, static function () use ($db, $window, $client) {
        $db->prepare('DELETE FROM auth_attempts WHERE window_start < ?')->execute([$window]);
        $hit = $db->prepare('INSERT INTO auth_attempts VALUES (?, ?, 1) ON CONFLICT(client, window_start) DO UPDATE SET attempts = attempts + 1 RETURNING attempts');
        $hit->execute([$client, $window]);
        return $hit->fetchColumn();
    });
    if ($count > 12) {
        header('Retry-After: ' . ($window + 900 - time()));
        throw new RejectedRequest('Previše pokušaja prijave. Probaj ponovo za nekoliko minuta.', 429);
    }
}

function clearAuthAttempts(PDO $db): void
{
    $db->prepare('DELETE FROM auth_attempts WHERE client = ?')->execute([(string) ($_SERVER['REMOTE_ADDR'] ?? 'unknown')]);
}

function accountEmail(array $body): string
{
    $email = strtolower(field($body, 'email', 180, 'Unesi imejl adresu.'));
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) inputError('Unesi ispravan imejl.');
    return $email;
}

function accountPassword(array $body, bool $creation): string
{
    $password = $body['password'] ?? '';
    if (!is_string($password) || strlen($password) > 72 || str_contains($password, "\0")) {
        inputError('Lozinka može imati do 72 bajta.');
    }
    if ($creation && mb_strlen($password, 'UTF-8') < 12) inputError('Lozinka mora imati najmanje 12 znakova.');
    return $password;
}

function passwordDigest(string $password): string
{
    $algorithm = in_array('argon2id', password_algos(), true) ? PASSWORD_ARGON2ID : PASSWORD_DEFAULT;
    return password_hash($password, $algorithm);
}

function enterWorkspace(PDO $db, array $body, bool $local, bool $setup, string $setupHash): array
{
    limitAuthAttempts($db);
    $email = accountEmail($body);
    $password = accountPassword($body, $setup);
    if ($setup) {
        if (ownerExists($db)) throw new RejectedRequest('Nalog koordinatora već postoji. Prijavi se.', 409);
        if (!$local) {
            if (!preg_match('/\A[a-f0-9]{64}\z/', $setupHash)) throw new RejectedRequest('Za podešavanje naloga potreban je paket za Hostinger.', 503);
            $code = field($body, 'code', 100, 'Unesi kod iz fajla za podešavanje.');
            if (!hash_equals($setupHash, hash('sha256', $code))) throw new RejectedRequest('Kod za podešavanje nije ispravan.', 403);
        }
        $insert = $db->prepare("INSERT INTO coordinator VALUES (1, ?, ?, 'owner') ON CONFLICT(id) DO NOTHING");
        $insert->execute([$email, passwordDigest($password)]);
        if ($insert->rowCount() !== 1) throw new RejectedRequest('Nalog je upravo napravljen. Prijavi se.', 409);
        $user = ['id' => 1, 'email' => $email, 'role' => 'owner'];
    } else {
        $query = $db->prepare('SELECT id, email, role, password_hash FROM coordinator WHERE email = ?');
        $query->execute([$email]);
        $user = $query->fetch();
        if (!$user || !password_verify($password, $user['password_hash'])) {
            throw new RejectedRequest('Imejl ili lozinka nisu ispravni.', 401);
        }
        unset($user['password_hash']);
    }
    clearAuthAttempts($db);
    startSession($db, $local, $user['id']);
    return ['user' => $user, 'setup' => false, 'requiresCode' => false];
}
