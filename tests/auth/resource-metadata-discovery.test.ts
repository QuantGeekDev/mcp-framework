import { describe, it, expect, afterEach } from '@jest/globals';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { HttpStreamTransport } from '../../src/transports/http/server.js';
import { SSEServerTransport } from '../../src/transports/sse/server.js';
import { MCPServer } from '../../src/core/MCPServer.js';
import { OAuthAuthProvider } from '../../src/auth/providers/oauth.js';
import {
  getResourceMetadataUrl,
  getResourceMetadataUrlForHost,
  isProtectedResourceMetadataPath,
} from '../../src/transports/utils/oauth-metadata.js';
import EchoTool from '../fixtures/serverless-tools/EchoTool.js';

const WELL_KNOWN = '/.well-known/oauth-protected-resource';
const ELSEWHERE = 'https://mcp.example.com';

const INITIALIZE = {
  jsonrpc: '2.0',
  id: 1,
  method: 'initialize',
  params: {
    protocolVersion: '2025-06-18',
    capabilities: {},
    clientInfo: { name: 'discovery-test', version: '1.0.0' },
  },
};

function createProvider(resource: string): OAuthAuthProvider {
  return new OAuthAuthProvider({
    authorizationServers: ['https://auth.example.com'],
    resource,
    validation: {
      type: 'jwt',
      jwksUri: 'https://auth.example.com/.well-known/jwks.json',
      audience: resource,
      issuer: 'https://auth.example.com',
    },
  });
}

function randomPort(): number {
  return 20000 + Math.floor(Math.random() * 10000);
}

function resourceMetadataParam(challenge: string | null): string | undefined {
  return /resource_metadata="([^"]+)"/.exec(challenge ?? '')?.[1];
}

function postWithoutToken(url: string, headers: Record<string, string> = {}): Promise<Response> {
  return fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      ...headers,
    },
    body: JSON.stringify(INITIALIZE),
  });
}

