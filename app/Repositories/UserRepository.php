<?php
declare(strict_types=1);
// Managed by Foundation (kit/modules/ms-sync) — do not edit in the project.

namespace App\Repositories;

use App\Models\User;

/** Accounts live in MS; this table keeps the MS id, name, plan key, MS session and the sync counter. */
final class UserRepository
{
    private const PUBLIC = ['id', 'name', 'plan'];

    /** @return array{id:int,name:string,plan:string}|null */
    public function find(int $id): ?array
    {
        $user = User::query()->find($id, self::PUBLIC);
        return $user ? self::shape($user->toArray()) : null;
    }

    public function findByMsUid(string $msUid): ?array
    {
        $user = User::query()->where('ms_uid', $msUid)->first(self::PUBLIC);
        return $user ? self::shape($user->toArray()) : null;
    }

    public function createFromMs(string $msUid, string $name, string $plan): int
    {
        return (int) User::query()->create(['ms_uid' => $msUid, 'name' => $name, 'plan' => $plan !== '' ? $plan : 'user'])->getKey();
    }

    /** @return array{refresh:?string,checked_at:int} */
    public function msSession(int $id): array
    {
        $row = User::query()->find($id, ['ms_refresh', 'ms_checked_at']);
        return ['refresh' => $row?->getAttribute('ms_refresh') ?: null, 'checked_at' => (int) ($row?->getAttribute('ms_checked_at') ?? 0)];
    }

    public function saveMsSession(int $id, ?string $refresh, ?string $name = null, ?string $plan = null): void
    {
        $data = ['ms_refresh' => $refresh, 'ms_checked_at' => time()];
        if ($name !== null && $name !== '') {
            $data['name'] = $name;
        }
        if ($plan !== null && $plan !== '') {
            $data['plan'] = $plan;
        }
        User::query()->whereKey($id)->update($data);
    }

    /**
     * Claims the right to renew the MS session. Refresh tokens rotate, so two parallel
     * requests must not both spend the same one (the loser would end a valid session).
     */
    public function claimRenewal(int $id, int $seenCheckedAt): bool
    {
        return User::query()->whereKey($id)->where('ms_checked_at', $seenCheckedAt)->update(['ms_checked_at' => time()]) === 1;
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
