<?php
// Managed by Foundation (kit/full-stack/app/Core) — do not edit in the project.
declare(strict_types=1);

namespace App\Core;

final class Response
{
    public function __construct(public string $body = '', public int $status = 200, public array $headers = [])
    {
    }

    public static function html(string $body, int $status = 200): self
    {
        return new self($body, $status, ['Content-Type' => 'text/html; charset=utf-8']);
    }

    public static function view(string $template, array $data = [], int $status = 200): self
    {
        return self::html(View::render($template, $data), $status);
    }

    public static function redirect(string $to, int $status = 302): self
    {
        return new self('', $status, ['Location' => preg_match('#^https?://#', $to) ? $to : url($to)]);
    }

    /** Standard success envelope: { "ok": true, "data": … } */
    public static function ok(mixed $data = null, int $status = 200): self
    {
        return self::json(['ok' => true, 'data' => $data], $status);
    }

    /** Standard error envelope: { "ok": false, "error": { "code": "…", "message": "…" } } */
    public static function error(string $code, string $message = '', int $status = 400, array $extra = []): self
    {
        return self::json(['ok' => false, 'error' => ['code' => $code, 'message' => $message !== '' ? $message : Lang::t('error.' . $code)] + $extra], $status);
    }

    public static function json(mixed $data, int $status = 200): self
    {
        return new self((string) json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), $status, [
            'Content-Type' => 'application/json; charset=utf-8',
            'Cache-Control' => 'no-store',
        ]);
    }

    public static function file(string $path, string $type, int $maxAge = 86400): self
    {
        return new self((string) file_get_contents($path), 200, ['Content-Type' => $type, 'Cache-Control' => "public, max-age=$maxAge"]);
    }

    public function withHeader(string $name, string $value): self
    {
        $this->headers[$name] = $value;
        return $this;
    }

    public function send(): void
    {
        http_response_code($this->status);
        foreach (self::securityHeaders() + $this->headers as $k => $v) {
            header("$k: $v");
        }
        echo $this->body;
    }

    /** @return array<string,string> defaults from app/Config/app.php "security" */
    public static function securityHeaders(): array
    {
        $headers = [
            'X-Content-Type-Options' => 'nosniff',
            'X-Frame-Options' => 'SAMEORIGIN',
            'Referrer-Policy' => 'strict-origin-when-cross-origin',
            'Permissions-Policy' => 'camera=(), microphone=(), geolocation=()',
        ];
        $csp = (string) config('app.security.csp', "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'");
        if ($csp !== '') {
            $headers['Content-Security-Policy'] = $csp;
        }
        return array_merge($headers, (array) config('app.security.headers', []));
    }
}
