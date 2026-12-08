<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\Response;

/** The app shell. Pages are drawn by the client from local data (hash routes), and cached for offline use. */
final class PageController
{
    public function show(): Response
    {
        return Response::view('pages/index');
    }
}
