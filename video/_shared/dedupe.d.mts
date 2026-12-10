export function inAgreedSet(path: string): boolean;
export function duplicateGroups(cwd?: string): string[][];
export function duplicateReport(cwd?: string): {
  groups: number;
  copies: number;
  extra: number;
  bytes: number;
  paths: string[][];
};
