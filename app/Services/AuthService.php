<?php
declare(strict_types=1);

namespace App\Services;

use App\Core\{Cache, HttpException, Lang, Logger, Request};
use App\Repositories\UserRepository;
use TamConnect\{TamClient, TamException};

/**
 * Optional sign-in through TAM, only for syncing between devices: the app works fully without it.
 * TAM owns accounts, passwords and plans; this project keeps the TAM id, name, plan key and refresh token.
 *
 * The local session is a signed token (HS256 with APP_KEY, 1 day) in the httponly cookie p003_auth;
 * cookie writes also need X-CSRF-Token = cookie p003_csrf. Every TAM_CHECK seconds the TAM session is
 * renewed: TAM rejects it → the local session ends; TAM unreachable → keep working.
 */
final class AuthService
{
    public const COOKIE = 'p003_auth';
    public const CSRF_COOKIE = 'p003_csrf';
    public const STATE_COOKIE = 'p003_tam_state';
    private const TTL = 86400;
    private const TAM_CHECK = 900;

    public function __construct(private readonly UserRepository $users = new UserRepository())
    {
    }

    /** The signed-in user of this request, or null. */
    public function user(Request $r): ?array
    {
        $token = $r->bearerToken() ?? $r->cookie(self::COOKIE);
        $claims = $token ? self::verify($token) : null;
        $user = $claims ? $this->users->find((int) $claims['sub']) : null;
        return $user ? $this->renewTamSession($user) : null;
    }

    /** Cookie-authenticated writes must echo the CSRF cookie; Bearer clients are not exposed to CSRF. */
    public static function csrfValid(Request $r): bool
    {
        if ($r->bearerToken() !== null || $r->cookie(self::COOKIE) === null) {
            return true;
        }
        $cookie = (string) $r->cookie(self::CSRF_COOKIE);
        $header = (string) $r->header('X-CSRF-Token');
        return $cookie !== '' && $header !== '' && hash_equals($cookie, $header);
    }

    /** Where the browser goes to sign in (TAM login page). */
    public function loginUrl(): string
    {
        $state = self::b64(random_bytes(24));
        setcookie(self::STATE_COOKIE, $state, self::cookieOptions(time() + 600, true));
        return self::tam()->authorizeUrl($state);
    }

    /** TAM sent the browser back with ?code&state: exchange the code server-to-server and sign in. */
    public function completeLogin(string $code, string $state, ?string $expectedState, string $ip): array
    {
        self::limit('login', $ip, 20, 300);
        setcookie(self::STATE_COOKIE, '', self::cookieOptions(time() - 3600, true));
        if ($code === '' || $expectedState === null || $expectedState === '' || !hash_equals($expectedState, $state)) {
            throw new HttpException('state', 400, Lang::t('auth.state'));
        }

        try {
            $tokens = self::tam()->exchangeCode($code);
        } catch (TamException $e) {
            Logger::error('TAM code exchange failed: ' . $e->errorCode . ' — ' . $e->getMessage());
            throw new HttpException('failed', 502, Lang::t('auth.failed'));
        }

        $tam = (array) ($tokens['user'] ?? []);
        $tamUid = (string) ($tam['uid'] ?? '');
        if ($tamUid === '' || empty($tokens['refresh_token'])) {
            Logger::error('TAM token response incomplete: ' . implode(',', array_keys($tokens)));
            throw new HttpException('failed', 502, Lang::t('auth.failed'));
        }

        $id = $this->users->findByTamUid($tamUid)['id']
            ?? $this->users->createFromTam($tamUid, (string) ($tam['name'] ?? ''), (string) ($tam['plan'] ?? 'user'));
        $this->users->saveTamSession($id, (string) $tokens['refresh_token'], (string) ($tam['name'] ?? ''), (string) ($tam['plan'] ?? ''));
        return $this->signIn((array) $this->users->find($id));
    }

    /** Whether this install can sign in through TAM (private client present and configured). */
    public static function onlineAccountsEnabled(): bool
    {
        return class_exists(TamClient::class) && TamClient::fromEnv('env') !== null;
    }

    /** @return array{enabled:bool,user:?array,limits:?array} */
    public function status(?array $user): array
    {
        return ['enabled' => self::onlineAccountsEnabled(), 'user' => $user, 'limits' => $user ? PlanLimits::for($user['plan']) : null];
    }

