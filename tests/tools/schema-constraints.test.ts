import { describe, it, expect } from '@jest/globals';
import { z } from 'zod';
import { MCPTool } from '../../src/tools/BaseTool.js';

class ConstraintTool extends MCPTool<any> {
  name = 'constraint_tool';
  description = 'Tool with constrained fields';
  protected schema = z.object({
    tags: z.array(z.string()).min(1).max(5).describe('Tags'),
    pair: z.array(z.number()).length(2).describe('Exactly two numbers'),
    code: z.string().length(4).describe('Four character code'),
    startsAt: z.string().datetime().describe('Start time'),
    day: z.string().date().describe('Day'),
    step: z.number().multipleOf(0.5).describe('Step size'),
  });
  protected async execute(): Promise<unknown> {
    return {};
  }
}

describe('schema constraints', () => {
  it('emits array size bounds as minItems/maxItems', () => {
    const props: any = new ConstraintTool().inputSchema.properties;
    expect(props.tags).toMatchObject({ type: 'array', minItems: 1, maxItems: 5 });
    expect(props.pair).toMatchObject({ type: 'array', minItems: 2, maxItems: 2 });
  });

  it('emits exact string length and date/time formats', () => {
    const props: any = new ConstraintTool().inputSchema.properties;
    expect(props.code).toMatchObject({ type: 'string', minLength: 4, maxLength: 4 });
    expect(props.startsAt).toMatchObject({ type: 'string', format: 'date-time' });
    expect(props.day).toMatchObject({ type: 'string', format: 'date' });
  });

  it('emits multipleOf for numbers', () => {
    const props: any = new ConstraintTool().inputSchema.properties;
    expect(props.step).toMatchObject({ type: 'number', multipleOf: 0.5 });
  });
});
