import { describe, it, expect } from '@jest/globals';

describe('Logger signal handling', () => {
  it('does not install SIGINT/SIGTERM handlers that swallow termination', async () => {
    const before = {
      sigint: process.listenerCount('SIGINT'),
      sigterm: process.listenerCount('SIGTERM'),
    };
    await import('../../src/core/Logger.js');
    expect(process.listenerCount('SIGINT')).toBe(before.sigint);
    expect(process.listenerCount('SIGTERM')).toBe(before.sigterm);
  });
});
