<?php
declare(strict_types=1);

function databaseFile(bool $local): string
{
    if ($local && ($localDb = getenv('MARATONHUB_DB'))) {
        return $localDb;
    }

    // On hPanel, keep the database alongside public_html, outside the website.
    $root = str_replace('\\', '/', (string) ($_SERVER['DOCUMENT_ROOT'] ?? ''));
    if (!preg_match('~^(.+/domains/[^/]+)/public_html(?:/|$)~', $root, $matches)) {
        throw new RuntimeException('A private directory for the database could not be resolved.');
    }
    return $matches[1] . '/.maratonhub/' . substr(hash('sha256', rtrim($root, '/')), 0, 16) . '/maratonhub.sqlite';
}

function atomic(PDO $db, callable $transaction, bool $write = true): mixed
{
    $db->exec($write ? 'BEGIN IMMEDIATE' : 'BEGIN');
    try {
        $result = $transaction();
        $db->exec('COMMIT');
        return $result;
    } catch (Throwable $error) {
        $db->exec('ROLLBACK');
        throw $error;
    }
}

function openWorkspace(string $file, array $seed): PDO
{
    if ($file !== ':memory:') {
        $directory = dirname($file);
        if (!is_dir($directory) && !@mkdir($directory, 0700, true) && !is_dir($directory)) {
            throw new RuntimeException('The SQLite directory could not be created.');
        }
    }
    $db = new PDO('sqlite:' . $file, null, null, [PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
    $db->exec('PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;');
    $db->exec(<<<'SQL'
        CREATE TABLE IF NOT EXISTS workspace (id INTEGER PRIMARY KEY CHECK (id = 1), revision INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS volunteers (
          id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, phone TEXT NOT NULL,
          role TEXT NOT NULL, status TEXT NOT NULL, preferred_contact TEXT NOT NULL,
          first_time INTEGER NOT NULL CHECK (first_time IN (0, 1))
        );
        CREATE TABLE IF NOT EXISTS points (
          id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, location TEXT NOT NULL, role TEXT NOT NULL, description TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS shifts (
          id TEXT PRIMARY KEY, name TEXT NOT NULL, point TEXT NOT NULL REFERENCES points(id), role TEXT NOT NULL,
          date TEXT NOT NULL, start TEXT NOT NULL, end TEXT NOT NULL, capacity INTEGER NOT NULL CHECK (capacity BETWEEN 1 AND 200)
        );
        CREATE TABLE IF NOT EXISTS assignments (
          shift_id TEXT NOT NULL REFERENCES shifts(id) ON DELETE CASCADE,
          volunteer_id TEXT NOT NULL REFERENCES volunteers(id) ON DELETE CASCADE,
          PRIMARY KEY (shift_id, volunteer_id)
        );
        CREATE TABLE IF NOT EXISTS coordinator (
          id INTEGER PRIMARY KEY, email TEXT NOT NULL COLLATE NOCASE UNIQUE, password_hash TEXT NOT NULL,
          role TEXT NOT NULL CHECK (role IN ('owner', 'coordinator'))
        );
        CREATE TABLE IF NOT EXISTS sessions (
          token_hash TEXT PRIMARY KEY, coordinator_id INTEGER NOT NULL REFERENCES coordinator(id) ON DELETE CASCADE,
          expires_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS auth_attempts (
          client TEXT NOT NULL, window_start INTEGER NOT NULL, attempts INTEGER NOT NULL,
          PRIMARY KEY (client, window_start)
        );
        SQL);
    migrateCoordinatorAccounts($db);
    $db->exec(<<<'SQL'
        CREATE TABLE IF NOT EXISTS coordinator_invites (
          id INTEGER PRIMARY KEY, email TEXT NOT NULL COLLATE NOCASE, token_hash TEXT NOT NULL UNIQUE,
          created_by INTEGER NOT NULL REFERENCES coordinator(id), expires_at INTEGER NOT NULL,
          used_at INTEGER, revoked_at INTEGER
        );
        SQL);
    if (revision($db) === false) {
        atomic($db, static function () use ($db, $seed) {
            if (revision($db) === false) {
                insertRecords($db, $seed);
                $db->exec('INSERT INTO workspace VALUES (1, 0)');
            }
        });
    }
    return $db;
}

function migrateCoordinatorAccounts(PDO $db): void
{
    $hasRole = static fn () => in_array('role', array_column($db->query('PRAGMA table_info(coordinator)')->fetchAll(), 'name'), true);
    if ($hasRole()) return;

    atomic($db, static function () use ($db, $hasRole) {
        if ($hasRole()) return;
        $db->exec(<<<'SQL'
            CREATE TABLE coordinator_next (
              id INTEGER PRIMARY KEY, email TEXT NOT NULL COLLATE NOCASE UNIQUE, password_hash TEXT NOT NULL,
              role TEXT NOT NULL CHECK (role IN ('owner', 'coordinator'))
            );
            CREATE TABLE sessions_next (
              token_hash TEXT PRIMARY KEY, coordinator_id INTEGER NOT NULL REFERENCES coordinator_next(id) ON DELETE CASCADE,
              expires_at INTEGER NOT NULL
            );
            INSERT INTO coordinator_next SELECT id, email, password_hash, 'owner' FROM coordinator;
            INSERT INTO sessions_next SELECT token_hash, coordinator_id, expires_at FROM sessions;
            DROP TABLE sessions;
            DROP TABLE coordinator;
            ALTER TABLE coordinator_next RENAME TO coordinator;
            ALTER TABLE sessions_next RENAME TO sessions;
            SQL);
    });
}

function revision(PDO $db): int|false
{
    return $db->query('SELECT revision FROM workspace WHERE id = 1')->fetchColumn();
}

function insertRecords(PDO $db, array $workspace): void
{
    $volunteer = $db->prepare('INSERT INTO volunteers VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
    $point = $db->prepare('INSERT INTO points VALUES (?, ?, ?, ?, ?)');
    $shift = $db->prepare('INSERT INTO shifts VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
    $assignment = $db->prepare('INSERT INTO assignments VALUES (?, ?)');

    foreach ($workspace['volunteers'] as $row) {
        $volunteer->execute([$row['id'], $row['name'], $row['email'], $row['phone'], $row['role'], $row['status'], $row['preferredContact'], (int) $row['firstTime']]);
    }
    foreach ($workspace['points'] as $row) {
        $point->execute([$row['id'], $row['name'], $row['location'], $row['role'], $row['description']]);
    }
    foreach ($workspace['shifts'] as $row) {
        $shift->execute([$row['id'], $row['name'], $row['point'], $row['role'], $row['date'], $row['start'], $row['end'], $row['capacity']]);
        foreach ($row['members'] as $member) {
            $assignment->execute([$row['id'], $member]);
        }
    }
}

function readWorkspace(PDO $db): array
{
    $volunteers = $db->query('SELECT id, name, email, phone, role, status, preferred_contact AS preferredContact, first_time AS firstTime FROM volunteers ORDER BY rowid')->fetchAll();
    foreach ($volunteers as &$volunteer) {
        $volunteer['firstTime'] = (bool) $volunteer['firstTime'];
    }
    unset($volunteer);
    $points = $db->query('SELECT * FROM points ORDER BY rowid')->fetchAll();
    $shifts = $db->query('SELECT * FROM shifts ORDER BY rowid')->fetchAll();
    $members = [];
    foreach ($db->query('SELECT shift_id, volunteer_id FROM assignments ORDER BY rowid') as $row) {
        $members[$row['shift_id']][] = $row['volunteer_id'];
    }
    foreach ($shifts as &$shift) {
        $shift['members'] = $members[$shift['id']] ?? [];
    }
    unset($shift);
    return ['volunteers' => $volunteers, 'points' => $points, 'shifts' => $shifts, 'revision' => revision($db)];
}

function writeWorkspace(PDO $db, array $workspace): array
{
    return atomic($db, static function () use ($db, $workspace) {
        if (revision($db) !== $workspace['revision']) {
            return ['conflict' => true] + readWorkspace($db);
        }
        $db->exec('DELETE FROM shifts; DELETE FROM points; DELETE FROM volunteers;');
        insertRecords($db, $workspace);
        $db->exec('UPDATE workspace SET revision = revision + 1 WHERE id = 1');
        return readWorkspace($db);
    });
}
