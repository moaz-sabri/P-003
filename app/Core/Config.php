<?php
// Managed by Foundation (kit/full-stack/app/Core) — do not edit in the project.
declare(strict_types=1);

namespace App\Core;

/** Reads app/Config/<file>.php arrays: Config::get('app.name') → app/Config/app.php ['name']. */
final class Config
{
    /** @var array<string,array<string,mixed>> */
    private static array $files = [];

    public static function get(string $key, mixed $default = null): mixed
    {
        $parts = explode('.', $key);
        $file = array_shift($parts);
        if (!array_key_exists($file, self::$files)) {
            $path = base_path('app/Config/' . $file . '.php');
            self::$files[$file] = is_file($path) ? (array) require $path : [];
        }
        $value = self::$files[$file];
        foreach ($parts as $p) {
            if (!is_array($value) || !array_key_exists($p, $value)) {
                return $default;
            }
            $value = $value[$p];
        }
        return $value;
    }
}
