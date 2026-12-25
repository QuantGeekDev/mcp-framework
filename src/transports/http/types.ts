import {
  JSONRPCRequest,
  JSONRPCResponse,
  JSONRPCMessage,
  RequestId,
} from '@modelcontextprotocol/sdk/types.js';
import { AuthConfig } from '../../auth/types.js';
import { CORSConfig, HealthConfig } from '../sse/types.js';

export { JSONRPCRequest, JSONRPCResponse, JSONRPCMessage, RequestId };

/**
 * Response mode enum
 */
export type ResponseMode = 'stream' | 'batch';

/**
 * Session configuration for HTTP Stream transport
 */
export interface SessionConfig {
  /**
   * Whether to enable session management
   * Default: true
   */
  enabled?: boolean;

  /**
   * Header name for session ID
   * Default: "Mcp-Session-Id"
   */
  headerName?: string;

  /**
   * Whether to allow client-initiated session termination
   * Default: true
   */
  allowClientTermination?: boolean;

  /**
   * Maximum number of concurrent sessions
   * Default: 100
   */
  maxConcurrentSessions?: number;

  /**
   * Session timeout in milliseconds
   * Default: 300000 (5 minutes)
   */
  sessionTimeout?: number;
}

/**
 * Configuration interface for the HTTP Stream transport
 */
export interface HttpStreamTransportConfig {
  /**
   * Port to run the HTTP server on, defaults to 8080
   */
  port?: number;

  /**
   * Host/address to bind to
   * @default "127.0.0.1"
   */
  host?: string;

  /**
   * Endpoint path for MCP communication, defaults to "/mcp"
   */
  endpoint?: string;

  /**
   * Response mode: stream (Server-Sent Events) or batch (JSON)
   * Defaults to 'stream'
   */
  responseMode?: ResponseMode;

  /**
   * Timeout in milliseconds for batched messages
   * Only applies when responseMode is 'batch'
   */
  batchTimeout?: number;

  /**
   * Maximum message size: bytes as a number, or a string such as
   * "512kb" / "4mb" (default 4mb). Invalid values fall back to the default.
   */
  maxMessageSize?: number | string;

  /**
   * Session configuration
   */
  session?: SessionConfig;

  /**
   * Authentication configuration
   */
  auth?: AuthConfig;

  /**
   * CORS configuration
   */
  cors?: CORSConfig;

  /**
   * Health endpoint configuration.
   * Enabled by default at /health when using HTTP Stream transport.
   */
  health?: HealthConfig;
}

export const DEFAULT_SESSION_CONFIG: SessionConfig = {
  enabled: true,
  headerName: 'Mcp-Session-Id',
  allowClientTermination: true,
  maxConcurrentSessions: 100,
  sessionTimeout: 300000,
};

export const DEFAULT_HTTP_STREAM_CONFIG: HttpStreamTransportConfig = {
  port: 8080,
  endpoint: '/mcp',
  responseMode: 'stream',
  batchTimeout: 30000,
  maxMessageSize: 4 * 1024 * 1024,
  session: DEFAULT_SESSION_CONFIG,
};
