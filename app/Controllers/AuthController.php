<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\{HttpException, Lang, Logger, Request, Response};
use App\Services\AuthService;

/** Optional TAM sign-in: /auth/login → TAM → /auth/callback. Machine errors go back to the app as ?auth_error=<code>. */
final class AuthController
{
    public function __construct(private readonly AuthService $auth = new AuthService())
    {
    }

    public function login(Request $r): Response
    {
        try {
            return Response::redirect($this->auth->loginUrl());
        } catch (HttpException $e) {
            return Response::redirect(url('/') . '?auth_error=' . rawurlencode($e->errorCode));
        }
    }

    public function callback(Request $r): Response
    {
        if ($r->str('error', 50) !== '') {
            return Response::redirect(url('/') . '?auth_error=denied');
        }
        try {
            $this->auth->completeLogin($r->str('code', 200), $r->str('state', 200), $r->cookie(AuthService::STATE_COOKIE), $r->ip());
        } catch (HttpException $e) {
            Logger::error('TAM callback failed: ' . $e->errorCode . ' (state cookie ' . ($r->cookie(AuthService::STATE_COOKIE) === null ? 'missing' : 'present') . ')');
            return Response::redirect(url('/') . '?auth_error=' . rawurlencode($e->errorCode));
        }
        return Response::redirect(url('/') . '?signed_in=1');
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
