<?php
declare(strict_types=1);
// Managed by Foundation (kit/modules/tam-sync) — do not edit in the project.

namespace App\Repositories;

use App\Models\User;

/** Accounts live in TAM; this table keeps the TAM id, name, plan key, TAM session and the sync counter. */
final class UserRepository
{
    private const PUBLIC = ['id', 'name', 'plan'];

    /** @return array{id:int,name:string,plan:string}|null */
    public function find(int $id): ?array
    {
        $user = User::query()->find($id, self::PUBLIC);
        return $user ? self::shape($user->toArray()) : null;
    }

    public function findByTamUid(string $tamUid): ?array
    {
        $user = User::query()->where('tam_uid', $tamUid)->first(self::PUBLIC);
        return $user ? self::shape($user->toArray()) : null;
    }

    public function createFromTam(string $tamUid, string $name, string $plan): int
    {
        return (int) User::query()->create(['tam_uid' => $tamUid, 'name' => $name, 'plan' => $plan !== '' ? $plan : 'user'])->getKey();
    }

    /** @return array{refresh:?string,checked_at:int} */
    public function tamSession(int $id): array
    {
        $row = User::query()->find($id, ['tam_refresh', 'tam_checked_at']);
        return ['refresh' => $row?->getAttribute('tam_refresh') ?: null, 'checked_at' => (int) ($row?->getAttribute('tam_checked_at') ?? 0)];
    }

    public function saveTamSession(int $id, ?string $refresh, ?string $name = null, ?string $plan = null): void
    {
        $data = ['tam_refresh' => $refresh, 'tam_checked_at' => time()];
        if ($name !== null && $name !== '') {
            $data['name'] = $name;
        }
        if ($plan !== null && $plan !== '') {
            $data['plan'] = $plan;
        }
        User::query()->whereKey($id)->update($data);
    }

    /**
     * Claims the right to renew the TAM session. Refresh tokens rotate, so two parallel
     * requests must not both spend the same one (the loser would end a valid session).
     */
    public function claimRenewal(int $id, int $seenCheckedAt): bool
    {
        return User::query()->whereKey($id)->where('tam_checked_at', $seenCheckedAt)->update(['tam_checked_at' => time()]) === 1;
    }

    /**
     * Reserves $count change numbers for this account and returns the first. Inside a transaction
     * the row lock orders concurrent syncs of one account, so every change gets a unique, rising seq.
     */
    public function reserveSeq(int $id, int $count): int
    {
        User::query()->whereKey($id)->increment('sync_seq', $count);
        return (int) User::query()->whereKey($id)->value('sync_seq') - $count + 1;
    }

    private static function shape(array $u): array
    {
        return ['id' => (int) $u['id'], 'name' => (string) $u['name'], 'plan' => (string) ($u['plan'] ?: 'user')];
    }
}
