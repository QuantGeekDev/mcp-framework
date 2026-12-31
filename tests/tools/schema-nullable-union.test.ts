import { describe, it, expect } from '@jest/globals';
import { z } from 'zod';
import { MCPTool } from '../../src/tools/BaseTool.js';

class SchemaTool extends MCPTool {
  name = 'schema_tool';
  description = 'Schema generation';
  schema = z.object({
    nickname: z.string().nullable().describe('Nickname or null'),
    maybeCount: z.number().nullable().optional().describe('Optional count or null'),
    mode: z.union([z.literal('fast'), z.literal('slow')]).describe('Mode'),
    target: z
      .union([
        z.string().describe('Name'),
        z.object({ id: z.number().describe('Id') }).describe('By id'),
      ])
      .describe('Target'),
    kind: z.literal('fixed').describe('Kind'),
    event: z
      .discriminatedUnion('kind', [
        z.object({ kind: z.literal('a').describe('Kind') }).describe('A'),
        z
          .object({ kind: z.literal('b').describe('Kind'), n: z.number().describe('N') })
          .describe('B'),
      ])
      .describe('Event'),
  });
  async execute(input: any) {
    return input;
  }
}

describe('nullable and union JSON Schema generation', () => {
  it('keeps nullable fields required and admits null', () => {
    const schema: any = new SchemaTool().inputSchema;
    expect(schema.required).toEqual(expect.arrayContaining(['nickname', 'mode', 'target', 'kind']));
    expect(schema.required).not.toContain('maybeCount');
    expect(schema.properties.nickname.type).toEqual(['string', 'null']);
    expect(schema.properties.maybeCount.type).toEqual(['number', 'null']);
  });

  it('emits anyOf for unions and const for literals instead of plain string', () => {
    const schema: any = new SchemaTool().inputSchema;
    expect(schema.properties.mode.anyOf).toEqual([
      { type: 'string', const: 'fast' },
      { type: 'string', const: 'slow' },
    ]);
    expect(schema.properties.mode.type).toBeUndefined();
    expect(schema.properties.target.anyOf[0]).toMatchObject({ type: 'string' });
    expect(schema.properties.target.anyOf[1]).toMatchObject({
      type: 'object',
      properties: { id: { type: 'number' } },
      required: ['id'],
    });
    expect(schema.properties.kind).toMatchObject({ type: 'string', const: 'fixed' });
    expect(schema.properties.event.anyOf).toHaveLength(2);
    expect(schema.properties.event.anyOf[1].required).toEqual(['kind', 'n']);
  });
});

class LegacySchemaTool extends MCPTool {
  name = 'legacy_schema_tool';
  description = 'Legacy schema generation';
  schema = {
    // The legacy description wins over any .describe() on the Zod type.
    nickname: {
      type: z.string().nullable().describe('Inner description'),
      description: 'Nickname or null',
    },
    mode: {
      type: z.union([z.literal('fast'), z.literal('slow')]),
      description: 'Mode',
    },
    target: {
      type: z.union([z.string(), z.number()]).nullable(),
      description: 'Target or null',
    },
    event: {
      type: z.discriminatedUnion('kind', [
        z.object({ kind: z.literal('a') }),
        z.object({ kind: z.literal('b'), n: z.number() }),
      ]),
      description: 'Event',
    },
    kind: { type: z.literal('fixed'), description: 'Kind' },
    retries: { type: z.number().int().nullable(), description: 'Retries or null' },
    maybeCount: { type: z.number().nullable().optional(), description: 'Optional count or null' },
    limit: { type: z.number().default(10), description: 'Limit' },
  };
  async execute(input: any) {
    return input;
  }
}

describe('legacy schema format nullable and union generation', () => {
  it('keeps nullable fields required and admits null, with the legacy description', () => {
    const schema: any = new LegacySchemaTool().inputSchema;
    expect(schema.required).toEqual(
      expect.arrayContaining(['nickname', 'mode', 'target', 'event', 'kind'])
    );
    expect(schema.properties.nickname).toEqual({
      type: ['string', 'null'],
      description: 'Nickname or null',
    });
    expect(schema.required).toContain('retries');
    expect(schema.properties.retries.type).toEqual(['integer', 'null']);
  });

  it('emits anyOf for unions and const for literals instead of plain string', () => {
    const schema: any = new LegacySchemaTool().inputSchema;
    expect(schema.properties.mode).toEqual({
      anyOf: [
        { type: 'string', const: 'fast' },
        { type: 'string', const: 'slow' },
      ],
      description: 'Mode',
    });
    expect(schema.properties.target.anyOf).toEqual([
      { type: 'string' },
      { type: 'number' },
      { type: 'null' },
    ]);
    expect(schema.properties.event.anyOf).toHaveLength(2);
    expect(schema.properties.event.anyOf[1].required).toEqual(['kind', 'n']);
    expect(schema.properties.kind).toEqual({
      type: 'string',
      const: 'fixed',
      description: 'Kind',
    });
  });

  it('does not require optional or defaulted fields', () => {
    const schema: any = new LegacySchemaTool().inputSchema;
    expect(schema.required).not.toContain('maybeCount');
    expect(schema.required).not.toContain('limit');
    expect(schema.properties.maybeCount.type).toEqual(['number', 'null']);
    expect(schema.properties.limit).toMatchObject({ type: 'number', default: 10 });
  });
});
