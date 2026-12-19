import { describe, it, expect, jest, afterEach } from '@jest/globals';
import { IncomingMessage } from 'node:http';
import { Socket } from 'node:net';
import { APIKeyAuthProvider } from '../../../src/auth/providers/apikey.js';
import { logger } from '../../../src/core/Logger.js';

const SECRET = 'sk-live-super-secret-value';
const BEARER = 'bearer-secret-token-value';
const COOKIE = 'session=cookie-secret-value';

const createMockRequest = (headers: Record<string, string>, url = '/test'): IncomingMessage => {
  const socket = new Socket();
  Object.defineProperty(socket, 'remoteAddress', { value: '127.0.0.1' });
  const req = new IncomingMessage(socket);
  req.headers = headers;
  req.url = url;
  return req;
};

describe('APIKeyAuthProvider log redaction (#202)', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('does not log credential header values', async () => {
    const debug = jest.spyOn(logger, 'debug').mockImplementation(() => {});
    const provider = new APIKeyAuthProvider({ keys: [SECRET] });

    const result = await provider.authenticate(
      createMockRequest({
        'x-api-key': SECRET,
        authorization: `Bearer ${BEARER}`,
        cookie: COOKIE,
        'x-custom-token': 'custom-secret',
        'content-type': 'application/json',
      }),
    );

    expect(result).toBe(true);
    const logged = debug.mock.calls.map((c) => String(c[0])).join('\n');
    expect(logged).not.toContain(SECRET);
    expect(logged).not.toContain(BEARER);
    expect(logged).not.toContain(COOKIE);
    expect(logged).not.toContain('custom-secret');
  });

  it('does not log the configured custom header value', async () => {
    const debug = jest.spyOn(logger, 'debug').mockImplementation(() => {});
    const provider = new APIKeyAuthProvider({ keys: [SECRET], headerName: 'X-My-Auth' });

    await provider.authenticate(createMockRequest({ 'x-my-auth': SECRET }));

    const logged = debug.mock.calls.map((c) => String(c[0])).join('\n');
    expect(logged).not.toContain(SECRET);
  });

  it('does not log query-parameter keys', async () => {
    const debug = jest.spyOn(logger, 'debug').mockImplementation(() => {});
    const provider = new APIKeyAuthProvider({ keys: [SECRET] });

    const result = await provider.authenticate(
      createMockRequest({ host: 'localhost' }, `/sse?api_key=${SECRET}`),
    );

    expect(result).toBe(true);
    const logged = debug.mock.calls.map((c) => String(c[0])).join('\n');
    expect(logged).not.toContain(SECRET);
  });
});
