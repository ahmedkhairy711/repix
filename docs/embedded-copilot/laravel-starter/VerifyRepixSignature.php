<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Symfony\Component\HttpFoundation\Response;

/**
 * Level 3 (`server_act_as`) HMAC-SHA256 + Act-As Middleware for Laravel.
 *
 * Matches Repix `apps/api/src/modules/action-executor/hmac-signer.ts` byte-for-byte:
 *  1. `Authorization: Bearer <REPIX_SERVICE_API_KEY>` (constant-time check)
 *  2. `X-Repix-Timestamp` within +/- 300 seconds (replay protection)
 *  3. Canonical base = `<ts>.<METHOD>.<pathWithoutQuery>.<actAsUserId>.<sha256Hex(rawBody)>`
 *  4. `X-Repix-Signature` = `v1=<hmac_sha256_hex(canonicalBase, REPIX_SIGNING_SECRET)>`
 *  5. Optional `X-Repix-Idempotency-Key` deduplication on mutating requests
 *  6. Impersonates `X-Repix-Act-As-User` for THIS request only (`Auth::onceUsingId`)
 *     so all existing Laravel Policies, Gates, and Global Scopes apply automatically!
 */
final class VerifyRepixSignature
{
    private const REPLAY_WINDOW_SECONDS = 300;

    public function handle(Request $request, Closure $next): Response
    {
        $serviceApiKey = (string) config('services.repix.service_api_key', env('REPIX_SERVICE_API_KEY', ''));
        $signingSecret = (string) config('services.repix.signing_secret', env('REPIX_SIGNING_SECRET', ''));
        if (strlen($signingSecret) < 16 || strlen($serviceApiKey) < 16) {
            return response()->json(['message' => 'Repix Level 3 secrets are not configured'], 500);
        }

        $bearer = (string) $request->bearerToken();
        if (!hash_equals($serviceApiKey, $bearer)) {
            return response()->json(['message' => 'Invalid Repix service API key'], 401);
        }

        $timestampHeader = (string) $request->header('X-Repix-Timestamp', '');
        $signatureHeader = (string) $request->header('X-Repix-Signature', '');
        $actAsUserId = (string) $request->header('X-Repix-Act-As-User', '');

        if (!ctype_digit($timestampHeader) || !str_starts_with($signatureHeader, 'v1=') || $actAsUserId === '') {
            return response()->json(['message' => 'Missing Repix signature headers'], 401);
        }

        $timestamp = (int) $timestampHeader;
        if (abs(time() - $timestamp) > self::REPLAY_WINDOW_SECONDS) {
            return response()->json(['message' => 'Expired Repix request timestamp'], 401);
        }

        $method = strtoupper($request->getMethod());
        $pathWithoutQuery = '/' . ltrim($request->path(), '/');
        $rawBody = $request->getContent();
        $bodyHash = hash('sha256', $rawBody);
        $canonical = "{$timestampHeader}.{$method}.{$pathWithoutQuery}.{$actAsUserId}.{$bodyHash}";
        $expectedSignature = 'v1=' . hash_hmac('sha256', $canonical, $signingSecret);

        if (!hash_equals($expectedSignature, $signatureHeader)) {
            return response()->json(['message' => 'Invalid Repix HMAC signature'], 401);
        }

        // Prevent duplicate write retries using X-Repix-Idempotency-Key
        $idempotencyKey = (string) $request->header('X-Repix-Idempotency-Key', '');
        if ($idempotencyKey !== '' && !in_array($method, ['GET', 'HEAD', 'OPTIONS'], true)) {
            $cacheKey = 'repix:idem:' . hash('sha256', $idempotencyKey);
            if (!Cache::add($cacheKey, true, now()->addHours(24))) {
                return response()->json(['message' => 'Duplicate idempotent request'], 409);
            }
        }

        // Act-As the authenticated CRM employee (skipped on system handshake endpoint)
        if (!in_array($actAsUserId, ['system', 'repix-handshake', 'repix_handshake_probe'], true)) {
            if (!Auth::onceUsingId($actAsUserId)) {
                return response()->json(['message' => 'Act-As user not found'], 403);
            }
        }

        return $next($request);
    }
}
