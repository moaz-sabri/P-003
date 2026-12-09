<?php
// Session tokens, the TAM return check, renewal locking and plan limits. TAM itself is never called.
declare(strict_types=1);

use App\Core\{App, HttpException, Migrator, Request};
use App\Models\User;
use App\Repositories\UserRepository;
use App\Services\{AuthService, PlanLimits};

/** Both: env() reads $_ENV first, getenv() the process. */
function setEnv(string $key, ?string $value): void
{
    if ($value === null) {
        putenv($key);
        unset($_ENV[$key]);
        return;
    }
    putenv("$key=$value");
    $_ENV[$key] = $value;
}

setEnv('APP_KEY', 'test-only-secret-0123456789012345678901');
$b64 = fn (string $s): string => rtrim(strtr(base64_encode($s), '+/', '-_'), '=');

return [
    'a valid token is accepted' => function (): void {
        assert_same(42, AuthService::verify(AuthService::token(['id' => 42]))['sub']);
    },
    'a tampered token is rejected' => function () use ($b64): void {
        $parts = explode('.', AuthService::token(['id' => 42]));
        $parts[1] = $b64((string) json_encode(['sub' => 999, 'exp' => time() + 3600]));
        assert_same(null, AuthService::verify(implode('.', $parts)));
    },
    'an expired token is rejected' => function (): void {
        assert_same(null, AuthService::verify(AuthService::token(['id' => 42], time() - 86400 * 2)));
    },
    'a return from TAM without the matching state is refused' => function (): void {
        $auth = new AuthService();
        foreach ([['code', 'other', 'expected'], ['code', 'x', null], ['', 'x', 'x']] as [$code, $state, $expected]) {
            try {
                @$auth->completeLogin($code, $state, $expected, '203.0.113.' . random_int(1, 250));
                throw new RuntimeException('should refuse');
            } catch (HttpException $e) {
                assert_same('state', $e->errorCode);
            }
        }
    },
    'the account works without TAM settings: status says sign-in is off' => function (): void {
        foreach (['TAM_URL', 'TAM_CLIENT_ID', 'TAM_CLIENT_SECRET', 'TAM_REDIRECT_URI'] as $k) {
            setEnv($k, null);
        }
        $res = App::handle(require base_path('app/routes.php'), new Request('GET', '/api/auth/me', [], [], [], ['HTTP_ACCEPT' => 'application/json'], []));
        assert_same(200, $res->status);
        $data = json_decode($res->body, true)['data'];
        assert_same(false, $data['enabled']);
        assert_same(null, $data['user']);
    },
    'sync needs an account' => function (): void {
        $res = App::handle(require base_path('app/routes.php'), new Request('POST', '/api/sync', [], [], [], ['HTTP_ACCEPT' => 'application/json'], []));
        assert_same(401, $res->status);
    },
    'only one request may renew a TAM session (refresh tokens rotate)' => function (): void {
        Migrator::run();
        $users = new UserRepository();
        $id = $users->createFromTam('tam-' . bin2hex(random_bytes(4)), 'Sara', 'member');
        $users->saveTamSession($id, 'refresh-1');
        User::query()->whereKey($id)->update(['tam_checked_at' => 1]);   // due for renewal
        $seen = $users->tamSession($id)['checked_at'];
        assert_true($users->claimRenewal($id, $seen));
        assert_same(false, $users->claimRenewal($id, $seen));
        assert_same(['id' => $id, 'name' => 'Sara', 'plan' => 'member'], $users->find($id));
    },
    'plan limits: known plans map to limits, unknown plans fall back to the default' => function (): void {
        assert_same(10000, PlanLimits::limit('user', 'records'));
        assert_same(null, PlanLimits::limit('contributor', 'records'));
        assert_same(PlanLimits::for('user'), PlanLimits::for('no-such-plan'));
    },
];
