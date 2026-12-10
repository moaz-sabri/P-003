<?php
// Managed by Foundation (kit/full-stack/app/Core) — do not edit in the project.
declare(strict_types=1);

namespace App\Core;

/**
 * Cache with namespace versioning: flush() bumps the version, so every key is invalidated at once.
 * Redis when REDIS_HOST is set (phpredis), otherwise files in storage/cache. Values are JSON, so
 * cache only arrays/scalars (call ->toArray() on models first).
 */
final class Cache
{
    private static ?\Redis $redis = null;
    private static bool $tried = false;
    private static ?string $ver = null;

    public static function redis(): ?\Redis
    {
        if (self::$tried) {
            return self::$redis;
        }
        self::$tried = true;
        $host = (string) env('REDIS_HOST', '');
        if ($host === '' || !class_exists(\Redis::class)) {
            return null;
        }
        try {
            $r = new \Redis();
            $r->connect($host, (int) env('REDIS_PORT', 6379), 1.5);
            if ($pw = (string) env('REDIS_PASSWORD', '')) {
                $r->auth($pw);
            }
            $r->setOption(\Redis::OPT_PREFIX, (string) env('REDIS_PREFIX', 'app:'));
            self::$redis = $r;
        } catch (\Throwable $e) {
            Logger::warning('Redis unavailable, using file cache: ' . $e->getMessage());
        }
        return self::$redis;
    }

    public static function remember(string $key, int $ttl, callable $fn): mixed
    {
        $k = 'c:' . self::version() . ':' . $key;
        $hit = self::read($k);
        if ($hit !== null) {
            return $hit['v'];
        }
        // JSON round trip: a hit and a miss return the same shape (models become arrays).
        $value = json_decode((string) json_encode($fn(), JSON_UNESCAPED_UNICODE), true);
        self::write($k, ['v' => $value], $ttl);
        return $value;
    }

    public static function forget(string $key): void
    {
        $k = 'c:' . self::version() . ':' . $key;
        if ($r = self::redis()) {
            $r->del($k);
            return;
        }
        self::remove(self::dir() . '/' . md5($k));
    }

    public static function flush(): void
    {
        $v = (string) time() . bin2hex(random_bytes(2));
        if ($r = self::redis()) {
            $r->set('ver', $v);
        } else {
            // Without the new version every key stays valid: a silent stale cache.
            if (@file_put_contents(self::dir() . '/ver', $v, LOCK_EX) === false) {
                Logger::error('Cache: flush could not write the version file');
            }
        }
        self::$ver = $v;
    }

    /** Fixed-window counter for rate limits. Redis when available, files otherwise. */
    public static function hit(string $key, int $windowSeconds): int
    {
        if ($r = self::redis()) {
            $n = (int) $r->incr('hit:' . $key);
            if ($n === 1) {
                $r->expire('hit:' . $key, $windowSeconds);
            }
            return $n;
        }
        $k = 'hit:' . $key;
        $cur = self::read($k);
        $n = (int) ($cur['v'] ?? 0) + 1;
        self::write($k, ['v' => $n], $cur === null ? $windowSeconds : max(1, (int) ($cur['exp'] ?? time() + $windowSeconds) - time()));
        return $n;
    }

    public static function count(string $key): int
    {
        if ($r = self::redis()) {
            return (int) ($r->get('hit:' . $key) ?: 0);
        }
        return (int) (self::read('hit:' . $key)['v'] ?? 0);
    }

    public static function clearHits(string $key): void
    {
        if ($r = self::redis()) {
            $r->del('hit:' . $key);
            return;
        }
        self::remove(self::dir() . '/' . md5('hit:' . $key));
    }

    private static function version(): string
    {
        if (self::$ver !== null) {
            return self::$ver;
        }
        // A missing version file is the normal first state (version 0).
        $f = self::dir() . '/ver';
        $v = self::redis() ? self::redis()->get('ver') : (is_file($f) ? file_get_contents($f) : false);
        return self::$ver = ($v ?: '0');
    }

    private static function read(string $k): ?array
    {
        if ($r = self::redis()) {
            $raw = $r->get($k);
            $data = $raw === false ? null : json_decode((string) $raw, true);
            return is_array($data) ? $data : null;
        }
        $f = self::dir() . '/' . md5($k);
        if (!is_file($f)) {
            return null;
        }
        $data = json_decode((string) file_get_contents($f), true);
        if (is_array($data) && (int) ($data['exp'] ?? 0) > time()) {
            return $data;
        }
        self::remove($f);
        return null;
    }

    private static function write(string $k, array $v, int $ttl): void
    {
        $v['exp'] = time() + $ttl;
        $json = (string) json_encode($v, JSON_UNESCAPED_UNICODE);
        // Rate limits are built on these writes: a lost write is a limit that
        // is never enforced, so it must at least be visible in the log.
        if ($r = self::redis()) {
            if (!$r->setEx($k, $ttl, $json)) {
                Logger::error('Cache: Redis write failed', ['key' => $k]);
            }
            return;
        }
        if (@file_put_contents(self::dir() . '/' . md5($k), $json, LOCK_EX) === false) {
            Logger::error('Cache: file write failed', ['dir' => self::dir()]);
        }
    }

    /** Expired or forgotten entries must go; one that cannot be removed would be served again. */
    private static function remove(string $file): void
    {
        if (is_file($file) && !@unlink($file)) {
            Logger::error('Cache: entry could not be removed', ['file' => basename($file)]);
        }
    }

    private static function dir(): string
    {
        $d = base_path('storage/cache');
        if (!is_dir($d) && !@mkdir($d, 0750, true) && !is_dir($d)) {
            Logger::error('Cache: directory cannot be created', ['dir' => $d]);
        }
        return $d;
    }
}
