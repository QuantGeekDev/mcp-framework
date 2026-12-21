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
   * Maximum number of concurrent sessions; initialize requests beyond
   * the cap are rejected with HTTP 503. Set to 0 to disable the cap.
   * Default: 100
   */
  maxConcurrentSessions?: number;

  /**
   * Idle session timeout in milliseconds; sessions with no request for
   * this long are closed and forgotten. Set to 0 to disable.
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
   * Maximum message size in bytes
   */
  maxMessageSize?: number;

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
