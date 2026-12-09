<?php
declare(strict_types=1);
// Managed by Foundation (kit/modules/tam-sync) — do not edit in the project.

namespace App\Controllers;

use App\Core\{HttpException, Lang, Logger, Request, Response};
use App\Services\AuthService;

/**
 * Optional TAM sign-in: /auth/login → TAM → /auth/callback.
 * From the extension: /auth/login?redirect=<identity redirect url> → … → <redirect>#token=… (or #error=<code>).
 */
final class AuthController
{
    public function __construct(private readonly AuthService $auth = new AuthService())
    {
    }

    public function login(Request $r): Response
    {
        $extension = AuthService::extensionRedirect($r->str('redirect', 200));
        try {
            return Response::redirect($this->auth->loginUrl($extension));
        } catch (HttpException $e) {
            return $extension !== null
                ? Response::redirect($extension . '#error=' . rawurlencode($e->errorCode))
                : Response::redirect(url('/') . '?auth_error=' . rawurlencode($e->errorCode));
        }
    }

    public function callback(Request $r): Response
    {
        $extension = AuthService::extensionRedirect($r->cookie(AuthService::EXT_COOKIE));
        AuthService::clearExtensionCookie();
        if ($r->str('error', 50) !== '') {
            return $extension !== null ? Response::redirect($extension . '#error=denied') : Response::redirect(url('/') . '?auth_error=denied');
        }
        try {
            $user = $this->auth->completeLogin($r->str('code', 200), $r->str('state', 200), $r->cookie(AuthService::STATE_COOKIE), $r->ip(), $extension === null);
        } catch (HttpException $e) {
            Logger::error('TAM callback failed: ' . $e->errorCode . ' (state cookie ' . ($r->cookie(AuthService::STATE_COOKIE) === null ? 'missing' : 'present') . ')');
            return $extension !== null
                ? Response::redirect($extension . '#error=' . rawurlencode($e->errorCode))
                : Response::redirect(url('/') . '?auth_error=' . rawurlencode($e->errorCode));
        }
        // The token travels in the fragment: it never reaches a server log.
        return $extension !== null
            ? Response::redirect($extension . '#token=' . AuthService::extensionToken($user))
            : Response::redirect(url('/') . '?signed_in=1');
    }

    /** Public: is sign-in available here, and who is signed in (null = working without an account). */
    public function me(Request $r): Response
    {
        return Response::ok($this->auth->status($this->auth->user($r)));
    }

    public function logout(Request $r): Response
    {
        $this->auth->logout($this->auth->user($r));
        return Response::ok(['message' => Lang::t('auth.logout_ok')]);
    }
}
