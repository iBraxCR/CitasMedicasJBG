<?php

declare(strict_types=1);

namespace App\controllers;

use GuzzleHttp\Exception\ConnectException;
use GuzzleHttp\Exception\RequestException;
use Psr\Http\Message\ResponseInterface as Response;
use Psr\Http\Message\ServerRequestInterface as Request;

/** Utilidades comunes de los controladores que consumen la capa de datos. */
trait ApiResponses
{
    /**
     * Ejecuta una llamada a Data y traduce los fallos de conexión a 502,
     * igual que el resto de controladores.
     */
    private function callData(Response $response, callable $call): Response
    {
        try {
            return $call();
        } catch (ConnectException) {
            return $this->json($response, ['error' => 'El servicio de datos no está disponible.'], 502);
        } catch (RequestException) {
            return $this->json($response, ['error' => 'No se pudo consultar el servicio de datos.'], 502);
        }
    }

    /** Lee el cuerpo como objeto JSON; devuelve null si no es un objeto válido. */
    private function readJson(Request $request): ?array
    {
        $request->getBody()->rewind();
        $data = json_decode((string) $request->getBody(), true);
        return is_array($data) ? $data : null;
    }

    private function invalidBody(Response $response): Response
    {
        return $this->json($response, ['errors' => ['body' => 'Debe enviar un objeto JSON válido.']], 422);
    }

    private function proxy(Response $response, Response $upstream): Response
    {
        $response->getBody()->write((string) $upstream->getBody());
        return $response
            ->withHeader('Content-Type', $upstream->getHeaderLine('Content-Type') ?: 'application/json; charset=utf-8')
            ->withStatus($upstream->getStatusCode());
    }

    private function json(Response $response, array $payload, int $status): Response
    {
        $response->getBody()->write(json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR));
        return $response
            ->withHeader('Content-Type', 'application/json; charset=utf-8')
            ->withStatus($status);
    }
}
