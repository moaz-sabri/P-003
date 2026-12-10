<?php
// Managed by Foundation (kit/full-stack/app/Core) — do not edit in the project.
declare(strict_types=1);

namespace App\Core;

/**
 * Image uploads: validates the real MIME type, re-encodes with GD (strips payloads and EXIF),
 * resizes and stores WebP files in public/uploads. Errors are UploadException with a
 * translation key (upload.*) as message — translate with Lang::t($e->getMessage()).
 */
final class Uploader
{
    private const TYPES = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'];

    public static function image(array $file, int $maxWidth = 1600, int $maxBytes = 6 * 1024 * 1024): ?string
    {
        if (($file['error'] ?? UPLOAD_ERR_NO_FILE) === UPLOAD_ERR_NO_FILE) {
            return null;
        }
        if ($file['error'] !== UPLOAD_ERR_OK || $file['size'] > $maxBytes) {
            throw new UploadException('upload.too_large');
        }
        if (!is_uploaded_file($file['tmp_name'])) {
            throw new UploadException('upload.invalid');
        }
        $mime = (new \finfo(FILEINFO_MIME_TYPE))->file($file['tmp_name']);
        if (!isset(self::TYPES[$mime])) {
            throw new UploadException('upload.unsupported');
        }
        $dim = @getimagesize($file['tmp_name']);
        if (!$dim || $dim[0] > 8000 || $dim[1] > 8000 || $dim[0] * $dim[1] > 40_000_000) {
            throw new UploadException('upload.dimensions');
        }
        $src = match ($mime) {
            'image/jpeg' => @imagecreatefromjpeg($file['tmp_name']),
            'image/png' => @imagecreatefrompng($file['tmp_name']),
            default => @imagecreatefromwebp($file['tmp_name']),
        };
        if (!$src) {
            throw new UploadException('upload.corrupt');
        }
        if ($mime === 'image/jpeg' && function_exists('exif_read_data')) {
            // @: broken EXIF only warns; without it the image keeps its stored orientation.
            $angle = [3 => 180, 6 => -90, 8 => 90][(int) (@exif_read_data($file['tmp_name'])['Orientation'] ?? 1)] ?? 0;
            if ($angle !== 0 && ($rot = imagerotate($src, $angle, 0))) {
                $src = $rot;
            }
        }
        if (imagesx($src) > $maxWidth) {
            $src = imagescale($src, $maxWidth) ?: $src;
        }
        $dir = base_path('public/uploads');
        if (!is_dir($dir)) {
            mkdir($dir, 0755, true);
        }
        $name = bin2hex(random_bytes(10)) . '.webp';
        imagealphablending($src, true);
        imagesavealpha($src, true);
        if (!imagewebp($src, "$dir/$name", 82)) {
            Logger::error("Upload: cannot write $dir/$name");
            throw new UploadException('upload.write');
        }
        return 'uploads/' . $name;
    }

    public static function delete(?string $rel): void
    {
        if ($rel && str_starts_with($rel, 'uploads/') && !str_contains($rel, '..')) {
            $file = base_path('public/' . $rel);
            if (is_file($file) && !@unlink($file)) {
                Logger::warning('Upload: cannot delete file', ['file' => $rel]);
            }
        }
    }
}
