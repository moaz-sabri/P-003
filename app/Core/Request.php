<?php
// Managed by Foundation (kit/full-stack/app/Core) — do not edit in the project.
declare(strict_types=1);

namespace App\Core;

final class Request
{
    /** @var array<string,mixed> values set by middleware (e.g. the signed-in user) */
    public array $attributes = [];
    private ?array $json = null;

    public function __construct(
        public readonly string $method,
        public readonly string $path,
        public readonly array $query = [],
        public readonly array $post = [],
        public readonly array $files = [],
        public readonly array $server = [],
        public readonly array $cookies = [],
        private readonly ?string $body = null,
    ) {
    }

    public static function capture(): self
    {
        $path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
        $base = rtrim((string) env('APP_BASE_PATH', ''), '/');
        if ($base !== '' && str_starts_with($path, $base)) {
            $path = substr($path, strlen($base)) ?: '/';
        }
        $method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
        if ($method === 'POST' && isset($_POST['_method'])) {
            $method = strtoupper((string) $_POST['_method']);
        }
        return new self($method, '/' . trim($path, '/'), $_GET, $_POST, $_FILES, $_SERVER, $_COOKIE);
    }

    public function input(string $key, mixed $default = null): mixed
    {
        return $this->post[$key] ?? $this->json()[$key] ?? $this->query[$key] ?? $default;
    }

    public function str(string $key, int $max = 500): string
    {
        $v = $this->input($key, '');
        return is_scalar($v) ? mb_substr(trim((string) $v), 0, $max) : '';
    }

    public function int(string $key, int $default = 0): int
    {
        $v = $this->input($key);
        return is_numeric($v) ? (int) $v : $default;
    }

    /** Decoded JSON body (empty array when the body is not JSON). */
    public function json(): array
    {
        if ($this->json !== null) {
            return $this->json;
        }
        $raw = $this->body ?? (string) file_get_contents('php://input');
        $data = $raw !== '' ? json_decode($raw, true) : null;
        return $this->json = is_array($data) ? $data : [];
    }

    public function header(string $name): ?string
    {
        $key = 'HTTP_' . strtoupper(str_replace('-', '_', $name));
        $v = $this->server[$key] ?? ($name === 'Content-Type' ? ($this->server['CONTENT_TYPE'] ?? null) : null);
        return $v === null ? null : (string) $v;
    }

    public function bearerToken(): ?string
    {
        $h = $this->header('Authorization') ?? ($this->server['REDIRECT_HTTP_AUTHORIZATION'] ?? '');
        return preg_match('/^Bearer\s+(\S+)$/i', (string) $h, $m) ? $m[1] : null;
    }

    public function cookie(string $name): ?string
    {
        return isset($this->cookies[$name]) ? (string) $this->cookies[$name] : null;
    }

    public function wantsJson(): bool
    {
        return str_starts_with($this->path, '/api') || str_contains((string) $this->header('Accept'), 'application/json');
    }

    public function ip(): string
    {
        return (string) ($this->server['REMOTE_ADDR'] ?? '0.0.0.0');
    }
}
