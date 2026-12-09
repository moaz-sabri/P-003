<?php
// Managed by Foundation (kit/full-stack/app/Core) — do not edit in the project.
declare(strict_types=1);

namespace App\Core;

/**
 * Plain-SQL migrations, portable between MySQL and SQLite.
 *
 * - Files: database/migrations/NNNN_description.sql, applied once each, in filename order.
 *   Never edit or reorder an applied file — add a new one.
 * - Applied files are recorded in the `migrations` table.
 * - Placeholders: {ID} auto-increment primary key, {TEXT} long text, {INT} integer,
 *   {NOW} DEFAULT CURRENT_TIMESTAMP, {ENGINE} MySQL table options (empty on SQLite).
 * - `php bin/console migrate:baseline` marks every file as applied (for databases created before v2).
 */
final class Migrator
{
    public static function run(): array
    {
        self::ensureTable();
        $done = self::applied();
        $ran = [];
        foreach (self::files() as $file) {
            $name = basename($file);
            if (isset($done[$name])) {
                continue;
            }
            foreach (self::statements((string) file_get_contents($file)) as $sql) {
                Database::pdo()->exec(strtr($sql, self::placeholders()));
            }
            Database::table('migrations')->insert(['name' => $name, 'applied_at' => date('Y-m-d H:i:s')]);
            $ran[] = $name;
        }
        return $ran;
    }

    /** Call at the top of app/routes.php: a host without SSH gets its tables on the first request. */
    public static function ensure(): void
    {
        if (self::pending()) {
            self::run();
        }
    }

    /** Marks migrations as applied without running them: all of them, or only the given file names. */
    public static function baseline(?array $only = null): array
    {
        self::ensureTable();
        $done = self::applied();
        $marked = [];
        foreach (self::files() as $file) {
            $name = basename($file);
            if (!isset($done[$name]) && ($only === null || in_array($name, $only, true))) {
                Database::table('migrations')->insert(['name' => $name, 'applied_at' => date('Y-m-d H:i:s')]);
                $marked[] = $name;
            }
        }
        return $marked;
    }

    public static function pending(): array
    {
        self::ensureTable();
        $done = self::applied();
        return array_values(array_filter(array_map('basename', self::files()), fn (string $n) => !isset($done[$n])));
    }

    /** @return array<string,string> */
    public static function placeholders(): array
    {
        $sqlite = Database::isSqlite();
        return [
            '{ID}' => $sqlite ? 'INTEGER PRIMARY KEY AUTOINCREMENT' : 'INT UNSIGNED AUTO_INCREMENT PRIMARY KEY',
            '{TEXT}' => $sqlite ? 'TEXT' : 'LONGTEXT',
            '{TXT}' => $sqlite ? 'TEXT' : 'LONGTEXT',
            '{INT}' => $sqlite ? 'INTEGER' : 'INT',
            '{NOW}' => 'DEFAULT CURRENT_TIMESTAMP',
            '{ENGINE}' => $sqlite ? '' : ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci',
        ];
    }

    private static function ensureTable(): void
    {
        $id = Database::isSqlite() ? 'INTEGER PRIMARY KEY AUTOINCREMENT' : 'INT UNSIGNED AUTO_INCREMENT PRIMARY KEY';
        Database::pdo()->exec("CREATE TABLE IF NOT EXISTS migrations (id $id, name VARCHAR(190) NOT NULL UNIQUE, applied_at VARCHAR(19) NOT NULL)");
    }

    /** @return array<string,true> */
    private static function applied(): array
    {
        return array_fill_keys(Database::table('migrations')->pluck('name')->all(), true);
    }

    /** @return list<string> */
    private static function files(): array
    {
        $files = glob(base_path('database/migrations') . '/*.sql') ?: [];
        sort($files, SORT_STRING);
        return $files;
    }

    /** @return list<string> */
    private static function statements(string $sql): array
    {
        $lines = [];
        foreach (explode("\n", $sql) as $line) {
            $line = rtrim($line);
            if ($line === '' || str_starts_with(ltrim($line), '--')) {
                continue;
            }
            $lines[] = $line;
        }
        return array_values(array_filter(array_map('trim', explode(';', implode("\n", $lines))), fn (string $s) => $s !== ''));
    }
}
