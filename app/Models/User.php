<?php
declare(strict_types=1);
// Managed by Foundation (kit/modules/ms-sync) — do not edit in the project.

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** An account from MS. The MS refresh token never leaves the Repository. */
final class User extends Model
{
    public const UPDATED_AT = null;
    protected $table = 'users';
    protected $guarded = ['id'];
    protected $hidden = ['ms_refresh'];
    protected $casts = ['id' => 'integer'];
}
