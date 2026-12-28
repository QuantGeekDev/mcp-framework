import { IncomingMessage } from "node:http";
import { createHash, timingSafeEqual } from "node:crypto";
import { logger } from "../../core/Logger.js";
import { AuthProvider, AuthResult, DEFAULT_AUTH_ERROR } from "../types.js";

export const DEFAULT_API_KEY_HEADER_NAME = "X-API-Key"
/**
 * Configuration options for API key authentication
 */
export interface APIKeyConfig {
  /**
   * Valid API keys
   */
  keys: string[];

  /**
   * Name of the header containing the API key.
   * Note: Some SSE client libraries (including the standard EventSource API)
   * do not support custom headers. For these clients, the API key can also
   * be sent as a query parameter: ?api_key=<key> or ?apiKey=<key>
   * @default "X-API-Key"
   */
  headerName?: string;
}

/**
 * API key-based authentication provider
 */
export class APIKeyAuthProvider implements AuthProvider {
  private config: Required<APIKeyConfig>;

  constructor(config: APIKeyConfig) {
    this.config = {
      headerName: DEFAULT_API_KEY_HEADER_NAME,
      ...config
    };

    if (!this.config.keys?.length) {
      throw new Error("At least one API key is required");
    }
  }

  /**
   * Get the number of configured API keys
   */
  getKeyCount(): number {
    return this.config.keys.length;
  }

  /**
   * Get the configured header name
   */
  getHeaderName(): string {
    return this.config.headerName;
  }

  async authenticate(req: IncomingMessage): Promise<boolean | AuthResult> {
    logger.debug(`API Key auth attempt from ${req.socket.remoteAddress}`);
    
    // Never log header values here: they carry the API key itself, and
    // debug output is written to the log file when file logging is on.

    const headerVariations = [
      this.config.headerName,
      this.config.headerName.toLowerCase(),
      this.config.headerName.toUpperCase(),
      'x-api-key',
      'X-API-KEY',
      'X-Api-Key'
    ];
    
    logger.debug(`Looking for header variations: ${headerVariations.join(', ')}`);
    
    let apiKey: string | undefined;
    let matchedHeader: string | undefined;

    for (const [key, value] of Object.entries(req.headers)) {
      const lowerKey = key.toLowerCase();
      if (headerVariations.some(h => h.toLowerCase() === lowerKey)) {
        apiKey = Array.isArray(value) ? value[0] : value;
        matchedHeader = key;
        break;
      }
    }
    
    // Fallback: check Authorization Bearer header
    // Some clients (e.g., LangChain) may send API key as Bearer token
    if (!apiKey) {
      const authHeader = req.headers['authorization'];
      if (authHeader && typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
        const bearerToken = authHeader.slice(7).trim();
        if (bearerToken) {
          apiKey = bearerToken;
          matchedHeader = 'Authorization Bearer';
          logger.debug('API key found in Authorization Bearer header (fallback)');
        }
      }
    }

    // Fallback: check query parameter for SSE clients that cannot send custom headers
    if (!apiKey && req.url) {
      try {
        const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
        const queryKey = url.searchParams.get('api_key') || url.searchParams.get('apiKey');
        if (queryKey) {
          apiKey = queryKey;
          matchedHeader = 'query parameter';
          logger.debug('API key found in query parameter (EventSource fallback)');
        }
      } catch {
        // URL parsing failed, skip query parameter check
      }
    }

    if (!apiKey) {
      logger.debug(`API Key header missing`);
      logger.debug(`Available headers: ${Object.keys(req.headers).join(', ')}`);
      return false;
    }

    logger.debug(`Found API key in header: ${matchedHeader}`);
    
    // Compare digests in constant time so key length/content do not
    // leak through response timing.
    const presented = createHash("sha256").update(apiKey).digest();
    for (const validKey of this.config.keys) {
      const expected = createHash("sha256").update(validKey).digest();
      if (timingSafeEqual(presented, expected)) {
        logger.debug(`API Key authentication successful`);
        return true;
      }
    }

    logger.debug(`Invalid API Key provided`);
    return false;
  }

  getAuthError() {
    return {
      ...DEFAULT_AUTH_ERROR,
      message: "Invalid API key"
    };
  }
}
