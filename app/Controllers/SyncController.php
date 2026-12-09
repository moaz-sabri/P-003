<?php
declare(strict_types=1);
// Managed by Foundation (kit/modules/tam-sync) — do not edit in the project.

namespace App\Controllers;

use App\Core\{Request, Response};
use App\Services\SyncService;

final class SyncController
{
    public function __construct(private readonly SyncService $sync = new SyncService())
    {
    }

    /** POST /api/sync {since, changes:[{store,id,data|null,at}]} */
    public function sync(Request $r): Response
    {
        return Response::ok($this->sync->sync($r->attributes['user'], $r->json()));
    }
}
