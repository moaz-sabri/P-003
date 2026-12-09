<?php
// Managed by Foundation (kit/full-stack/public/index.php) — do not edit in the project.
// The only entry point. Routes: app/routes.php. Services and settings: app/bootstrap.php.
declare(strict_types=1);

require __DIR__ . '/../app/bootstrap.php';
App\Core\App::run(require base_path('app/routes.php'));
