import { AuthConfig } from '../../auth/types.js';
import { OAuthAuthProvider } from '../../auth/providers/oauth.js';
import { ProtectedResourceMetadata } from '../../auth/metadata/protected-resource.js';
import { logger } from '../../core/Logger.js';

/**
 * Initialize OAuth Protected Resource metadata from auth configuration.
 * This creates a ProtectedResourceMetadata object that serves the
 * /.well-known/oauth-protected-resource endpoint per RFC 9728.
 *
 * @param authConfig - Authentication configuration from transport
 * @param transportType - Type of transport (for logging purposes)
 * @returns ProtectedResourceMetadata instance if OAuth is configured, undefined otherwise
 */
export function initializeOAuthMetadata(
  authConfig: AuthConfig | undefined,
  transportType: string
): ProtectedResourceMetadata | undefined {
  if (!authConfig?.provider) {
    return undefined;
  }

  if (!(authConfig.provider instanceof OAuthAuthProvider)) {
    return undefined;
  }

  const oauthProvider = authConfig.provider;

  const metadata = new ProtectedResourceMetadata({
    authorizationServers: oauthProvider.getAuthorizationServers(),
    resource: oauthProvider.getResource(),
  });

  logger.debug(`OAuth metadata endpoint enabled for ${transportType} transport`);

  return metadata;
}

/**
 * Root well-known path for OAuth Protected Resource Metadata (RFC 9728).
 */
export const PROTECTED_RESOURCE_METADATA_PATH = '/.well-known/oauth-protected-resource';

function parseHttpUrl(value: string): URL | undefined {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Resource identifier of the configured OAuth provider, if there is one.
 */
export function getOAuthResource(authConfig: AuthConfig | undefined): string | undefined {
  return authConfig?.provider instanceof OAuthAuthProvider
    ? authConfig.provider.getResource()
    : undefined;
}

/**
 * Where RFC 9728 section 3.1 puts the metadata for a resource identifier:
 * the well-known segment goes between the host and the path.
 *
 * @returns The URL, or undefined when the identifier is not an http(s) URL
 */
export function getResourceMetadataUrl(resource: string): string | undefined {
  const url = parseHttpUrl(resource);
  if (!url) {
    return undefined;
  }

  const path = url.pathname === '/' ? '' : url.pathname;
  return `${url.origin}${PROTECTED_RESOURCE_METADATA_PATH}${path}${url.search}`;
}

/**
 * Metadata URL to advertise in a 401 challenge.
 *
 * The URL is built from the configured resource and is only advertised when
 * that resource is an http(s) URL on the host the client used. A resource
 * that holds an audience value, or a server behind a proxy that rewrites the
 * Host header, gets no parameter and clients fall back to the well-known
 * path as before. Nothing from the request ends up in the header.
 *
 * @param resource - Configured resource identifier
 * @param requestHost - Host the client sent the request to
 */
export function getResourceMetadataUrlForHost(
  resource: string,
  requestHost: string | undefined
): string | undefined {
  const url = parseHttpUrl(resource);
  if (!url || !requestHost) {
    return undefined;
  }

  let host: string;
  try {
    // Parsing with the resource's scheme drops a default port the same way.
    host = new URL(`${url.protocol}//${requestHost}`).host;
  } catch {
    return undefined;
  }

  return host === url.host ? getResourceMetadataUrl(resource) : undefined;
}

/**
 * True when a request path asks for the Protected Resource Metadata.
 *
 * RFC 9728 section 3.1 puts the document for https://host/mcp at
 * /.well-known/oauth-protected-resource/mcp, so it is served there for each
 * protected path and for the configured resource as well as at the root
 * well-known path.
 *
 * @param pathname - Path of the incoming request
 * @param protectedPaths - Paths the transport authenticates, e.g. ['/mcp']
 * @param resource - Configured resource identifier
 */
export function isProtectedResourceMetadataPath(
  pathname: string,
  protectedPaths: string[] = [],
  resource?: string
): boolean {
  if (pathname === PROTECTED_RESOURCE_METADATA_PATH) {
    return true;
  }

  const resourcePath = resource ? parseHttpUrl(resource)?.pathname : undefined;

  return [...protectedPaths, resourcePath].some(
    (path) => path && path !== '/' && pathname === `${PROTECTED_RESOURCE_METADATA_PATH}${path}`
  );
}
