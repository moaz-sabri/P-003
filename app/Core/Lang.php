<?php
// Managed by Foundation (kit/full-stack/app/Core) — do not edit in the project.
declare(strict_types=1);

namespace App\Core;

/**
 * Server-side translations from the same files the frontend uses: src/i18n/<code>.json (flat keys).
 * Add a language by adding a file with the same keys and listing it in foundation.json.
 */
final class Lang
{
    private const META = [
        'ar' => ['name' => 'العربية', 'dir' => 'rtl'],
        'en' => ['name' => 'English', 'dir' => 'ltr'],
        'de' => ['name' => 'Deutsch', 'dir' => 'ltr'],
        'fr' => ['name' => 'Français', 'dir' => 'ltr'],
        'tr' => ['name' => 'Türkçe', 'dir' => 'ltr'],
    ];
    /** @var array<string,array<string,string>> */
    private static array $dicts = [];
    private static ?string $code = null;

    public static function set(string $code): void
    {
        self::$code = array_key_exists($code, self::available()) ? $code : self::default();
    }

    public static function current(): string
    {
        return self::$code ?? self::default();
    }

    public static function default(): string
    {
        return (string) env('APP_LANG', 'ar');
    }

    /** Picks the language from a cookie / Accept-Language, falling back to APP_LANG. */
    public static function detect(Request $r, string $cookie = 'lang'): string
    {
        $c = $r->cookie($cookie);
        if ($c !== null && array_key_exists($c, self::available())) {
            return $c;
        }
        foreach (explode(',', (string) $r->header('Accept-Language')) as $part) {
            $code = strtolower(substr(trim($part), 0, 2));
            if (array_key_exists($code, self::available())) {
                return $code;
            }
        }
        return self::default();
    }

    public static function t(string $key, array $params = []): string
    {
        $value = self::dict(self::current())[$key] ?? self::dict('en')[$key] ?? $key;
        foreach ($params as $p => $v) {
            $value = str_replace('{' . $p . '}', (string) $v, $value);
        }
        return $value;
    }

    /** @return array<string,array{name:string,dir:string}> */
    public static function available(): array
    {
        static $list = null;
        if ($list !== null) {
            return $list;
        }
        $list = [];
        foreach (glob(base_path('src/i18n') . '/*.json') ?: [] as $file) {
            $code = pathinfo($file, PATHINFO_FILENAME);
            $list[$code] = self::META[$code] ?? ['name' => $code, 'dir' => 'ltr'];
        }
        return $list;
    }

    public static function dir(): string
    {
        return self::available()[self::current()]['dir'] ?? 'ltr';
    }

    /** @return array<string,string> */
    public static function dict(string $code): array
    {
        if (!isset(self::$dicts[$code])) {
            $file = base_path('src/i18n/' . $code . '.json');
            self::$dicts[$code] = is_file($file) ? (array) json_decode((string) file_get_contents($file), true) : [];
        }
        return self::$dicts[$code];
    }
}
