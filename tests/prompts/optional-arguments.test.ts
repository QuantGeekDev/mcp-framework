import { describe, it, expect } from '@jest/globals';
import { z } from 'zod';
import { MCPPrompt } from '../../src/prompts/BasePrompt.js';

class GreetingPrompt extends MCPPrompt<{ name: string; tone?: string; style?: string }> {
  name = 'greeting';
  description = 'Greet someone';
  schema = {
    name: { type: z.string(), description: 'Name', required: true as const },
    // Advertised as not required, so omitting it must not fail validation.
    tone: { type: z.string(), description: 'Tone', required: false as const },
    style: {
      type: z.string().default('plain'),
      description: 'Style',
      required: false as const,
    },
  };

  protected async generateMessages(args: { name: string; tone?: string; style?: string }) {
    return [
      {
        role: 'user',
        content: {
          type: 'text',
          text: `${args.name}|${args.tone ?? ''}|${args.style}`,
        },
      },
    ];
  }
}

describe('MCPPrompt optional arguments', () => {
  it('accepts omission of a required:false argument', async () => {
    const messages = await new GreetingPrompt().getMessages({ name: 'Ada' });
    expect(messages[0].content.text).toBe('Ada||plain');
  });

  it('still accepts the optional argument when provided', async () => {
    const messages = await new GreetingPrompt().getMessages({ name: 'Ada', tone: 'warm' });
    expect(messages[0].content.text).toBe('Ada|warm|plain');
  });

  it('still rejects omission of a required argument', async () => {
    await expect(new GreetingPrompt().getMessages({})).rejects.toThrow();
  });
});
