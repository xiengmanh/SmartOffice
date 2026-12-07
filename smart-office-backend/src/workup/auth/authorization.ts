export interface WorkupPrincipal { id: number; role: string; permissions?: string[]; }

export function hasRole(principal: WorkupPrincipal | null | undefined, ...roles: string[]): boolean {
  return !!principal && roles.includes(principal.role.toUpperCase());
}

export function hasPermission(principal: WorkupPrincipal | null | undefined, permission: string): boolean {
  return !!principal && (principal.permissions ?? []).includes(permission);
}

export function assertAccess(principal: WorkupPrincipal | null | undefined, requirement: { roles?: string[]; permission?: string }): void {
  const allowed = !!principal && ((requirement.roles?.length ? hasRole(principal, ...requirement.roles) : false)
    || (!!requirement.permission && hasPermission(principal, requirement.permission)));
  if (!allowed) throw new Error('Access denied');
}
