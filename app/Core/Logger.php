<?php
// Managed by Foundation (kit/full-stack/app/Core) — do not edit in the project.
declare(strict_types=1);

namespace App\Core;

/** Daily log files in storage/logs/app-YYYY-MM-DD.log. */
final class Logger
{
    public static function error(string $msg, array $context = []): void { self::write('ERROR', $msg, $context); }
    public static function warning(string $msg, array $context = []): void { self::write('WARNING', $msg, $context); }
    public static function info(string $msg, array $context = []): void { self::write('INFO', $msg, $context); }

    public static function exception(\Throwable $e): void
    {
        self::error($e::class . ': ' . $e->getMessage(), ['at' => $e->getFile() . ':' . $e->getLine()]);
    }

    private static function write(string $level, string $msg, array $context): void
    {
        $dir = base_path('storage/logs');
        if (!is_dir($dir) && !@mkdir($dir, 0750, true) && !is_dir($dir)) {
            error_log("[$level] $msg");
            return;
        }
        $line = sprintf("[%s] %s %s%s\n", date('c'), $level, $msg, $context ? ' ' . json_encode($context, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) : '');
        if (@file_put_contents($dir . '/app-' . date('Y-m-d') . '.log', $line, FILE_APPEND | LOCK_EX) === false) {
            // The log itself is unwritable: the server log is the last place left.
            error_log(rtrim($line));
        }
    }
}
