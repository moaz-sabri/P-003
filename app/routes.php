<?php
// Every route of the app. Handlers: [Controller::class, 'method'].
declare(strict_types=1);

use App\Controllers\{AuthController, HealthController, PageController, SyncController};
use App\Core\{Request, Response, Router, Schema};
use App\Middleware\{Localize, RequireAuth};

return static function (Router $r): void {
    Schema::ensureOnce();   // builds the tables from database/schema.sql on the first request (no SSH needed)

    $r->notFound(fn (Request $req): Response => $req->wantsJson()
        ? Response::error('not_found', '', 404)
        : Response::view('pages/error', ['status' => 404, 'code' => 'not_found'], 404));

    $r->group('', [Localize::class], function (Router $r): void {
        $r->get('/', [PageController::class, 'show']);
        $r->get('/api/health', [HealthController::class, 'show']);

        // Optional account (sync between devices). Accounts live in MS.
        $r->get('/auth/login', [AuthController::class, 'login']);
        $r->get('/auth/callback', [AuthController::class, 'callback']);
        $r->get('/api/auth/me', [AuthController::class, 'me']);
        $r->post('/api/auth/logout', [AuthController::class, 'logout']);

        $r->group('/api', [RequireAuth::class], function (Router $r): void {
            $r->post('/sync', [SyncController::class, 'sync']);
        });
    });
};
