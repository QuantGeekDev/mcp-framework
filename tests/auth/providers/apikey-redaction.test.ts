import { jest } from '@jest/globals';
import { APIKeyAuthProvider } from '../../../src/auth/providers/apikey.js';
import { logger } from '../../../src/core/Logger.js';

function fakeRequest(headers: Record<string, string>) {
  return {
    headers,
    url: '/mcp',
    socket: { remoteAddress: '127.0.0.1' },
  } as never;
}

describe('APIKeyAuthProvider credential handling', () => {
  it('never logs the presented API key or Authorization header', async () => {
    const debug = jest.spyOn(logger, 'debug').mockImplementation(() => {});
    try {
      const provider = new APIKeyAuthProvider({ keys: ['s3cret-key'] });
      await expect(
        provider.authenticate(fakeRequest({ 'x-api-key': 's3cret-key' }))
      ).resolves.toBe(true);
      await expect(
        provider.authenticate(
          fakeRequest({ authorization: 'Bearer s3cret-key' })
        )
      ).resolves.toBe(true);
      const logged = debug.mock.calls.flat().join('\n');
      expect(logged).not.toContain('s3cret-key');
    } finally {
      debug.mockRestore();
    }
  });

  it('rejects a wrong key of a different length', async () => {
    const provider = new APIKeyAuthProvider({ keys: ['s3cret-key'] });
    await expect(
      provider.authenticate(fakeRequest({ 'x-api-key': 'nope' }))
    ).resolves.toBe(false);
  });
});
