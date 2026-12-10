<?php
declare(strict_types=1);
// Managed by Foundation (kit/modules/ms-sync) — do not edit in the project.

namespace App\Services;

use App\Core\{Cache, Config, HttpException, Lang, Logger, Request};
use App\Repositories\UserRepository;
use MsConnect\{MsClient, MsException};

/**
 * Optional sign-in through MS, only for syncing between devices: the app works fully without it.
 * MS owns accounts, passwords and plans; this project keeps the MS id, name, plan key and refresh token.
 *
 * The local session is a signed token (HS256 with APP_KEY). The web page keeps it for 1 day in the httponly cookie
 * p003_auth (writes also need X-CSRF-Token = cookie p003_csrf). A browser extension (app/Config/sync.php
 * 'extension' => true) signs in through chrome.identity.launchWebAuthFlow: it gets the token back in the redirect
 * fragment (30 days) and sends it as "Authorization: Bearer". Every MS_CHECK seconds the MS session is renewed: MS rejects it → the local
 * session ends; MS unreachable → keep working.
 */
final class AuthService
{
    public const COOKIE = 'p003_auth';
    public const CSRF_COOKIE = 'p003_csrf';
    public const STATE_COOKIE = 'p003_ms_state';
    public const EXT_COOKIE = 'p003_ms_ext';
    private const TTL = 86400;
    private const EXT_TTL = 2592000;
    private const MS_CHECK = 900;

    public function __construct(private readonly UserRepository $users = new UserRepository())
    {
    }

