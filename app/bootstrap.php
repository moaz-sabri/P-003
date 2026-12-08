<?php
// Loads the environment and boots shared services. Project-specific View functions go here.
declare(strict_types=1);

use App\Core\{Database, Env, Lang};

// Our helpers first: they win over Illuminate's e()/env() (which need extra packages).
require __DIR__ . '/Core/helpers.php';
require dirname(__DIR__) . '/vendor/autoload.php';

Env::load(base_path('.env'));
date_default_timezone_set((string) env('APP_TIMEZONE', 'UTC'));
ini_set('display_errors', env('APP_DEBUG', 'false') === 'true' ? '1' : '0');
Database::boot();
Lang::set(Lang::default());
