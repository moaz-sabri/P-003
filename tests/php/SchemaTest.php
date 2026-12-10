<?php
// Managed by Foundation (kit/full-stack/tests/php) — do not edit in the project.
// database/schema.sql is the whole database (decision 0014): it must load, and its foreign keys must hold.
declare(strict_types=1);

use App\Core\{Database, Schema};

return [
    'schema.sql builds every table it declares' => function (): void {
        Schema::ensure();
        assert_true(Schema::tables() !== [], 'database/schema.sql declares no table');
        assert_same([], Schema::missing());
    },
    'foreign keys in schema.sql point at real tables and columns' => function (): void {
        Schema::ensure();
        if (!Database::isSqlite()) {
            return;   // MySQL already refused a broken foreign key while installing.
        }
        foreach (Schema::tables() as $table) {
            foreach (Database::select("PRAGMA foreign_key_list(\"$table\")") as $fk) {
                $columns = array_column(Database::select('PRAGMA table_info("' . $fk['table'] . '")'), 'name');
                assert_true(in_array($fk['to'], $columns, true), "$table.{$fk['from']} → {$fk['table']}.{$fk['to']}");
            }
        }
    },
    'installing over existing tables needs --fresh' => function (): void {
        Schema::ensure();
        assert_throws(fn () => Schema::install(), RuntimeException::class);
    },
];
