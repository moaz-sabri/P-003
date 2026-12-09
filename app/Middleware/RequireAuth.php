<?php
declare(strict_types=1);
// Managed by Foundation (kit/modules/tam-sync) — do not edit in the project.

namespace App\Middleware;

use App\Core\{HttpException, Lang, Request, Response};
use App\Services\AuthService;

/**
 * API guard: a signed-in user ($r->attributes['user']); writes must be JSON (≤ 5 MB)
 * and, for cookie sessions, carry the CSRF header.
 */
final class RequireAuth
{
    private const MAX_BODY = 5 * 1024 * 1024;

    public function __invoke(Request $r, callable $next): Response
    {
        $user = (new AuthService())->user($r);
        if ($user === null) {
            throw new HttpException('auth_required', 401, Lang::t('error.unauthorized'));
        }
        if ($r->method !== 'GET' && $r->method !== 'HEAD') {
            self::requireJson($r);
            if (!AuthService::csrfValid($r)) {
                throw new HttpException('csrf_invalid', 403, Lang::t('error.csrf'));
            }
        }
        $r->attributes['user'] = $user;
        return $next($r);
    }

    public static function requireJson(Request $r): void
    {
        if ((int) ($r->server['CONTENT_LENGTH'] ?? 0) > self::MAX_BODY) {
            throw new HttpException('too_large', 413, Lang::t('request.too_large'));
        }
        $type = strtolower(trim(explode(';', (string) $r->header('Content-Type'))[0]));
        if ((int) ($r->server['CONTENT_LENGTH'] ?? 0) > 0 && $type !== 'application/json') {
            throw new HttpException('json_required', 415, Lang::t('request.json_required'));
        }
    }
}
