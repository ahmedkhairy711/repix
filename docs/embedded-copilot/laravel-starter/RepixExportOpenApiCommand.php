<?php

declare(strict_types=1);

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Routing\Route as LaravelRoute;
use Illuminate\Support\Facades\Route;
use ReflectionMethod;
use ReflectionNamedType;

/**
 * Drop-in Laravel 10/11/12 Artisan command to auto-export your API routes and
 * FormRequest validation rules as an OpenAPI 3.0.3 JSON file ready for Repix Action Studio.
 *
 * Usage:
 *   php artisan repix:export-openapi --prefix=api/v1 --output=storage/app/repix-openapi.json
 */
final class RepixExportOpenApiCommand extends Command
{
    protected $signature = 'repix:export-openapi
        {--prefix=api/v1 : Only include routes starting with this URI prefix}
        {--output=storage/app/repix-openapi.json : Destination JSON file path}';

    protected $description = 'Export Laravel API routes and FormRequest rules to OpenAPI 3.0.3 JSON for Repix Action Studio';

    public function handle(): int
    {
        $prefix = trim((string) $this->option('prefix'), '/');
        $paths = [];

        /** @var LaravelRoute $route */
        foreach (Route::getRoutes() as $route) {
            $uri = ltrim($route->uri(), '/');
            if ($prefix !== '' && !str_starts_with($uri, $prefix)) {
                continue;
            }
            if (str_contains($uri, 'auth/login') || str_contains($uri, 'auth/logout') || str_contains($uri, 'repix/')) {
                continue;
            }

            $openApiPath = '/' . $uri;
            $methods = array_values(array_diff($route->methods(), ['HEAD', 'OPTIONS']));

            foreach ($methods as $httpMethod) {
                $lowerMethod = strtolower($httpMethod);
                $operationId = $this->buildOperationId($route, $lowerMethod, $uri);
                $parameters = $this->extractPathParameters($uri);
                $requestBody = $this->extractFormRequestSchema($route, $lowerMethod);

                $operation = [
                    'operationId' => $operationId,
                    'summary' => $route->getName() ?: strtoupper($lowerMethod) . ' ' . $openApiPath,
                    'description' => 'Auto-exported from Laravel route ' . $openApiPath,
                ];
                if ($parameters !== []) {
                    $operation['parameters'] = $parameters;
                }
                if ($requestBody !== null) {
                    $operation['requestBody'] = $requestBody;
                }

                $paths[$openApiPath][$lowerMethod] = $operation;
            }
        }

        $spec = [
            'openapi' => '3.0.3',
            'info' => [
                'title' => (string) config('app.name', 'Laravel CRM API'),
                'version' => '1.0.0',
            ],
            'paths' => $paths,
        ];

        $outputPath = base_path((string) $this->option('output'));
        @mkdir(dirname($outputPath), 0755, true);
        file_put_contents($outputPath, json_encode($spec, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));

        $this->info('Exported ' . count($paths) . ' paths to ' . $outputPath);
        return self::SUCCESS;
    }

    private function buildOperationId(LaravelRoute $route, string $method, string $uri): string
    {
        $base = $route->getName() ?: ($method . '_' . $uri);
        $clean = preg_replace('/[^a-zA-Z0-9]+/', '_', strtolower($base)) ?? 'action';
        return trim($clean, '_');
    }

    /**
     * @return list<array<string, mixed>>
     */
    private function extractPathParameters(string $uri): array
    {
        preg_match_all('/\{([a-zA-Z0-9_]+)\??\}/', $uri, $matches);
        $params = [];
        foreach ($matches[1] ?? [] as $paramName) {
            $params[] = [
                'name' => $paramName,
                'in' => 'path',
                'required' => true,
                'schema' => ['type' => 'string'],
            ];
        }
        return $params;
    }

    /**
     * @return array<string, mixed>|null
     */
    private function extractFormRequestSchema(LaravelRoute $route, string $method): ?array
    {
        if (!in_array($method, ['post', 'put', 'patch'], true)) {
            return null;
        }
        $action = $route->getActionName();
        if (!str_contains($action, '@')) {
            return null;
        }
        [$controller, $methodName] = explode('@', $action, 2);
        if (!class_exists($controller) || !method_exists($controller, $methodName)) {
            return null;
        }

        $reflection = new ReflectionMethod($controller, $methodName);
        foreach ($reflection->getParameters() as $param) {
            $type = $param->getType();
            if (!$type instanceof ReflectionNamedType || $type->isBuiltin()) {
                continue;
            }
            $className = $type->getName();
            if (!is_subclass_of($className, FormRequest::class)) {
                continue;
            }
            try {
                /** @var FormRequest $instance */
                $instance = new $className();
                $rules = method_exists($instance, 'rules') ? $instance->rules() : [];
                return $this->rulesToOpenApiRequestBody($rules);
            } catch (\Throwable) {
                return null;
            }
        }
        return null;
    }

    /**
     * @param array<string, mixed> $rules
     * @return array<string, mixed>
     */
    private function rulesToOpenApiRequestBody(array $rules): array
    {
        $properties = [];
        $required = [];

        foreach ($rules as $field => $ruleDef) {
            if (str_contains((string) $field, '.')) {
                continue;
            }
            $parts = is_string($ruleDef) ? explode('|', $ruleDef) : (is_array($ruleDef) ? $ruleDef : []);
            $flat = array_map(static fn ($r) => is_string($r) ? strtolower($r) : '', $parts);

            $schema = ['type' => 'string'];
            if (in_array('integer', $flat, true)) {
                $schema['type'] = 'integer';
            } elseif (in_array('numeric', $flat, true)) {
                $schema['type'] = 'number';
            } elseif (in_array('boolean', $flat, true)) {
                $schema['type'] = 'boolean';
            } elseif (in_array('date', $flat, true)) {
                $schema['format'] = 'date';
            }

            foreach ($flat as $token) {
                if (str_starts_with($token, 'in:')) {
                    $schema['enum'] = array_values(array_filter(explode(',', substr($token, 3))));
                }
            }

            if (in_array('required', $flat, true)) {
                $required[] = (string) $field;
            }
            $properties[(string) $field] = $schema;
        }

        return [
            'required' => true,
            'content' => [
                'application/json' => [
                    'schema' => array_filter([
                        'type' => 'object',
                        'properties' => $properties,
                        'required' => $required !== [] ? $required : null,
                    ], static fn ($v) => $v !== null),
                ],
            ],
        ];
    }
}
