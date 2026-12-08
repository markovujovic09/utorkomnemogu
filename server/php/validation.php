<?php
declare(strict_types=1);

final class RejectedRequest extends RuntimeException
{
    public function __construct(string $message, public readonly int $status = 400)
    {
        parent::__construct($message);
    }
}

function inputError(string $message): never
{
    throw new RejectedRequest($message);
}

function field(array $row, string $key, int $maximum, string $message, bool $required = true): string
{
    $value = $row[$key] ?? '';
    if (!is_string($value)) inputError($message);
    $value = preg_replace('/^\s+|\s+$/u', '', $value) ?? '';
    if (($required && $value === '') || mb_strlen($value, 'UTF-8') > $maximum) inputError($message);
    return $value;
}

function recordId(mixed $value): string
{
    if (!is_string($value) || !preg_match('/\A[a-z0-9-]{1,80}\z/i', $value)) inputError('Zapis ili izbor nije ispravan.');
    return $value;
}

function choice(mixed $value, array $allowed, string $message): string
{
    if (!in_array($value, $allowed, true)) inputError($message);
    return $value;
}

function rows(mixed $input, callable $parse): array
{
    if (!is_array($input) || !array_is_list($input)) inputError('Podaci radnog prostora nisu ispravni.');
    $known = [];
    $records = [];
    foreach ($input as $row) {
        if (!is_array($row)) inputError('Podaci radnog prostora nisu ispravni.');
        $id = recordId($row['id'] ?? null);
        if (isset($known[$id])) inputError('Pronađeni su duplirani zapisi.');
        $known[$id] = true;
        $records[] = ['id' => $id] + $parse($row);
    }
    return $records;
}

function validateWorkspace(array $input, array $roles, array $statuses): array
{
    $revision = $input['revision'] ?? null;
    if (!is_int($revision) || $revision < 0) inputError('Verzija radnog prostora nije ispravna.');

    $volunteers = rows($input['volunteers'] ?? null, static function ($row) use ($roles, $statuses) {
        $email = strtolower(field($row, 'email', 180, 'Unesi imejl adresu.'));
        if (!preg_match('/\A[^\s@]+@[^\s@]+\.[^\s@]+\z/u', $email)) inputError('Unesi ispravan imejl.');
        $phone = field($row, 'phone', 45, 'Unesi ispravan broj telefona.', false);
        $contact = choice($row['preferredContact'] ?? 'email', ['email', 'phone'], 'Izaberi način kontakta.');
        if (($contact === 'phone' && $phone === '') || ($phone !== '' && (!preg_match('/\A\+?[\d().\s-]+\z/u', $phone) || strlen(preg_replace('/\D/', '', $phone)) < 6))) {
            inputError('Unesi ispravan broj telefona.');
        }
        return [
            'name' => field($row, 'name', 100, 'Unesi ime i prezime.'), 'email' => $email, 'phone' => $phone,
            'role' => choice($row['role'] ?? null, $roles, 'Izaberi ulogu.'),
            'status' => choice($row['status'] ?? null, $statuses, 'Izaberi status prijave.'),
            'preferredContact' => $contact, 'firstTime' => in_array($row['firstTime'] ?? false, [true, 'on'], true),
        ];
    });

    $points = rows($input['points'] ?? null, static fn ($row) => [
        'name' => field($row, 'name', 100, 'Unesi naziv punkta.'),
        'location' => field($row, 'location', 150, 'Unesi lokaciju punkta.'),
        'role' => choice($row['role'] ?? null, $roles, 'Izaberi ulogu.'),
        'description' => field($row, 'description', 300, 'Opis može imati najviše 300 znakova.', false),
    ]);

    $shifts = rows($input['shifts'] ?? null, static function ($row) use ($roles) {
        $date = field($row, 'date', 10, 'Izaberi ispravan datum smene.');
        if (!preg_match('/\A20\d{2}-\d{2}-\d{2}\z/', $date)) inputError('Izaberi ispravan datum smene.');
        $parsed = DateTimeImmutable::createFromFormat('!Y-m-d', $date);
        if (!$parsed || $parsed->format('Y-m-d') !== $date) inputError('Izaberi ispravan datum smene.');
        $start = field($row, 'start', 5, 'Unesi početak smene.');
        $end = field($row, 'end', 5, 'Unesi kraj smene.');
        $time = '/\A(?:[01]\d|2[0-3]):[0-5]\d\z/';
        if (!preg_match($time, $start) || !preg_match($time, $end) || $end <= $start) inputError('Kraj smene mora biti posle početka.');
        $capacity = $row['capacity'] ?? null;
        if (!is_int($capacity) || $capacity < 1 || $capacity > 200) inputError('Kapacitet mora biti ceo broj između 1 i 200.');
        if (!is_array($row['members'] ?? null) || !array_is_list($row['members'])) inputError('Spisak dodeljenih volontera nije ispravan.');
        return [
            'name' => field($row, 'name', 100, 'Unesi naziv smene.'), 'date' => $date, 'capacity' => $capacity,
            'start' => $start, 'end' => $end, 'point' => recordId($row['point'] ?? null),
            'role' => choice($row['role'] ?? null, $roles, 'Izaberi ulogu.'), 'members' => array_map('recordId', $row['members']),
        ];
    });

    if (count(array_unique(array_column($volunteers, 'email'))) !== count($volunteers)) inputError('Imejl adrese volontera moraju biti jedinstvene.');
    $names = array_map(static fn ($point) => mb_strtolower($point['name'], 'UTF-8'), $points);
    if (count(array_unique($names)) !== count($points)) inputError('Nazivi punktova moraju biti jedinstveni.');
    $pointIds = array_fill_keys(array_column($points, 'id'), true);
    $confirmed = array_column(array_filter($volunteers, static fn ($v) => $v['status'] === 'confirmed'), 'id');
    $confirmed = array_fill_keys($confirmed, true);
    $times = [];
    foreach ($shifts as $shift) {
        if (!isset($pointIds[$shift['point']])) inputError('Svaka smena mora biti povezana sa postojećim punktom.');
        if (count($shift['members']) > $shift['capacity']) inputError('Kapacitet smene je premašen.');
        foreach ($shift['members'] as $member) {
            if (!isset($confirmed[$member])) inputError('Na smenu mogu da se rasporede samo potvrđeni volonteri.');
            foreach ($times[$member][$shift['date']] ?? [] as [$start, $end]) {
                if ($start < $shift['end'] && $shift['start'] < $end) inputError('Volonter ima smene čiji se termini preklapaju.');
            }
            $times[$member][$shift['date']][] = [$shift['start'], $shift['end']];
        }
    }
    return compact('volunteers', 'points', 'shifts', 'revision');
}
