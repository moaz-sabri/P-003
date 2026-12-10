<?php
// Managed by Foundation (kit/full-stack/app/Core) — do not edit in the project.
declare(strict_types=1);

namespace App\Core;

/**
 * php bin/console <command> [--key=value …]
 * Built in: db:install [--fresh], db:status, help.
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
            'db:install' => ['Build the database from database/schema.sql (--fresh drops every table first)', function (array $opts): int {
                try {
                    $tables = Schema::install(isset($opts['fresh']));
                } catch (\RuntimeException $e) {
                    fwrite(STDERR, $e->getMessage() . "\n");
                    return 1;
                }
                echo 'Installed ' . count($tables) . " table(s).\n";
                return 0;
            }],
            'db:status' => ['Compare the database with database/schema.sql', function (): int {
                $missing = Schema::missing();
                echo $missing ? 'Missing: ' . implode(', ', $missing) . "\n" : "Database matches database/schema.sql.\n";
                return $missing ? 1 : 0;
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
