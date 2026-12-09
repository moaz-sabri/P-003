<?php
// Managed by Foundation (kit/full-stack/app/Core) — do not edit in the project.
declare(strict_types=1);

namespace App\Core;

/**
 * php bin/console <command> [--key=value …]
 * Built in: migrate, migrate:baseline, migrate:status, help.
 * Project commands: app/Config/commands.php returns ['name' => ['description', fn (array $opts): int]].
 */
final class Console
{
    public static function run(array $argv): int
    {
        $cmd = $argv[1] ?? 'help';
        $opts = [];
        foreach (array_slice($argv, 2) as $a) {
            if (preg_match('/^--([\w-]+)(?:=(.*))?$/', $a, $m)) {
                $opts[$m[1]] = $m[2] ?? true;
            }
        }
        $commands = self::commands();
        if (!isset($commands[$cmd])) {
            fwrite(STDERR, "Unknown command: $cmd\n\n");
            $cmd = 'help';
        }
        return (int) ($commands[$cmd][1]($opts) ?? 0);
    }

    /** @return array<string,array{0:string,1:callable}> */
    private static function commands(): array
    {
        $builtIn = [
            'migrate' => ['Apply pending database/migrations/*.sql', function (): int {
                $ran = Migrator::run();
                echo $ran ? 'Applied: ' . implode(', ', $ran) . "\n" : "Nothing to migrate.\n";
                return 0;
            }],
            'migrate:baseline' => ['Mark every migration as applied (databases created before Foundation v2)', function (): int {
                $m = Migrator::baseline();
                echo $m ? 'Marked: ' . implode(', ', $m) . "\n" : "Nothing to mark.\n";
                return 0;
            }],
            'migrate:status' => ['List pending migrations', function (): int {
                $p = Migrator::pending();
                echo $p ? 'Pending: ' . implode(', ', $p) . "\n" : "Up to date.\n";
                return 0;
            }],
        ];
        $file = base_path('app/Config/commands.php');
        $project = is_file($file) ? (array) require $file : [];
        $all = $builtIn + $project;
        $all['help'] = ['Show this list', function () use (&$all): int {
            echo "Usage: php bin/console <command> [--option=value]\n\n";
            foreach ($all as $name => [$desc]) {
                echo '  ' . str_pad($name, 20) . $desc . "\n";
            }
            return 0;
        }];
        return $all;
    }
}
