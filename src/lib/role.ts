export function getRoleRedirectPath(role?: string | null): string {
  if (role === "admin") return "/admin";
  if (role === "student") return "/student";
  return "/";
}
