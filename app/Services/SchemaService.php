<?php
declare(strict_types=1);

namespace App\Services;

use App\Core\Logger;
use App\Core\Migrator;

/**
 * Applies pending migrations on the first request after an upload, so a plain PHP host needs no SSH.
 * A marker file keyed by the migration file list keeps the per-request cost to one is_file() call.
 */
final class SchemaService
{
    public function ensure(): void
    {
        $files = glob(base_path('database/migrations') . '/*.sql') ?: [];
        $marker = base_path('storage/cache/schema-' . md5(implode('|', array_map('basename', $files))));
        if (is_file($marker)) {
            return;
        }
        $lock = @fopen(base_path('storage/cache/schema.lock'), 'c');
        if ($lock === false) {
            // Without the lock two first requests may migrate at once.
            Logger::warning('Schema: lock file cannot be opened; migrating without a lock');
        } else {
            flock($lock, LOCK_EX);
        }
        try {
            if (!is_file($marker)) {
                if (Migrator::pending()) {
                    Migrator::run();
                }
                if (@file_put_contents($marker, date('c')) === false) {
                    // Not fatal, but every request will re-check migrations until it is fixed.
                    Logger::warning('Schema: migration marker cannot be written', ['marker' => basename($marker)]);
                }
            }
        } finally {
            if ($lock !== false) {
                flock($lock, LOCK_UN);
                fclose($lock);
            }
        }
    }
}
