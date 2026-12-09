<?php
declare(strict_types=1);

// Synced stores for the tam-sync module (Foundation), as in src/js/repositories/db.js SYNCED:
// store => largest record in bytes. settings stay on the device (theme, language, last backup).
$record = 65536;

return [
    'stores' => array_fill_keys(['cards', 'collections', 'collection_cards', 'categories', 'tags', 'card_tags', 'review_sessions', 'review_logs'], $record),
    // Composite keys are joined with ":" by the client; such records have no id field.
    'ids' => ['collection_cards' => 'composite', 'card_tags' => 'composite'],
];
