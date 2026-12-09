<?php
// Managed by Foundation (kit/full-stack/app/Core) — do not edit in the project.
declare(strict_types=1);

namespace App\Core;

/**
 * Request lifecycle, the same in every full-stack project:
 *   public/index.php → app/bootstrap.php → App::run(app/routes.php)
 *   → Session → Router → Middleware → Controller → Response (with security headers)
 * Errors: HttpException → standard error; anything else → logged, 500 (details only with APP_DEBUG=true).
 */
final class App
{
    public static function run(callable $routes, ?Request $request = null): void
    {
        self::handle($routes, $request ?? Request::capture())->send();
    }

    public static function handle(callable $routes, Request $req): Response
    {
        try {
            Session::start();
            $router = new Router();
            $routes($router);
            return $router->dispatch($req);
        } catch (HttpException $e) {
            if ($req->wantsJson()) {
                return Response::error($e->errorCode, $e->getMessage() !== $e->errorCode ? $e->getMessage() : '', $e->status, $e->extra);
            }
            return self::errorPage($e->status, $e->errorCode);
        } catch (\Throwable $e) {
            Logger::exception($e);
            $debug = env('APP_DEBUG', 'false') === 'true';
            if ($req->wantsJson()) {
                return Response::error('server_error', $debug ? $e->getMessage() : '', 500);
            }
            return $debug
                ? Response::html('<pre>' . e((string) $e) . '</pre>', 500)
                : self::errorPage(500, 'server_error');
        }
    }

    private static function errorPage(int $status, string $code): Response
    {
        try {
            if (is_file(base_path('templates/pages/error.twig'))) {
                return Response::view('pages/error', ['status' => $status, 'code' => $code], $status);
            }
        } catch (\Throwable $e) {
            Logger::exception($e);
        }
        return Response::html('<h1>' . $status . '</h1><p>' . e(Lang::t('error.' . $code)) . '</p>', $status);
    }
}
