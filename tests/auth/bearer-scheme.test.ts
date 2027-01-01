import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { IncomingMessage, ServerResponse } from 'node:http';
import { Socket } from 'node:net';
import jwt from 'jsonwebtoken';
import { OAuthAuthProvider } from '../../src/auth/providers/oauth.js';
import { JWTAuthProvider } from '../../src/auth/providers/jwt.js';
import { APIKeyAuthProvider } from '../../src/auth/providers/apikey.js';
import { handleAuthentication } from '../../src/transports/utils/auth-handler.js';
import { MockAuthServer } from '../fixtures/mock-auth-server.js';

// RFC 9110 section 11.1: the authentication scheme is case-insensitive.
const SCHEMES = ['Bearer', 'bearer', 'BEARER', 'bEaReR'];

function requestWith(authorization: string): IncomingMessage {
  const req = new IncomingMessage(new Socket());
  req.headers = { authorization, host: 'localhost' };
  req.url = '/mcp';
  return req;
}

describe('Bearer scheme in any case', () => {
  describe('OAuthAuthProvider', () => {
    let mockServer: MockAuthServer;
    let provider: OAuthAuthProvider;

    beforeAll(async () => {
      mockServer = new MockAuthServer({ port: 9117 });
      await mockServer.start();
      provider = new OAuthAuthProvider({
        authorizationServers: [mockServer.getIssuer()],
        resource: mockServer.getAudience(),
        validation: {
          type: 'jwt',
          jwksUri: mockServer.getJWKSUri(),
          audience: mockServer.getAudience(),
          issuer: mockServer.getIssuer(),
        },
      });
    });

    afterAll(async () => {
      await mockServer.stop();
    });

    it.each(SCHEMES)('accepts a valid token sent as "%s <token>"', async (scheme) => {
      const result = await provider.authenticate(
        requestWith(`${scheme} ${mockServer.generateToken()}`)
      );
      expect(result).not.toBe(false);
    });

    it.each(SCHEMES)('still rejects an expired token sent as "%s <token>"', async (scheme) => {
      const result = await provider.authenticate(
        requestWith(`${scheme} ${mockServer.generateExpiredToken()}`)
      );
      expect(result).toBe(false);
    });

    it('still rejects other schemes', async () => {
      const result = await provider.authenticate(
        requestWith(`Basic ${mockServer.generateToken()}`)
      );
      expect(result).toBe(false);
    });
  });

  describe('JWTAuthProvider', () => {
    const secret = 'test-secret';
    const provider = new JWTAuthProvider({ secret });
    const token = jwt.sign({ sub: 'user-1' }, secret, { algorithm: 'HS256', expiresIn: 60 });

    it.each(SCHEMES)('accepts a valid token sent as "%s <token>"', async (scheme) => {
      const result = await provider.authenticate(requestWith(`${scheme} ${token}`));
      expect(result).not.toBe(false);
    });

    it('still rejects a token signed with another secret', async () => {
      const forged = jwt.sign({ sub: 'user-1' }, 'other-secret', { algorithm: 'HS256' });
      expect(await provider.authenticate(requestWith(`bearer ${forged}`))).toBe(false);
    });

    it('still rejects other schemes', async () => {
      expect(await provider.authenticate(requestWith(`Basic ${token}`))).toBe(false);
    });
  });

  describe('APIKeyAuthProvider fallback', () => {
    const provider = new APIKeyAuthProvider({ keys: ['valid-key'] });

    it.each(SCHEMES)('accepts the key sent as "%s <key>"', async (scheme) => {
      expect(await provider.authenticate(requestWith(`${scheme} valid-key`))).not.toBe(false);
    });

    it.each(SCHEMES)('lets "%s <key>" through the transport auth handler', async (scheme) => {
      const req = requestWith(`${scheme} valid-key`);
      const res = new ServerResponse(req);
      const result = await handleAuthentication(req, res, { provider }, 'test');
      expect(result).not.toBeNull();
    });

    it('still rejects a wrong key', async () => {
      expect(await provider.authenticate(requestWith('bearer wrong-key'))).toBe(false);
    });
  });
});
