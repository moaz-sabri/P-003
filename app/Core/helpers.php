<?php
// Managed by Foundation (kit/full-stack/app/Core) — do not edit in the project.
declare(strict_types=1);

use App\Core\Config;
use App\Core\Lang;

if (!function_exists('e')) {
    function e(mixed $v): string
    {
        return htmlspecialchars((string) $v, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    }
}

if (!function_exists('base_path')) {
    function base_path(string $p = ''): string
    {
        return dirname(__DIR__, 2) . ($p !== '' ? '/' . ltrim($p, '/') : '');
    }
}

if (!function_exists('env')) {
    function env(string $key, mixed $default = null): mixed
    {
        $v = $_ENV[$key] ?? getenv($key);
        return ($v === false || $v === null || $v === '') ? $default : $v;
    }
}

if (!function_exists('config')) {
    function config(string $key, mixed $default = null): mixed
    {
        return Config::get($key, $default);
    }
}

if (!function_exists('url')) {
    function url(string $path = ''): string
    {
        $base = rtrim((string) env('APP_BASE_PATH', ''), '/');
        return $base . '/' . ltrim($path, '/');
    }
}

/** URL of a built asset (public/assets/*) with the build version, or of any file under public/. */
if (!function_exists('asset')) {
    function asset(string $path): string
    {
        static $tag = null;
        if ($tag === null) {
            // No version.json before the first build: assets are then served without a cache tag.
            $versionFile = base_path('public/assets/version.json');
            $meta = is_file($versionFile) ? json_decode((string) file_get_contents($versionFile), true) : null;
            $tag = (string) ($meta['tag'] ?? '');
        }
        $path = ltrim($path, '/');
        if (str_starts_with($path, 'assets/') || $path === 'manifest.webmanifest') {
            return url($path) . ($tag !== '' ? '?v=' . $tag : '');
        }
        $file = base_path('public/' . $path);
        return url($path) . (is_file($file) ? '?v=' . filemtime($file) : '');
    }
}

if (!function_exists('t')) {
    function t(string $key, array $params = []): string
    {
        return Lang::t($key, $params);
    }
}