describe('Protected Resource Metadata discovery', () => {
  describe('helpers', () => {
    it('puts the well-known segment between the host and the path (RFC 9728 section 3.1)', () => {
      expect(getResourceMetadataUrl('https://mcp.example.com/mcp')).toBe(
        `https://mcp.example.com${WELL_KNOWN}/mcp`
      );
      expect(getResourceMetadataUrl('https://mcp.example.com')).toBe(
        `https://mcp.example.com${WELL_KNOWN}`
      );
    });

    it('gives no URL for a resource that is not an http(s) URL', () => {
      expect(getResourceMetadataUrl('api://mcp-server')).toBeUndefined();
      expect(getResourceMetadataUrl('YOUR_APP_CLIENT_ID')).toBeUndefined();
    });

    it('advertises the URL when the resource is on the host the client used', () => {
      expect(getResourceMetadataUrlForHost('https://mcp.example.com/mcp', 'mcp.example.com')).toBe(
        `https://mcp.example.com${WELL_KNOWN}/mcp`
      );
      expect(
        getResourceMetadataUrlForHost('https://mcp.example.com/mcp', 'mcp.example.com:443')
      ).toBe(`https://mcp.example.com${WELL_KNOWN}/mcp`);
      expect(getResourceMetadataUrlForHost('http://localhost:8080/mcp', 'localhost:8080')).toBe(
        `http://localhost:8080${WELL_KNOWN}/mcp`
      );
    });

    it('advertises nothing when the host differs, is missing or is malformed', () => {
      const resource = 'https://mcp.example.com/mcp';

      expect(getResourceMetadataUrlForHost(resource, 'internal-upstream:8080')).toBeUndefined();
      expect(getResourceMetadataUrlForHost(resource, undefined)).toBeUndefined();
      expect(getResourceMetadataUrlForHost(resource, 'evil.example", error="x')).toBeUndefined();
      expect(getResourceMetadataUrlForHost('api://mcp-server', 'mcp-server')).toBeUndefined();
    });

    it('matches the root path, each protected path and the resource path', () => {
      expect(isProtectedResourceMetadataPath(WELL_KNOWN)).toBe(true);
      expect(isProtectedResourceMetadataPath(`${WELL_KNOWN}/mcp`, ['/mcp'])).toBe(true);
      expect(isProtectedResourceMetadataPath(`${WELL_KNOWN}/sse`, ['/sse', '/messages'])).toBe(
        true
      );
      expect(
        isProtectedResourceMetadataPath(`${WELL_KNOWN}/api/mcp`, ['/mcp'], `${ELSEWHERE}/api/mcp`)
      ).toBe(true);
    });

    it('does not match other paths', () => {
      expect(isProtectedResourceMetadataPath(`${WELL_KNOWN}/other`, ['/mcp'], ELSEWHERE)).toBe(
        false
      );
      expect(isProtectedResourceMetadataPath(`${WELL_KNOWN}/mcp`)).toBe(false);
      expect(isProtectedResourceMetadataPath(`${WELL_KNOWN}/`, ['/'])).toBe(false);
      expect(isProtectedResourceMetadataPath('/mcp', ['/mcp'])).toBe(false);
    });
  });

  describe('HttpStreamTransport', () => {
    let transport: HttpStreamTransport;
    let base: string;

    async function start(resourceFor: (base: string) => string): Promise<string> {
      const port = randomPort();
      base = `http://127.0.0.1:${port}`;
      const resource = resourceFor(base);
      transport = new HttpStreamTransport({
        port,
        endpoint: '/mcp',
        responseMode: 'batch',
        auth: { provider: createProvider(resource) },
      });
      await transport.start();
      return resource;
    }

    afterEach(async () => {
      if (transport?.isRunning()) {
        await transport.close();
      }
    });

    it('serves the metadata at the path-specific URL for the endpoint', async () => {
      await start(() => ELSEWHERE);

      const root = await fetch(`${base}${WELL_KNOWN}`);
      const specific = await fetch(`${base}${WELL_KNOWN}/mcp`);

      expect(specific.status).toBe(200);
      expect(specific.headers.get('content-type')).toBe('application/json');
      expect(await specific.json()).toEqual(await root.json());
    });

    it('answers 404 for other paths under the well-known prefix', async () => {
      await start(() => ELSEWHERE);

      const response = await fetch(`${base}${WELL_KNOWN}/other`);

      expect(response.status).toBe(404);
    });

    it('points resource_metadata in the 401 challenge at a URL that answers', async () => {
      const resource = await start((origin) => `${origin}/mcp`);

      const unauthorized = await postWithoutToken(`${base}/mcp`);
      const metadataUrl = resourceMetadataParam(unauthorized.headers.get('www-authenticate'));

      expect(unauthorized.status).toBe(401);
      expect(metadataUrl).toBe(`${base}${WELL_KNOWN}/mcp`);

      const metadata = await fetch(metadataUrl!);
      expect(metadata.status).toBe(200);
      expect((await metadata.json()).resource).toBe(resource);
    });

    it('serves and advertises the path of a resource behind a path prefix', async () => {
      await start((origin) => `${origin}/api/mcp`);

      const unauthorized = await postWithoutToken(`${base}/mcp`);
      const metadataUrl = resourceMetadataParam(unauthorized.headers.get('www-authenticate'));

      expect(metadataUrl).toBe(`${base}${WELL_KNOWN}/api/mcp`);
      expect((await fetch(metadataUrl!)).status).toBe(200);
    });

    it('keeps the existing challenge parameters', async () => {
      const resource = await start((origin) => `${origin}/mcp`);

      const challenge = (await postWithoutToken(`${base}/mcp`)).headers.get('www-authenticate');

      expect(challenge).toContain('Bearer realm="MCP Server"');
      expect(challenge).toContain(`resource="${resource}"`);
      expect(challenge).toContain('error="invalid_token"');
      expect(challenge).toContain('error_description="Missing or invalid authentication token"');
    });

    it('leaves resource_metadata out when the resource is on another host', async () => {
      await start(() => ELSEWHERE);

      const unauthorized = await postWithoutToken(`${base}/mcp`);

      expect(unauthorized.status).toBe(401);
      expect(unauthorized.headers.get('www-authenticate')).toBe(
        `Bearer realm="MCP Server", resource="${ELSEWHERE}", error="invalid_token", error_description="Missing or invalid authentication token"`
      );
    });

    it('does not let forwarded headers change the advertised URL', async () => {
      await start((origin) => `${origin}/mcp`);

      const unauthorized = await postWithoutToken(`${base}/mcp`, {
        'X-Forwarded-Host': 'evil.example',
        'X-Forwarded-Proto': 'https',
      });

      expect(resourceMetadataParam(unauthorized.headers.get('www-authenticate'))).toBe(
        `${base}${WELL_KNOWN}/mcp`
      );
    });
  });

  describe('SSEServerTransport', () => {
    let transport: SSEServerTransport;
    let base: string;

    async function start(): Promise<void> {
      const port = randomPort();
      base = `http://127.0.0.1:${port}`;
      transport = new SSEServerTransport({
        port,
        endpoint: '/sse',
        messageEndpoint: '/messages',
        auth: { provider: createProvider(base), endpoints: { sse: true, messages: true } },
      });
      transport.setServerFactory(
        () => new Server({ name: 'test-server', version: '0.0.1' }, { capabilities: {} })
      );
      await transport.start();
    }

    afterEach(async () => {
      if (transport?.isRunning()) {
        await transport.close();
      }
    });

    it('points the SSE and message challenges at a URL that answers', async () => {
      await start();

      const sse = await fetch(`${base}/sse`);
      const message = await postWithoutToken(`${base}/messages?sessionId=none`);

      for (const unauthorized of [sse, message]) {
        const metadataUrl = resourceMetadataParam(unauthorized.headers.get('www-authenticate'));

        expect(unauthorized.status).toBe(401);
        expect(metadataUrl).toBe(`${base}${WELL_KNOWN}`);
        expect((await fetch(metadataUrl!)).status).toBe(200);
      }
    });

    it('serves the metadata at the path-specific URL for both endpoints', async () => {
      await start();

      expect((await fetch(`${base}${WELL_KNOWN}/sse`)).status).toBe(200);
      expect((await fetch(`${base}${WELL_KNOWN}/messages`)).status).toBe(200);
      expect((await fetch(`${base}${WELL_KNOWN}/other`)).status).toBe(404);
    });
  });

  describe('MCPServer.handleRequest', () => {
    function createServer(resource?: string): MCPServer {
      const server = new MCPServer({
        name: 'discovery-serverless',
        version: '1.0.0',
        basePath: '/tmp/nonexistent-discovery-12345',
        ...(resource ? { auth: { provider: createProvider(resource) } } : {}),
      });
      server.addTool(EchoTool);
      return server;
    }

    function initializeRequest(): Request {
      return new Request('https://lambda.local/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(INITIALIZE),
      });
    }

    it('serves the metadata at the path-specific URL', async () => {
      const server = createServer('https://lambda.local/mcp');

      const response = await server.handleRequest(
        new Request(`https://lambda.local${WELL_KNOWN}/mcp`, { method: 'GET' })
      );

      expect(response.status).toBe(200);
      expect((await response.json()).resource).toBe('https://lambda.local/mcp');
    });

    it('points resource_metadata in the 401 challenge at the path-specific URL', async () => {
      const server = createServer('https://lambda.local/mcp');

      const response = await server.handleRequest(initializeRequest());

      expect(response.status).toBe(401);
      expect(resourceMetadataParam(response.headers.get('www-authenticate'))).toBe(
        `https://lambda.local${WELL_KNOWN}/mcp`
      );
    });

    it('leaves resource_metadata out when the resource is on another host', async () => {
      const server = createServer(ELSEWHERE);

      const response = await server.handleRequest(initializeRequest());

      expect(response.status).toBe(401);
      expect(resourceMetadataParam(response.headers.get('www-authenticate'))).toBeUndefined();
    });

    it('still answers 404 at the path-specific URL when OAuth is not configured', async () => {
      const server = createServer();

      const response = await server.handleRequest(
        new Request(`https://lambda.local${WELL_KNOWN}/mcp`, { method: 'GET' })
      );

      expect(response.status).toBe(404);
    });
  });
});
