/**
 * YouTube refuses many karaoke videos when the page's address is a bare number,
 * as in tests at home. A public service gives every number a name that leads
 * back to it, so 192.168.1.5 becomes 192-168-1-5.sslip.io. Websites have a name
 * already and never need this.
 */
export function namedAddress({
  protocol,
  hostname,
  port,
  pathname,
}: Pick<Location, "protocol" | "hostname" | "port" | "pathname">) {
  const isNumber = /^(\d{1,3}\.){3}\d{1,3}$/.test(hostname);
  // Works only on this computer, where YouTube plays everything anyway.
  if (!isNumber || hostname.startsWith("127.")) return null;
  const name = `${hostname.replace(/\./g, "-")}.sslip.io`;
  return `${protocol}//${name}${port ? `:${port}` : ""}${pathname}`;
}
