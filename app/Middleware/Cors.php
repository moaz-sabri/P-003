<?php
declare(strict_types=1);
// Managed by Foundation (kit/modules/tam-sync) — do not edit in the project.

namespace App\Middleware;

use App\Core\{HttpException, Logger, Request, Response};

/**
 * The extension's pages call this API from chrome-extension:// / moz-extension:// origins with a Bearer token
 * (no cookies), so CORS is the only thing that lets the browser hand them the answer.
 * EXTENSION_ORIGINS (optional, comma separated) narrows it to your published extension ids.
 * Errors thrown further in are answered here too, so the extension can read a 401 instead of a blocked response.
 */
final class Cors
{
    public function __invoke(Request $r, callable $next): Response
    {
        try {
            $res = $next($r);
        } catch (HttpException $e) {
            $res = Response::error($e->errorCode, $e->getMessage() !== $e->errorCode ? $e->getMessage() : '', $e->status, $e->extra);
        } catch (\Throwable $e) {
            Logger::exception($e);
            $res = Response::error('server_error', '', 500);
        }
        return self::apply($r, $res);
    }

    public static function preflight(Request $r): Response
    {
        return self::apply($r, new Response('', 204));
    }

    /** The caller's origin when it may read answers, else null. */
    public static function allowed(?string $origin): ?string
    {
        if ($origin === null || preg_match('#^(chrome-extension|moz-extension)://[a-z0-9-]{16,64}$#', $origin) !== 1) {
            return null;
        }
        $only = array_filter(array_map('trim', explode(',', (string) env('EXTENSION_ORIGINS', ''))));
        return $only === [] || in_array($origin, $only, true) ? $origin : null;
    }

    private static function apply(Request $r, Response $res): Response
    {
        $origin = self::allowed($r->header('Origin'));
        if ($origin === null) {
            return $res;
        }
        return $res->withHeader('Access-Control-Allow-Origin', $origin)
            ->withHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type')
            ->withHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
            ->withHeader('Access-Control-Max-Age', '600')
            ->withHeader('Vary', 'Origin');
    }
}
