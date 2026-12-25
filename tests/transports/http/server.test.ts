import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { HttpStreamTransport } from '../../../src/transports/http/server.js';
import { JSONRPCMessage } from '@modelcontextprotocol/sdk/types.js';

describe('HttpStreamTransport', () => {
  let transport: HttpStreamTransport;

  beforeEach(() => {
    // Use a random port for testing
    const mockPort = 3000 + Math.floor(Math.random() * 1000);

    transport = new HttpStreamTransport({
      port: mockPort,
      endpoint: '/mcp',
      responseMode: 'stream',
    });
  });

  afterEach(async () => {
    if (transport.isRunning()) {
      await transport.close();
    }
  });

  describe('Constructor', () => {
    it('should initialize with default configuration', () => {
      const defaultTransport = new HttpStreamTransport();
      expect(defaultTransport).toBeDefined();
      expect(defaultTransport.type).toBe('http-stream');
    });

    it('should initialize with custom configuration', () => {
      const customTransport = new HttpStreamTransport({
        port: 9999,
        endpoint: '/custom-mcp',
        responseMode: 'batch',
      });

      expect(customTransport).toBeDefined();
      expect(customTransport.type).toBe('http-stream');
    });
  });

  describe('Transport Management', () => {
    it('should start and stop successfully', async () => {
      expect(transport.isRunning()).toBe(false);

      await transport.start();
      expect(transport.isRunning()).toBe(true);

      await transport.close();
      expect(transport.isRunning()).toBe(false);
    });

    it('should handle multiple start/stop cycles', async () => {
      // First cycle
      await transport.start();
      expect(transport.isRunning()).toBe(true);
      await transport.close();
      expect(transport.isRunning()).toBe(false);

      // Second cycle
      await transport.start();
      expect(transport.isRunning()).toBe(true);
      await transport.close();
      expect(transport.isRunning()).toBe(false);
    });

    it('should not throw when closing a non-running transport', async () => {
      expect(transport.isRunning()).toBe(false);
      await expect(transport.close()).resolves.toBeUndefined();
    });

    it('should throw when trying to start an already running transport', async () => {
      await transport.start();
      expect(transport.isRunning()).toBe(true);

      await expect(transport.start()).rejects.toThrow('HttpStreamTransport already started');
    });
  });

  describe('Message Broadcasting', () => {
    it('should handle empty session list gracefully', async () => {
      const testMessage: JSONRPCMessage = {
        jsonrpc: '2.0',
        method: 'test',
      };

      // Should not throw when no sessions exist
      await expect(transport.send(testMessage)).resolves.toBeUndefined();
    });

    it('should handle message sending without active server', async () => {
      const testMessage: JSONRPCMessage = {
        jsonrpc: '2.0',
        method: 'notification',
        params: { data: 'test' },
      };

      // Should handle gracefully when transport not started
      await expect(transport.send(testMessage)).resolves.toBeUndefined();
    });
  });

  describe('Configuration Validation', () => {
    it('should handle different response modes', () => {
      const streamTransport = new HttpStreamTransport({
        responseMode: 'stream',
      });
      expect(streamTransport).toBeDefined();

      const batchTransport = new HttpStreamTransport({
        responseMode: 'batch',
      });
      expect(batchTransport).toBeDefined();
    });
  });

  describe('Multi-Client Architecture', () => {
    it('should initialize transport maps correctly', () => {
      const transport = new HttpStreamTransport();

      // Transport should be created successfully
      expect(transport).toBeDefined();
      expect(transport.type).toBe('http-stream');

      // Should start in non-running state
      expect(transport.isRunning()).toBe(false);
    });

    it('should handle server lifecycle correctly', async () => {
      // Start and verify state
      await transport.start();
      expect(transport.isRunning()).toBe(true);

      // Stop and verify cleanup
      await transport.close();
      expect(transport.isRunning()).toBe(false);
    });
  });

  describe('Error Handling', () => {
    it('should handle port conflicts gracefully', async () => {
      const port = 3000 + Math.floor(Math.random() * 1000);

      const transport1 = new HttpStreamTransport({ port });
      const transport2 = new HttpStreamTransport({ port });

      try {
        await transport1.start();
        expect(transport1.isRunning()).toBe(true);

        // Second transport should fail to start on same port
        await expect(transport2.start()).rejects.toThrow();
      } finally {
        await transport1.close();
        await transport2.close();
      }
    });

    it('should handle configuration errors gracefully', () => {
      // Invalid configurations should still create transport objects
      // but may fail during start()
      const invalidTransport = new HttpStreamTransport({
        port: -1, // Invalid port
      });

      expect(invalidTransport).toBeDefined();
      expect(invalidTransport.type).toBe('http-stream');
    });
  });

  describe('Unified Transport Architecture', () => {
    it('should use standard MCP protocol flow like other transports', () => {
      // HTTP transport now uses the same unified architecture as SSE and stdio
      expect(transport).toBeDefined();
      expect(transport.type).toBe('http-stream');

      // Should have standard transport interface methods
      expect(typeof transport.send).toBe('function');
      expect(typeof transport.close).toBe('function');
      expect(typeof transport.start).toBe('function');
      expect(typeof transport.isRunning).toBe('function');
    });

    it('should support message handling through onmessage handler', () => {
      // HTTP transport now uses standard onmessage handler like other transports
      let messageReceived: JSONRPCMessage | undefined;

      // Setting onmessage should not throw
      expect(() => {
        transport.onmessage = async (message: JSONRPCMessage) => {
          messageReceived = message;
        };
      }).not.toThrow();

      // Verify the transport has the onmessage property in its interface
      expect('onmessage' in transport).toBe(true);
    });
  });
});