    /** The signed-in user of this request, or null. */
    public function user(Request $r): ?array
    {
        $token = $r->bearerToken() ?? $r->cookie(self::COOKIE);
        $claims = $token ? self::verify($token) : null;
        $user = $claims ? $this->users->find((int) $claims['sub']) : null;
        return $user ? $this->renewMsSession($user) : null;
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

    /**
     * A redirect the extension may be sent back to: the identity API's own https addresses only
     * (Chrome, Edge, Brave: <id>.chromiumapp.org · Firefox: <id>.extensions.allizom.org).
     */
    public static function extensionRedirect(?string $url): ?string
    {
        $ok = $url !== null && strlen($url) <= 200 && Config::get('sync.extension', false) === true
            && preg_match('#^https://[a-z0-9]{20,64}\.(chromiumapp\.org|extensions\.allizom\.org)(/[A-Za-z0-9._~/-]*)?$#', $url) === 1;
        return $ok ? $url : null;
    }

    /** Where the browser goes to sign in (MS login page). $extension = where to send the extension back afterwards. */
    public function loginUrl(?string $extension = null): string
    {
        $state = self::b64(random_bytes(24));
        setcookie(self::STATE_COOKIE, $state, self::cookieOptions(time() + 600, true));
        setcookie(self::EXT_COOKIE, (string) $extension, self::cookieOptions($extension === null ? time() - 3600 : time() + 600, true));
        return self::ms()->authorizeUrl($state);
    }

    public static function clearExtensionCookie(): void
    {
        setcookie(self::EXT_COOKIE, '', self::cookieOptions(time() - 3600, true));
    }

    /** MS sent the browser back with ?code&state: exchange the code server-to-server and sign in. */
    public function completeLogin(string $code, string $state, ?string $expectedState, string $ip, bool $cookies = true): array
    {
        self::limit('login', $ip, 20, 300);
        setcookie(self::STATE_COOKIE, '', self::cookieOptions(time() - 3600, true));
        if ($code === '' || $expectedState === null || $expectedState === '' || !hash_equals($expectedState, $state)) {
            throw new HttpException('state', 400, Lang::t('auth.state'));
        }

        try {
            $tokens = self::ms()->exchangeCode($code);
        } catch (MsException $e) {
            Logger::error('MS code exchange failed: ' . $e->errorCode . ' — ' . $e->getMessage());
            throw new HttpException('failed', 502, Lang::t('auth.failed'));
        }

        $ms = (array) ($tokens['user'] ?? []);
        $msUid = (string) ($ms['uid'] ?? '');
        if ($msUid === '' || empty($tokens['refresh_token'])) {
            Logger::error('MS token response incomplete: ' . implode(',', array_keys($tokens)));
            throw new HttpException('failed', 502, Lang::t('auth.failed'));
        }

        $id = $this->users->findByMsUid($msUid)['id']
            ?? $this->users->createFromMs($msUid, (string) ($ms['name'] ?? ''), (string) ($ms['plan'] ?? 'user'));
        $this->users->saveMsSession($id, (string) $tokens['refresh_token'], (string) ($ms['name'] ?? ''), (string) ($ms['plan'] ?? ''));
        $user = (array) $this->users->find($id);
        return $cookies ? $this->signIn($user) : $user;
    }

    /** Whether this install can sign in through MS (private client present and configured). */
    public static function onlineAccountsEnabled(): bool
    {
        return class_exists(MsClient::class) && MsClient::fromEnv('env') !== null;
    }

    /** @return array{enabled:bool,user:?array,limits:?array} */
    public function status(?array $user): array
    {
        return ['enabled' => self::onlineAccountsEnabled(), 'user' => $user, 'limits' => $user ? PlanLimits::for($user['plan']) : null];
    }

    public function logout(?array $user = null): void
    {
        if ($user !== null) {
            $refresh = $this->users->msSession($user['id'])['refresh'];
            if ($refresh && self::onlineAccountsEnabled()) {
                self::ms()->revoke($refresh);
            }
            $this->users->saveMsSession($user['id'], null);
        }
        foreach ([self::COOKIE => true, self::CSRF_COOKIE => false] as $name => $httpOnly) {
            setcookie($name, '', self::cookieOptions(time() - 3600, $httpOnly));
        }
    }

    public static function token(array $user, ?int $now = null, int $ttl = self::TTL): string
    {
        $now ??= time();
        $head = self::b64((string) json_encode(['alg' => 'HS256', 'typ' => 'JWT']));
        $body = self::b64((string) json_encode(['sub' => (int) $user['id'], 'iat' => $now, 'exp' => $now + $ttl]));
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

    /** The token the extension keeps after signing in. */
    public static function extensionToken(array $user): string
    {
        return self::token($user, null, self::EXT_TTL);
    }

    private function signIn(array $user): array
    {
        $token = self::token($user);
        setcookie(self::COOKIE, $token, self::cookieOptions(time() + self::TTL, true));
        setcookie(self::CSRF_COOKIE, self::b64(random_bytes(24)), self::cookieOptions(time() + self::TTL, false));
        return $user;
    }

    /**
     * Renews the MS session every MS_CHECK seconds (new refresh token, current plan and name).
     * MS rejected it → the local session ends. MS unreachable → keep working until the local token expires.
     */
    private function renewMsSession(array $user): ?array
    {
        $session = $this->users->msSession($user['id']);
        if ($session['refresh'] === null) {
            return null;
        }
        if (time() - $session['checked_at'] < self::MS_CHECK || !self::onlineAccountsEnabled()) {
            return $user;
        }
        if (!$this->users->claimRenewal($user['id'], $session['checked_at'])) {
            return $user; // another request is renewing right now
        }
        try {
            $tokens = self::ms()->refresh($session['refresh']);
        } catch (MsException $e) {
            if ($e->isRejected()) {
                $this->users->saveMsSession($user['id'], null);
                return null;
            }
            Logger::error('MS refresh failed: ' . $e->errorCode . ' — ' . $e->getMessage());
            return $user;
        }
        $ms = (array) ($tokens['user'] ?? []);
        $this->users->saveMsSession($user['id'], (string) ($tokens['refresh_token'] ?? ''), (string) ($ms['name'] ?? ''), (string) ($ms['plan'] ?? ''));
        return $this->users->find($user['id']);
    }

    private static function ms(): MsClient
    {
        $client = class_exists(MsClient::class) ? MsClient::fromEnv('env') : null;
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
