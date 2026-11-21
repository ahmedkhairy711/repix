<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use Firebase\JWT\JWT;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Level 3 (`server_act_as`) Host JWT Issuer for Repix Embedded Copilot.
 * Issues a short-lived (10 min) HS256 JWT carrying the authenticated employee's
 * ID, roles, and permissions so Repix enforces pre-LLM RBAC and manager approvals.
 */
final class RepixHostTokenController extends Controller
{
    public function issue(Request $request): JsonResponse
    {
        $user = $request->user();
        abort_unless($user !== null, 401, 'Unauthenticated');

        $secret = (string) config('services.repix.jwt_secret', env('REPIX_JWT_SECRET', ''));
        abort_if(strlen($secret) < 16, 500, 'REPIX_JWT_SECRET is not configured');

        $roles = method_exists($user, 'getRoleNames')
            ? $user->getRoleNames()->values()->all()
            : array_values(array_filter([$user->role ?? null]));

        $permissions = method_exists($user, 'getAllPermissions')
            ? $user->getAllPermissions()->pluck('name')->values()->all()
            : [];

        $now = time();
        $payload = [
            'sub' => (string) $user->getAuthIdentifier(),
            'email' => (string) ($user->email ?? ''),
            'name' => (string) ($user->name ?? ''),
            'roles' => $roles,
            'permissions' => $permissions,
            'attributes' => [
                'branch_id' => $user->branch_id ?? null,
            ],
            'iat' => $now,
            'exp' => $now + 600, // Strictly <= 10 minutes
        ];

        $token = JWT::encode($payload, $secret, 'HS256');

        return response()->json([
            'token' => $token,
            'expiresIn' => 600,
        ]);
    }
}
