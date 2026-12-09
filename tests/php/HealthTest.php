<?php
declare(strict_types=1);

use App\Core\{App, Request};

return [
    'health answers ok' => function (): void {
        $res = App::handle(require base_path('app/routes.php'), new Request('GET', '/api/health'));
        assert_same(200, $res->status);
        assert_true(json_decode($res->body, true)['ok']);
    },
];