describe('HttpStreamTransport request body decoding', () => {
  it('does not corrupt multi-byte UTF-8 split across chunks', async () => {
    const { EventEmitter } = await import('node:events');
    const transport = new HttpStreamTransport({ port: 0 });
    const payload = JSON.stringify({ jsonrpc: '2.0', method: 'tools/call', params: { text: 'héllo→世界' } });
    const bytes = Buffer.from(payload, 'utf8');
    // Split inside the 3-byte '→' sequence.
    const splitAt = bytes.indexOf(Buffer.from('→', 'utf8')) + 1;
    const req: any = new EventEmitter();
    const promise = (transport as any).readRequestBody(req);
    req.emit('data', bytes.subarray(0, splitAt));
    req.emit('data', bytes.subarray(splitAt));
    req.emit('end');
    await expect(promise).resolves.toEqual(JSON.parse(payload));
  });
});

describe('HttpStreamTransport request body limits and strict UTF-8', () => {
  async function readBody(config: any, chunks: Buffer[]): Promise<any> {
    const { EventEmitter } = await import('node:events');
    const transport = new HttpStreamTransport({ port: 0, ...config });
    const req: any = new EventEmitter();
    req.destroy = () => {};
    const promise = (transport as any).readRequestBody(req);
    for (const chunk of chunks) req.emit('data', chunk);
    req.emit('end');
    return promise;
  }

  it('rejects invalid UTF-8 instead of silently replacing it', async () => {
    const body = Buffer.concat([
      Buffer.from('{"jsonrpc":"2.0","params":{"text":"'),
      Buffer.from([0xff, 0xfe]),
      Buffer.from('"}}'),
    ]);
    await expect(readBody({}, [body])).rejects.toThrow();
  });

  it('accepts a UTF-8 BOM before the JSON body', async () => {
    const body = Buffer.concat([
      Buffer.from([0xef, 0xbb, 0xbf]),
      Buffer.from('{"jsonrpc":"2.0","id":1}'),
    ]);
    await expect(readBody({}, [body])).resolves.toEqual({ jsonrpc: '2.0', id: 1 });
  });

  it('enforces a string maxMessageSize as documented ("1kb")', async () => {
    const body = Buffer.from(JSON.stringify({ data: 'x'.repeat(2048) }));
    await expect(readBody({ maxMessageSize: '1kb' }, [body])).rejects.toThrow(
      /exceeds maximum size/
    );
  });

  it('falls back to the default cap for a NaN maxMessageSize', async () => {
    const body = Buffer.from(JSON.stringify({ data: 'x'.repeat(4 * 1024 * 1024) }));
    await expect(readBody({ maxMessageSize: NaN }, [body])).rejects.toThrow(
      /exceeds maximum size/
    );
  });
});
