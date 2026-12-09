<?php
// Managed by Foundation (kit/full-stack/app/Core) — do not edit in the project.
declare(strict_types=1);

namespace App\Core;

/**
 * Minimal router. Handlers are [ControllerClass::class, 'method'] (instantiated lazily) or callables.
 * Route parameters {name} are passed as string arguments after the Request.
 *
 *   $r->get('/items/{id}', [ItemController::class, 'show']);
 *   $r->group('/admin', [AdminOnly::class], function (Router $r) { … });
 */
final class Router
{
    /** @var list<array{0:string,1:string,2:mixed,3:array}> */
    private array $routes = [];
    private string $prefix = '';
    private array $middleware = [];
    /** @var callable|null */
    private $notFound = null;

    public function get(string $p, mixed $h, array $m = []): void { $this->add('GET', $p, $h, $m); }
    public function post(string $p, mixed $h, array $m = []): void { $this->add('POST', $p, $h, $m); }
    public function put(string $p, mixed $h, array $m = []): void { $this->add('PUT', $p, $h, $m); }
    public function patch(string $p, mixed $h, array $m = []): void { $this->add('PATCH', $p, $h, $m); }
    public function delete(string $p, mixed $h, array $m = []): void { $this->add('DELETE', $p, $h, $m); }
    public function any(string $p, mixed $h, array $m = []): void { $this->add('*', $p, $h, $m); }

    public function add(string $method, string $pattern, mixed $handler, array $middleware = []): void
    {
        $path = '/' . trim($this->prefix . '/' . trim($pattern, '/'), '/');
        $this->routes[] = [$method, $path, $handler, [...$this->middleware, ...$middleware]];
    }

    public function group(string $prefix, array $middleware, callable $define): void
    {
        [$p, $m] = [$this->prefix, $this->middleware];
        $this->prefix = rtrim($p . '/' . trim($prefix, '/'), '/');
        $this->middleware = [...$m, ...$middleware];
        $define($this);
        [$this->prefix, $this->middleware] = [$p, $m];
    }

    public function notFound(callable $handler): void
    {
        $this->notFound = $handler;
    }

    public function dispatch(Request $req): Response
    {
        $allowed = false;
        foreach ($this->routes as [$method, $pattern, $handler, $mw]) {
            $regex = '#^' . preg_replace('#\{(\w+)\}#', '(?P<$1>[^/]+)', $pattern) . '$#u';
            if (!preg_match($regex, $req->path, $m)) {
                continue;
            }
            if ($method !== '*' && $method !== $req->method && !($method === 'GET' && $req->method === 'HEAD')) {
                $allowed = true;
                continue;
            }
            $args = array_values(array_filter($m, 'is_string', ARRAY_FILTER_USE_KEY));
            $run = fn (Request $r): Response => self::call($handler, $r, $args);
            foreach (array_reverse($mw) as $middleware) {
                $next = $run;
                $mwi = is_string($middleware) ? new $middleware() : $middleware;
                $run = fn (Request $r): Response => $mwi($r, $next);
            }
            return $run($req);
        }
        if ($allowed) {
            return $req->wantsJson() ? Response::error('method_not_allowed', '', 405) : Response::html('Method Not Allowed', 405);
        }
        if ($this->notFound) {
            return ($this->notFound)($req);
        }
        return $req->wantsJson() ? Response::error('not_found', '', 404) : Response::html('Not Found', 404);
    }

    private static function call(mixed $handler, Request $r, array $args): Response
    {
        if (is_array($handler) && is_string($handler[0] ?? null)) {
            $handler = [new $handler[0](), $handler[1]];
        }
        $res = $handler($r, ...$args);
        return $res instanceof Response ? $res : Response::ok($res);
    }
}
