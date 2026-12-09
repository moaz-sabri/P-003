<?php
// Sync rules and a full round trip on SQLite in memory.
declare(strict_types=1);

use App\Core\{HttpException, Migrator};
use App\Repositories\UserRepository;
use App\Services\SyncService;

$account = function (string $plan = 'user'): array {
    Migrator::run();
    $users = new UserRepository();
    return (array) $users->find($users->createFromTam('tam-' . bin2hex(random_bytes(4)), 'Test', $plan));
};
$note = fn (string $id, string $title): array => ['id' => $id, 'title' => $title, 'kind' => 'idea', 'body' => '', 'date' => '', 'pinned' => false, 'createdAt' => 1];
$put = fn (array $data, int $at, string $store = 'cards'): array => ['store' => $store, 'id' => $data['id'], 'data' => $data, 'at' => $at];

return [
    'ids are limited to a safe alphabet' => function (): void {
        assert_true(SyncService::isValidId('a1b2c3d4'));
        assert_true(SyncService::isValidId('habit1:2026-12-08'));
        assert_same(false, SyncService::isValidId('x" onmouseover="y'));
    },
    'an invalid batch is refused' => function () use ($note): void {
        assert_throws(fn () => SyncService::validate([['store' => 'nope', 'id' => 'x', 'data' => null, 'at' => 1]]), HttpException::class);
        assert_throws(fn () => SyncService::validate([['store' => 'cards', 'id' => 'x', 'data' => $note('y', 'id mismatch'), 'at' => 1]]), HttpException::class);
        assert_throws(fn () => SyncService::validate([['store' => 'cards', 'id' => 'x', 'data' => null, 'at' => '1']]), HttpException::class);
        assert_same(1, count(SyncService::validate([['store' => 'cards', 'id' => 'x', 'data' => null, 'at' => 1]])));
    },
    'composite keys (app/Config/sync.php ids) need no id field; other stores do' => function (): void {
        $link = ['collection_id' => 'c1', 'card_id' => 'k1'];
        assert_same(1, count(SyncService::validate([['store' => 'collection_cards', 'id' => 'c1:k1', 'data' => $link, 'at' => 1]])));
        assert_throws(fn () => SyncService::validate([['store' => 'card_tags', 'id' => 'a:b', 'data' => ['id' => 'other'], 'at' => 1]]), HttpException::class);
        assert_throws(fn () => SyncService::validate([['store' => 'cards', 'id' => 'x', 'data' => ['title' => 'no id'], 'at' => 1]]), HttpException::class);
    },
    'round trip: push, then another device pulls after its cursor' => function () use ($account, $note, $put): void {
        $user = $account();
        $sync = new SyncService();
        $first = $sync->sync($user, ['since' => 0, 'changes' => [$put($note('n1', 'A'), 100), $put($note('n2', 'B'), 100)]]);
        assert_same(2, count($first['changes']));
        $again = $sync->sync($user, ['since' => $first['cursor'], 'changes' => []]);
        assert_same([], $again['changes']);
        $other = $sync->sync($user, ['since' => 0, 'changes' => []]);
        assert_same('A', $other['changes'][0]['data']['title']);
    },
    'the latest edit wins; an older one gets the server copy back' => function () use ($account, $note, $put): void {
        $user = $account();
        $sync = new SyncService();
        $sync->sync($user, ['since' => 0, 'changes' => [$put($note('n1', 'new'), 500)]]);
        $res = $sync->sync($user, ['since' => 0, 'changes' => [$put($note('n1', 'old'), 400)]]);
        assert_same('new', $res['conflicts'][0]['data']['title']);
        assert_same('new', $sync->sync($user, ['since' => 0, 'changes' => []])['changes'][0]['data']['title']);
    },
    'a delete leaves a tombstone that other devices pull' => function () use ($account, $note, $put): void {
        $user = $account();
        $sync = new SyncService();
        $sync->sync($user, ['since' => 0, 'changes' => [$put($note('n1', 'x'), 100)]]);
        $sync->sync($user, ['since' => 0, 'changes' => [['store' => 'cards', 'id' => 'n1', 'data' => null, 'at' => 200]]]);
        $pulled = $sync->sync($user, ['since' => 0, 'changes' => []])['changes'];
        assert_same(null, $pulled[0]['data']);
    },
    'accounts never see each other\'s records' => function () use ($account, $note, $put): void {
        $sync = new SyncService();
        $sync->sync($account(), ['since' => 0, 'changes' => [$put($note('n1', 'private'), 100)]]);
        assert_same([], $sync->sync($account(), ['since' => 0, 'changes' => []])['changes']);
    },
    'creating past the plan limit is refused per record' => function () use ($account, $note, $put): void {
        $user = $account();
        $user['plan'] = 'unknown-plan';   // falls back to the "user" plan: 10000 records
        $sync = new SyncService();
        $changes = [];
        for ($i = 0; $i < 10001; $i++) {
            $changes[] = $put($note('n' . $i, 'x'), 100);
        }
        $res = $sync->sync($user, ['since' => 0, 'changes' => array_slice($changes, 0, 500)]);
        assert_same([], $res['rejected']);
        for ($offset = 500; $offset < 10000; $offset += 500) {
            $sync->sync($user, ['since' => 0, 'changes' => array_slice($changes, $offset, 500)]);
        }
        assert_same(['cards/n10000'], $sync->sync($user, ['since' => 0, 'changes' => array_slice($changes, 10000)])['rejected']);
    },
];
