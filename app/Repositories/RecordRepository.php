<?php
declare(strict_types=1);
// Managed by Foundation (kit/modules/tam-sync) — do not edit in the project.

namespace App\Repositories;

use App\Core\Database;

/** One row per synced IndexedDB record of an account. data = the record as JSON; deleted rows keep a tombstone. */
final class RecordRepository
{
    private const TABLE = 'records';

    /** @return array{data:?string,deleted:bool,client_ts:int}|null */
    public function find(int $userId, string $store, string $rid): ?array
    {
        $row = Database::table(self::TABLE)->where(['user_id' => $userId, 'store' => $store, 'rid' => $rid])->first(['data', 'deleted', 'client_ts']);
        return $row ? ['data' => $row->data, 'deleted' => (bool) $row->deleted, 'client_ts' => (int) $row->client_ts] : null;
    }

    public function save(int $userId, string $store, string $rid, ?string $data, int $clientTs, int $seq, bool $exists): void
    {
        $values = ['data' => $data, 'deleted' => $data === null ? 1 : 0, 'client_ts' => $clientTs, 'seq' => $seq];
        $key = ['user_id' => $userId, 'store' => $store, 'rid' => $rid];
        $exists
            ? Database::table(self::TABLE)->where($key)->update($values)
            : Database::table(self::TABLE)->insert($key + $values);
    }

    public function countLive(int $userId): int
    {
        return Database::table(self::TABLE)->where(['user_id' => $userId, 'deleted' => 0])->count();
    }

    /** @return list<array{store:string,id:string,data:?array,at:int,seq:int}> changes after $since, oldest first */
    public function since(int $userId, int $since, int $limit): array
    {
        return Database::table(self::TABLE)->where('user_id', $userId)->where('seq', '>', $since)->orderBy('seq')->limit($limit)
            ->get(['store', 'rid', 'data', 'deleted', 'client_ts', 'seq'])
            ->map(fn (object $r): array => self::shape($r))->all();
    }

    /** @return array{store:string,id:string,data:?array,at:int,seq:int}|null the current server copy of one record */
    public function current(int $userId, string $store, string $rid): ?array
    {
        $row = Database::table(self::TABLE)->where(['user_id' => $userId, 'store' => $store, 'rid' => $rid])
            ->first(['store', 'rid', 'data', 'deleted', 'client_ts', 'seq']);
        return $row ? self::shape($row) : null;
    }

    private static function shape(object $r): array
    {
        $data = $r->deleted ? null : json_decode((string) $r->data, true);
        return ['store' => (string) $r->store, 'id' => (string) $r->rid, 'data' => is_array($data) ? $data : null, 'at' => (int) $r->client_ts, 'seq' => (int) $r->seq];
    }
}
