<?php
// Managed by Foundation (kit/full-stack/app/Core) — do not edit in the project.
declare(strict_types=1);

namespace App\Core;

use Illuminate\Container\Container;
use Illuminate\Database\Capsule\Manager as Capsule;
use Illuminate\Database\Connection;
use Illuminate\Database\Query\Builder;
use Illuminate\Events\Dispatcher;
use PDO;

/**
 * Eloquent (illuminate/database) without Laravel.
 * MySQL 8 by default; DB_DRIVER=sqlite for local tests or tiny hosts.
 *
 *   Database::boot();                         // once, in app/bootstrap.php
 *   Database::table('items')->where(...)      // query builder (Repositories only)
 *   Item::query()->find($id)                  // Eloquent models (Repositories only)
 */
final class Database
{
    private static ?Capsule $capsule = null;

    public static function boot(): void
    {
        if (self::$capsule) {
            return;
        }
        $capsule = new Capsule();
        $capsule->addConnection(self::config());
        if (class_exists(Dispatcher::class)) {
            $capsule->setEventDispatcher(new Dispatcher(new Container()));
        }
        $capsule->setAsGlobal();
        $capsule->bootEloquent();
        self::$capsule = $capsule;
        if (self::isSqlite()) {
            self::pdo()->exec('PRAGMA foreign_keys = ON');
        }
    }

    /** @return array<string,mixed> */
    public static function config(): array
    {
        if (self::isSqlite()) {
            $path = base_path((string) env('DB_PATH', 'storage/db/app.sqlite'));
            if ($path !== base_path(':memory:') && !is_dir(dirname($path)) && !@mkdir(dirname($path), 0750, true) && !is_dir(dirname($path))) {
                throw new \RuntimeException('SQLite directory cannot be created: ' . dirname($path));
            }
            // Illuminate refuses a missing SQLite file (first run on a new host).
            if (!str_ends_with($path, ':memory:') && !is_file($path) && !@touch($path)) {
                throw new \RuntimeException('SQLite database file cannot be created: ' . $path);
            }
            return ['driver' => 'sqlite', 'database' => str_ends_with($path, ':memory:') ? ':memory:' : $path, 'prefix' => '', 'foreign_key_constraints' => true];
        }
        return [
            'driver' => 'mysql',
            'host' => (string) env('DB_HOST', '127.0.0.1'),
            'port' => (string) env('DB_PORT', '3306'),
            'database' => (string) env('DB_NAME', 'app'),
            'username' => (string) env('DB_USER', 'app'),
            'password' => (string) env('DB_PASSWORD', ''),
            'charset' => 'utf8mb4',
            'collation' => 'utf8mb4_unicode_ci',
            'prefix' => '',
            'options' => [PDO::ATTR_EMULATE_PREPARES => false],
        ];
    }

    public static function isSqlite(): bool
    {
        return env('DB_DRIVER', 'mysql') === 'sqlite';
    }

    public static function connection(): Connection
    {
        self::boot();
        return Capsule::connection();
    }

    public static function table(string $table): Builder
    {
        return self::connection()->table($table);
    }

    public static function pdo(): PDO
    {
        return self::connection()->getPdo();
    }

    /** Runs $fn inside a transaction; rolls back on any exception. */
    public static function transaction(callable $fn): mixed
    {
        return self::connection()->transaction($fn);
    }

    /** Raw SELECT → list of associative arrays (for reports the builder cannot express). */
    public static function select(string $sql, array $bindings = []): array
    {
        return array_map(static fn ($row): array => (array) $row, self::connection()->select($sql, $bindings));
    }

    /** Only for tests: forget the connection so the next boot() opens a fresh one. */
    public static function reset(): void
    {
        self::$capsule = null;
    }
}
