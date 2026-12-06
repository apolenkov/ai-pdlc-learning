/**
 * The environment for the git commands a test runs in a scratch repository.
 *
 * When GIT_DIR or GIT_INDEX_FILE is set (a git hook, a wrapper script or the shell passes them on),
 * every git command works on that repository, whatever its working directory or `git -C`. A scratch
 * `git init`, `git config` or `git commit` then changes the real repository: a stray commit on the
 * checked-out branch, `core.bare = true`, a test identity in its shared configuration. The helper
 * drops every GIT_* variable and pins the configuration, so neither the caller nor the settings of
 * the machine (signing, default branch, hooks path) can change what a test sees.
 */
export const isolatedGitEnv = (base: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv => ({
  ...Object.fromEntries(Object.entries(base).filter(([name]) => !name.startsWith('GIT_'))),
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_TERMINAL_PROMPT: '0',
});
