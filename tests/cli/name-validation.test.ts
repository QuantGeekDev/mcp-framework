import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { mkdtempSync, rmSync, existsSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';

import { createProject } from '../../src/cli/project/create.js';
import { addTool } from '../../src/cli/project/add-tool.js';
import { addPrompt } from '../../src/cli/project/add-prompt.js';
import { addResource } from '../../src/cli/project/add-resource.js';
import { addApp } from '../../src/cli/project/add-app.js';
import {
  isValidComponentName,
  isValidProjectName,
} from '../../src/cli/utils/string-utils.js';

describe('CLI name validation', () => {
  let tempDir: string;
  const originalCwd = process.cwd();
  const originalExit = process.exit;

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'mcp-name-test-'));
    process.chdir(tempDir);
  });

  afterEach(() => {
    process.chdir(originalCwd);
    process.exit = originalExit;
    rmSync(tempDir, { recursive: true, force: true });
  });

  it('accepts ordinary names and rejects traversal, separators and quotes', () => {
    expect(isValidProjectName('my-server2')).toBe(true);
    expect(isValidProjectName('2-server')).toBe(true);
    expect(isValidComponentName('my-tool2')).toBe(true);
    for (const bad of ['../evil', 'a/b', 'a\\b', 'a"b', "a'b", 'a`b', '-a', 'a-', 'a--b', 'Abc', 'a_b', '']) {
      expect(isValidProjectName(bad)).toBe(false);
      expect(isValidComponentName(bad)).toBe(false);
    }
    // A leading digit would generate an invalid class name.
    expect(isValidComponentName('2-tool')).toBe(false);
  });

  it('create refuses a traversing project name without writing outside cwd', async () => {
    process.exit = ((code?: number) => {
      throw new Error(`process.exit ${code}`);
    }) as never;
    await expect(createProject('../evil', { install: false })).rejects.toThrow('process.exit 1');
    expect(existsSync(join(tempDir, '..', 'evil'))).toBe(false);
    expect(existsSync(join(tempDir, 'evil'))).toBe(false);
  });

  it('add commands refuse traversing component names before project checks', async () => {
    await expect(addTool('../../evil')).rejects.toThrow(/Tool name can only/);
    await expect(addPrompt('../../evil')).rejects.toThrow(/Prompt name can only/);
    await expect(addResource('../../evil')).rejects.toThrow(/Resource name can only/);
    await expect(addApp('../../evil')).rejects.toThrow(/App name can only/);
    await expect(addTool('2-tool')).rejects.toThrow(/must start with a letter/);
    expect(existsSync(join(tempDir, 'src'))).toBe(false);
  });
});
