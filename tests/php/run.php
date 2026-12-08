<?php
// Managed by Foundation (kit/full-stack/tests/php/run.php) — do not edit in the project.
// Runs every tests/php/*Test.php. Each test file returns ['name' => fn () => …]; a test fails by throwing.
// Tests use SQLite in memory (DB_DRIVER=sqlite, DB_PATH=:memory:) unless the environment says otherwise.
declare(strict_types=1);

putenv('APP_ENV=testing');
if (getenv('DB_DRIVER') === false) {
    putenv('DB_DRIVER=sqlite');
    putenv('DB_PATH=:memory:');
}
require __DIR__ . '/../../app/bootstrap.php';

function assert_true(mixed $v, string $msg = 'expected true'): void
{
    if ($v !== true) {
        throw new RuntimeException($msg . ' (got ' . var_export($v, true) . ')');
    }
}

function assert_same(mixed $expected, mixed $actual, string $msg = ''): void
{
    if ($expected !== $actual) {
        throw new RuntimeException(($msg !== '' ? "$msg: " : '') . 'expected ' . var_export($expected, true) . ', got ' . var_export($actual, true));
    }
}

function assert_throws(callable $fn, string $class = Throwable::class): void
{
    try {
        $fn();
    } catch (Throwable $e) {
        if ($e instanceof $class) {
            return;
        }
        throw new RuntimeException("expected $class, got " . $e::class . ': ' . $e->getMessage());
    }
    throw new RuntimeException("expected $class, nothing thrown");
}

$failed = 0;
$passed = 0;
foreach (glob(__DIR__ . '/*Test.php') ?: [] as $file) {
    $tests = require $file;
    foreach ($tests as $name => $fn) {
        App\Core\Database::reset();
        try {
            $fn();
            $passed++;
            echo "  ✓ " . basename($file, '.php') . " › $name\n";
        } catch (Throwable $e) {
            $failed++;
            echo "  ✗ " . basename($file, '.php') . " › $name\n    " . $e->getMessage() . "\n";
        }
    }
}
echo "\n$passed passed, $failed failed\n";
exit($failed > 0 ? 1 : 0);
