import { ServerResponse } from "node:http"

export function getRequestHeader(headers: NodeJS.Dict<string | string[]>, headerName: string): string | undefined {
  const headerLower = headerName.toLowerCase()
  return Object.entries(headers).find(
    ([key]) => key.toLowerCase() === headerLower
  )?.[1] as string | undefined
}

/**
 * True when an Authorization header value uses the Bearer scheme.
 * The scheme is matched in any case (RFC 9110 section 11.1).
 */
export function hasBearerScheme(value: string): boolean {
  return /^bearer /i.test(value)
}

export function setResponseHeaders(res: ServerResponse, headers: Record<string, string>): void {
  Object.entries(headers).forEach(([key, value]) => {
    res.setHeader(key, value)
  })
}
