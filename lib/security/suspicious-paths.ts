export const SUSPICIOUS_PATHS = [
  "/wp-admin", "/wp-login", "/.env", "/config.php",
  "/phpinfo", "/.git", "/admin.php", "/shell.php",
  "/xmlrpc.php", "/wp-content", "/wp-includes",
  "/administrator", "/backup", "/db_backup",
  "/sql", "/mysql", "/phpmyadmin", "/pma",
  "/.aws", "/.ssh", "/.config", "/.npmrc",
  "/actuator", "/swagger", "/api-docs",
  "/vendor", "/node_modules", "/composer.json",
  "/server-status", "/server-info",
  "/cgi-bin", "/cpanel", "/webmail",
];

/**
 * K-034: a plain substring match blocked our own /api/cron/backup-verification
 * ("/backup"). A probe path must start a path segment and end at a segment,
 * extension or end of path ("/backup", "/backup/x", "/x/.env.local").
 */
const SUSPICIOUS_PATH_RE = new RegExp(
  `(?:^|/)(?:${SUSPICIOUS_PATHS.map((p) => p.slice(1).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})(?:$|[/.])`,
  "i",
);

export function isSuspiciousPath(pathname: string): boolean {
  return SUSPICIOUS_PATH_RE.test(pathname);
}
