<?php
declare(strict_types=1);

require __DIR__ . '/validation.php';
require __DIR__ . '/workspace.php';
require __DIR__ . '/auth.php';
require __DIR__ . '/invitations.php';

function respond(int $status, array $result): never
{
    http_response_code($status);
    header_remove('X-Powered-By');
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store, private');
    header('X-Content-Type-Options: nosniff');
    echo json_encode($result, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
    exit;
}

function jsonInput(bool $local, int $limit): array
{
    $host = strtolower((string) ($_SERVER['HTTP_HOST'] ?? ''));
    $origin = strtolower((string) ($_SERVER['HTTP_ORIGIN'] ?? ''));
    $expected = ($local ? 'http://' : 'https://') . $host;
    if (($origin !== '' && !hash_equals($expected, $origin)) || ($_SERVER['HTTP_SEC_FETCH_SITE'] ?? '') === 'cross-site') {
        throw new RejectedRequest('Zahtev mora biti poslat sa istog sajta.', 403);
    }
    $type = strtolower(explode(';', (string) ($_SERVER['CONTENT_TYPE'] ?? ''))[0]);
    if ($type !== 'application/json') throw new RejectedRequest('Zahtev mora sadržati JSON podatke.', 415);
    $body = file_get_contents('php://input', false, null, 0, $limit + 1);
    if ($body === false || strlen($body) > $limit) throw new RejectedRequest('Zahtev je prevelik.', 413);
    $values = json_decode($body, true);
    if (!is_array($values) || !str_starts_with(ltrim($body), '{')) inputError('JSON podaci nisu ispravni.');
    return $values;
}

try {
    $routes = [
        'session' => ['GET'], 'login' => ['POST'], 'setup' => ['POST'], 'logout' => ['POST'],
        'join' => ['POST'], 'accounts' => ['GET', 'POST', 'DELETE'], 'workspace' => ['GET', 'PUT'],
    ];
    $route = $_GET['route'] ?? '';
    $method = $_SERVER['REQUEST_METHOD'] ?? '';
    if (!is_string($route) || !isset($routes[$route])) respond(404, ['error' => 'Traženi API nije pronađen.']);
    if (!in_array($method, $routes[$route], true)) {
        header('Allow: ' . implode(', ', $routes[$route]));
        respond(405, ['error' => 'Metod nije podržan.']);
    }

    $local = PHP_SAPI === 'cli-server' && getenv('MARATONHUB_LOCAL') === '1';
    $config = require ($local ? getenv('MARATONHUB_CONFIG') : __DIR__ . '/build-data.php');
    $db = openWorkspace(databaseFile($local), $config['seed']);

    if ($route === 'session') respond(200, authStatus($db, $local));
    if ($route === 'login' || $route === 'setup') {
        respond(200, enterWorkspace($db, jsonInput($local, 4096), $local, $route === 'setup', $config['setupHash']));
    }
    if ($route === 'join') respond(201, redeemInvite($db, jsonInput($local, 4096), $local));
    if ($route === 'logout') {
        jsonInput($local, 4096);
        endSession($db, $local);
        respond(200, authStatus($db, $local));
    }
    $user = authenticatedUser($db, $local);
    if (!$user) respond(401, ['error' => 'Prijavi se da bi pristupio radnom prostoru.']);
    if ($route === 'accounts') {
        if ($user['role'] !== 'owner') respond(403, ['error' => 'Pozivnice izdaje prvi koordinator.']);
        if ($method === 'GET') respond(200, atomic($db, static fn () => accountsAndInvites($db), false));
        $body = jsonInput($local, 4096);
        if ($method === 'POST') respond(201, createInvite($db, $user['id'], $body));
        respond(200, revokeInvite($db, $body));
    }
    if ($method === 'GET') respond(200, atomic($db, static fn () => readWorkspace($db), false));

    $workspace = validateWorkspace(jsonInput($local, 1024 * 1024), $config['roles'], $config['statuses']);
    $saved = writeWorkspace($db, $workspace);
    respond(isset($saved['conflict']) ? 409 : 200, $saved);
} catch (RejectedRequest $error) {
    respond($error->status, ['error' => $error->getMessage()]);
} catch (Throwable $error) {
    error_log('MaratonHUB API: ' . $error->getMessage());
    respond(503, ['error' => 'Server ne može da otvori bazu. Proveri da li su pdo_sqlite i mbstring uključeni i da je folder za podatke upisiv.']);
}
