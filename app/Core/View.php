<?php
// Managed by Foundation (kit/full-stack/app/Core) — do not edit in the project.
declare(strict_types=1);

namespace App\Core;

use Twig\Environment;
use Twig\Loader\FilesystemLoader;
use Twig\TwigFunction;

/**
 * Twig renderer for templates/. Built-in functions: t, url, asset, csrf_field, csrf, langs, lang, dir, year.
 * Projects add their own functions and globals in app/bootstrap.php:
 *
 *   View::extend(fn (Environment $twig) => $twig->addFunction(new TwigFunction('money', 'money')));
 *   View::share(fn (): array => ['settings' => (new SettingsService())->all()]);
 */
final class View
{
    private static ?Environment $twig = null;
    /** @var list<callable> */
    private static array $extensions = [];
    /** @var list<callable|array> */
    private static array $shared = [];

    public static function extend(callable $fn): void
    {
        self::$extensions[] = $fn;
        if (self::$twig) {
            $fn(self::$twig);
        }
    }

    /** Data added to every render: an array, or a callable returning one (evaluated per render). */
    public static function share(callable|array $data): void
    {
        self::$shared[] = $data;
    }

    public static function render(string $name, array $data = []): string
    {
        foreach (self::$shared as $s) {
            $data += is_callable($s) ? (array) $s() : $s;
        }
        $data += [
            'flash' => Session::flash(),
            'req_path' => rtrim((string) parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH), '/'),
        ];
        return self::twig()->render(str_ends_with($name, '.twig') ? $name : $name . '.twig', $data);
    }

    public static function twig(): Environment
    {
        if (self::$twig) {
            return self::$twig;
        }
        if (!class_exists(Environment::class)) {
            throw new \RuntimeException('Twig is not installed: run `composer install`.');
        }
        $debug = env('APP_DEBUG', 'false') === 'true';
        $twig = new Environment(new FilesystemLoader(base_path('templates')), [
            'cache' => $debug ? false : base_path('storage/cache/twig'),
            'debug' => $debug,
            'auto_reload' => true, // a template replaced by an update must never be served from the old compiled copy
            'strict_variables' => false,
            'autoescape' => 'html',
        ]);
        $html = ['is_safe' => ['html']];
        $twig->addFunction(new TwigFunction('t', fn (string $key, array $params = []): string => Lang::t($key, $params)));
        $twig->addFunction(new TwigFunction('url', 'url'));
        $twig->addFunction(new TwigFunction('asset', 'asset'));
        $twig->addFunction(new TwigFunction('csrf', fn (): string => Session::csrf()));
        $twig->addFunction(new TwigFunction('csrf_field', fn (): string => '<input type="hidden" name="_csrf" value="' . e(Session::csrf()) . '">', $html));
        $twig->addFunction(new TwigFunction('langs', fn (): array => Lang::available()));
        $twig->addFunction(new TwigFunction('lang', fn (): string => Lang::current()));
        $twig->addFunction(new TwigFunction('dir', fn (): string => Lang::dir()));
        $twig->addFunction(new TwigFunction('year', fn (): string => date('Y')));
        foreach (self::$extensions as $fn) {
            $fn($twig);
        }
        return self::$twig = $twig;
    }

    /** Only for tests. */
    public static function reset(): void
    {
        self::$twig = null;
        self::$extensions = [];
        self::$shared = [];
    }
}
