<?php
declare(strict_types=1);
// Managed by Foundation (kit/modules/tam-sync) — do not edit in the project.

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** An account from TAM. The TAM refresh token never leaves the Repository. */
final class User extends Model
{
    public const UPDATED_AT = null;
    protected $table = 'users';
    protected $guarded = ['id'];
    protected $hidden = ['tam_refresh'];
    protected $casts = ['id' => 'integer'];
}
