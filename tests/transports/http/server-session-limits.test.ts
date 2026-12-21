import { describe, it, expect, afterEach } from '@jest/globals';
import { HttpStreamTransport } from '../../../src/transports/http/server.js';
import http from 'node:http';

/**
 * Regression tests for #203: `session.maxConcurrentSessions` and
 * `session.sessionTimeout` were advertised in SessionConfig (with defaults)
 * but never read by HttpStreamTransport, so sessions accumulated without
 * bound and idle sessions were never reclaimed.
 */
describe('HttpStreamTransport — session limits (#203)', () => {
  let transport: HttpStreamTransport | undefined;
  let openRequests: http.ClientRequest[] = [];

  const initializeBody = {
    jsonrpc: '2.0',
    method: 'initialize',
    params: {
      protocolVersion: '2024-11-05',
      capabilities: {},
      clientInfo: { name: 'test-client', version: '1.0.0' },
    },
    id: 1,
  };

  afterEach(async () => {
    for (const req of openRequests) req.destroy();
    openRequests = [];
    if (transport?.isRunning()) await transport.close();
    transport = undefined;
  });

  function wait(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function sessionCount(): number {
    return Object.keys((transport as any)._transports).length;
  }

  async function waitForSessionCount(expected: number, timeoutMs = 3000): Promise<void> {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      if (sessionCount() === expected) return;
      await wait(20);
    }
    throw new Error(`Timed out waiting for ${expected} session(s); have ${sessionCount()}`);
  }

  function post(port: number, body: any): Promise<{ statusCode: number; body: string }> {
    return new Promise((resolve, reject) => {
      const bodyStr = JSON.stringify(body);
      const req = http.request(
        {
          hostname: '127.0.0.1',
          port,
          path: '/mcp',
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json, text/event-stream',
            'Content-Length': Buffer.byteLength(bodyStr),
          },
        },
        (res) => {
          let data = '';
          res.on('data', (chunk) => (data += chunk));
          res.on('end', () => resolve({ statusCode: res.statusCode!, body: data }));
        },
      );
      req.on('error', reject);
      openRequests.push(req);
      req.write(bodyStr);
      req.end();
    });
  }

  /** Fire-and-forget initialize: the stream response stays open without an MCP server. */
  function fireInitialize(port: number): void {
    post(port, initializeBody).catch(() => {});
  }

  it('rejects initialize requests beyond maxConcurrentSessions with 503', async () => {
    const port = 4100 + Math.floor(Math.random() * 800);
    transport = new HttpStreamTransport({
      port,
      host: '127.0.0.1',
      endpoint: '/mcp',
      responseMode: 'stream',
      session: { maxConcurrentSessions: 2, sessionTimeout: 60_000 },
    });
    await transport.start();

    fireInitialize(port);
    fireInitialize(port);
    await waitForSessionCount(2);

    const rejected = await post(port, initializeBody);
    expect(rejected.statusCode).toBe(503);
    expect(sessionCount()).toBe(2);
  });

  it('reclaims idle sessions after sessionTimeout', async () => {
    const port = 4100 + Math.floor(Math.random() * 800);
    transport = new HttpStreamTransport({
      port,
      host: '127.0.0.1',
      endpoint: '/mcp',
      responseMode: 'stream',
      session: { maxConcurrentSessions: 10, sessionTimeout: 150 },
    });
    await transport.start();

    fireInitialize(port);
    await waitForSessionCount(1);
    await waitForSessionCount(0);
  });
});
