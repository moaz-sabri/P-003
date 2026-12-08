<?php
// Managed by Foundation (kit/full-stack/app/Core) — do not edit in the project.
declare(strict_types=1);

namespace App\Core;

/** PHP sessions (Redis when REDIS_HOST is set and phpredis is loaded), flash messages and CSRF. */
final class Session
{
    public static function start(): void
    {
        if (session_status() === PHP_SESSION_ACTIVE || PHP_SAPI === 'cli') {
            return;
        }
        if ((string) env('REDIS_HOST', '') !== '' && extension_loaded('redis')) {
            $auth = (string) env('REDIS_PASSWORD', '') !== '' ? '&auth=' . rawurlencode((string) env('REDIS_PASSWORD')) : '';
            ini_set('session.save_handler', 'redis');
            ini_set('session.save_path', sprintf('tcp://%s:%s?prefix=%s%s', env('REDIS_HOST'), env('REDIS_PORT', 6379), rawurlencode((string) env('REDIS_PREFIX', 'app:') . 'sess:'), $auth));
        }
        session_name((string) env('SESSION_NAME', 'app_sid'));
        session_set_cookie_params([
            'lifetime' => 0, 'path' => '/', 'httponly' => true, 'samesite' => 'Lax',
            'secure' => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off',
        ]);
        session_start();
    }

    public static function get(string $key, mixed $default = null): mixed
    {
        return $_SESSION[$key] ?? $default;
    }

    public static function put(string $key, mixed $value): void
    {
        $_SESSION[$key] = $value;
    }

    public static function forget(string $key): void
    {
        unset($_SESSION[$key]);
    }

    public static function regenerate(): void
    {
        if (session_status() === PHP_SESSION_ACTIVE) {
            session_regenerate_id(true);
        }
    }

    public static function destroy(): void
    {
        $_SESSION = [];
        if (session_status() === PHP_SESSION_ACTIVE) {
            session_destroy();
        }
    }

    public static function flash(?string $msg = null, string $type = 'success'): ?array
    {
        if ($msg !== null) {
            $_SESSION['flash'] = ['msg' => $msg, 'type' => $type];
            return null;
        }
        $f = $_SESSION['flash'] ?? null;
        unset($_SESSION['flash']);
        return $f;
    }

    public static function csrf(): string
    {
        return $_SESSION['csrf'] ??= bin2hex(random_bytes(16));
    }

    public static function csrfValid(Request $r): bool
    {
        $token = (string) ($r->input('_csrf') ?? $r->header('X-CSRF-Token') ?? '');
        return $token !== '' && hash_equals($_SESSION['csrf'] ?? '', $token);
    }
}