    public function logout(?array $user = null): void
    {
        if ($user !== null) {
            $refresh = $this->users->tamSession($user['id'])['refresh'];
            if ($refresh && self::onlineAccountsEnabled()) {
                self::tam()->revoke($refresh);
            }
            $this->users->saveTamSession($user['id'], null);
        }
        foreach ([self::COOKIE => true, self::CSRF_COOKIE => false] as $name => $httpOnly) {
            setcookie($name, '', self::cookieOptions(time() - 3600, $httpOnly));
        }
    }

    public static function token(array $user, ?int $now = null): string
    {
        $now ??= time();
        $head = self::b64((string) json_encode(['alg' => 'HS256', 'typ' => 'JWT']));
        $body = self::b64((string) json_encode(['sub' => (int) $user['id'], 'iat' => $now, 'exp' => $now + self::TTL]));
        return "$head.$body." . self::b64(hash_hmac('sha256', "$head.$body", self::secret(), true));
    }

    /** @return array{sub:int,exp:int}|null */
    public static function verify(string $token): ?array
    {
        $parts = explode('.', $token);
        if (count($parts) !== 3) {
            return null;
        }
        [$head, $body, $sig] = $parts;
        if (!hash_equals(self::b64(hash_hmac('sha256', "$head.$body", self::secret(), true)), $sig)) {
            return null;
        }
        $claims = json_decode((string) base64_decode(strtr($body, '-_', '+/')), true);
        return is_array($claims) && isset($claims['sub']) && (int) ($claims['exp'] ?? 0) >= time() ? $claims : null;
    }

    /** APP_KEY signs every session; production refuses a missing or placeholder key. */
    public static function secret(): string
    {
        $key = (string) env('APP_KEY', '');
        $weak = $key === '' || str_starts_with($key, 'change-me') || strlen($key) < 32;
        if ($key === '' || ($weak && env('APP_ENV', 'development') === 'production')) {
            Logger::error('APP_KEY is missing or weak: set at least 32 random characters in .env');
            throw new HttpException('server_misconfigured', 500, Lang::t('server.config_incomplete'));
        }
        return $key;
    }

    /** Fixed-window limit per client address. */
    public static function limit(string $bucket, string $ip, int $max, int $window): void
    {
        if (Cache::hit('p003:' . $bucket . ':' . hash('sha256', $ip), $window) > $max) {
            throw new HttpException('rate_limited', 429, Lang::t('error.rate_limited'));
        }
    }

    private function signIn(array $user): array
    {
        $token = self::token($user);
        setcookie(self::COOKIE, $token, self::cookieOptions(time() + self::TTL, true));
        setcookie(self::CSRF_COOKIE, self::b64(random_bytes(24)), self::cookieOptions(time() + self::TTL, false));
        return $user;
    }

    /**
     * Renews the TAM session every TAM_CHECK seconds (new refresh token, current plan and name).
     * TAM rejected it → the local session ends. TAM unreachable → keep working until the local token expires.
     */
    private function renewTamSession(array $user): ?array
    {
        $session = $this->users->tamSession($user['id']);
        if ($session['refresh'] === null) {
            return null;
        }
        if (time() - $session['checked_at'] < self::TAM_CHECK || !self::onlineAccountsEnabled()) {
            return $user;
        }
        if (!$this->users->claimRenewal($user['id'], $session['checked_at'])) {
            return $user; // another request is renewing right now
        }
        try {
            $tokens = self::tam()->refresh($session['refresh']);
        } catch (TamException $e) {
            if ($e->isRejected()) {
                $this->users->saveTamSession($user['id'], null);
                return null;
            }
            Logger::error('TAM refresh failed: ' . $e->errorCode . ' — ' . $e->getMessage());
            return $user;
        }
        $tam = (array) ($tokens['user'] ?? []);
        $this->users->saveTamSession($user['id'], (string) ($tokens['refresh_token'] ?? ''), (string) ($tam['name'] ?? ''), (string) ($tam['plan'] ?? ''));
        return $this->users->find($user['id']);
    }

    private static function tam(): TamClient
    {
        $client = class_exists(TamClient::class) ? TamClient::fromEnv('env') : null;
        if ($client === null) {
            throw new HttpException('unavailable', 503, Lang::t('auth.unavailable'));
        }
        return $client;
    }

    private static function cookieOptions(int $expires, bool $httpOnly): array
    {
        $secure = !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off';
        return ['expires' => $expires, 'path' => '/', 'secure' => $secure, 'httponly' => $httpOnly, 'samesite' => 'Lax'];
    }

    private static function b64(string $bytes): string
    {
        return rtrim(strtr(base64_encode($bytes), '+/', '-_'), '=');
    }
}
