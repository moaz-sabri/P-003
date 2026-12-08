<?php
// Managed by Foundation (kit/full-stack/app/Core) — do not edit in the project.
declare(strict_types=1);

namespace App\Core;

/**
 * Throw from a Service or Controller to end the request with a standard error:
 *   throw new HttpException('forbidden', 403);
 * JSON requests get { ok:false, error:{ code, message } }; pages get the error template.
 */
final class HttpException extends \RuntimeException
{
    public function __construct(public readonly string $errorCode, public readonly int $status = 400, string $message = '', public readonly array $extra = [])
    {
        parent::__construct($message !== '' ? $message : $errorCode, $status);
    }
}
