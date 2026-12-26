import { z } from "zod";
import { MCPIcon } from '../tools/BaseTool.js';

export type CompletionResult = {
  values: string[];
  total?: number;
  hasMore?: boolean;
};

export type PromptArgumentSchema<T> = {
  [K in keyof T]: {
    type: z.ZodType<T[K]>;
    description: string;
    required?: boolean;
  };
};

export type PromptArguments<T extends PromptArgumentSchema<any>> = {
  [K in keyof T]: z.infer<T[K]["type"]>;
};

export interface PromptProtocol {
  name: string;
  description: string;
  promptDefinition: {
    name: string;
    description: string;
    arguments?: Array<{
      name: string;
      description: string;
      required?: boolean;
    }>;
    title?: string;
    icons?: MCPIcon[];
  };
  getMessages(args?: Record<string, unknown>): Promise<
    Array<{
      role: string;
      content: {
        type: string;
        text: string;
        resource?: {
          uri: string;
          text: string;
          mimeType: string;
        };
      };
    }>
  >;
  complete?(
    argumentName: string,
    value: string,
    context?: Record<string, string>
  ): Promise<CompletionResult>;
}

export abstract class MCPPrompt<TArgs extends Record<string, any> = {}>
  implements PromptProtocol
{
  abstract name: string;
  abstract description: string;
  protected abstract schema: PromptArgumentSchema<TArgs>;
  protected title?: string;
  protected icons?: MCPIcon[];

  get promptDefinition() {
    return {
      name: this.name,
      description: this.description,
      arguments: Object.entries(this.schema).map(([name, schema]) => ({
        name,
        description: schema.description,
        required: schema.required ?? false,
      })),
      ...(this.title && { title: this.title }),
      ...(this.icons && this.icons.length > 0 && { icons: this.icons }),
    };
  }

  protected abstract generateMessages(args: TArgs): Promise<
    Array<{
      role: string;
      content: {
        type: string;
        text: string;
        resource?: {
          uri: string;
          text: string;
          mimeType: string;
        };
      };
    }>
  >;

  async getMessages(args: Record<string, unknown> = {}) {
    const zodSchema = z.object(
      Object.fromEntries(
        Object.entries(this.schema).map(([key, schema]) => {
          // An argument advertised as not required must be omittable:
          // promptDefinition reports required ?? false, so validation has
          // to agree. Types that already accept omission (optional /
          // default) are left alone so defaults still apply.
          const omittable =
            schema.required === true ||
            schema.type instanceof z.ZodOptional ||
            schema.type instanceof z.ZodDefault;
          return [key, omittable ? schema.type : schema.type.optional()];
        })
      )
    );

    const validatedArgs = (await zodSchema.parse(args)) as TArgs;
    return this.generateMessages(validatedArgs);
  }

  async complete(
    argumentName: string,
    value: string,
    context?: Record<string, string>
  ): Promise<CompletionResult> {
    return { values: [] };
  }

  protected async fetch<T>(url: string, init?: RequestInit): Promise<T> {
    const response = await fetch(url, init);
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    return response.json();
  }
}
