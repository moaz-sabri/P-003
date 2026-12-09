<?php
declare(strict_types=1);

namespace App\Services;

/**
 * What each TAM plan allows in this project. TAM only says which plan the account has;
 * the limits and the counting live here. null = unlimited.
 * records = synced records (cards, collections, links, labels, reviews…). Without an account nothing is limited.
 */
final class PlanLimits
{
    private const PLANS = [
        'user' => ['records' => 10000],
        'member' => ['records' => 100000],
        'contributor' => ['records' => null],
    ];

    /** @return array<string, int|null> */
    public static function for(string $plan): array
    {
        return self::PLANS[$plan] ?? self::PLANS['user'];
    }

    public static function limit(string $plan, string $key): ?int
    {
        return self::for($plan)[$key] ?? null;
    }
}
