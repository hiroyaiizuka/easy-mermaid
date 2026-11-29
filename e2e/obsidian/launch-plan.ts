import path from "node:path"

/**
 * Setting this to "1" lets the suite start Obsidian on macOS or Windows. Off
 * by default: there the test Obsidian opens a window on someone's screen.
 */
export const ALLOW_LOCAL_ENV = "PLUGIN_E2E_ALLOW_LOCAL"

export interface LaunchInput {
  /** Obsidian's --user-data-dir: the config folder of this run only. */
  configDir: string
  /**
   * The home folder Obsidian (and every CLI it spawns) sees. Never the real
   * one: Obsidian writes ~/.obsidian-cli.sock there on start and deletes it
   * on quit, which cuts the owner's own Obsidian off from its CLI.
   */
  home: string
  port: number
  ldLibraryPath: string
}

export interface LaunchHost {
  /** The home folder of the user running the suite (os.homedir()). */
  realHome: string
  platform: NodeJS.Platform
  /** The environment the suite runs in (process.env). */
  env: NodeJS.ProcessEnv
}

export interface LaunchPlan {
  args: string[]
  env: NodeJS.ProcessEnv
}

/**
 * Throws unless this machine may start a test Obsidian. Linux (CI, cloud
 * sessions, WSL) runs it under xvfb or its own display; macOS and Windows put
 * the window on the owner's screen, so they need an explicit opt-in.
 */
export function assertLocalRunAllowed(platform: NodeJS.Platform, env: NodeJS.ProcessEnv): void {
  if (platform !== "darwin" && platform !== "win32") return
  if (env[ALLOW_LOCAL_ENV] === "1") return
  throw new Error(
    `The E2E suite does not start Obsidian on ${platform}: its window would land on the screen ` +
      "of whoever is using this machine. Push the branch and read the CI (Linux) result instead. " +
      `${ALLOW_LOCAL_ENV}=1 lifts only this guard, and only for use while nobody is using this machine; ` +
      "the suite itself still needs the pinned Linux x64 AppImage.",
  )
}

/** Every variable through which Obsidian or a CLI it spawns finds a home folder. */
function homeEnv(home: string, join: (...parts: string[]) => string): NodeJS.ProcessEnv {
  return {
    HOME: home,
    USERPROFILE: home,
    XDG_CONFIG_HOME: join(home, ".config"),
    XDG_DATA_HOME: join(home, ".local", "share"),
    XDG_CACHE_HOME: join(home, ".cache"),
    XDG_STATE_HOME: join(home, ".local", "state"),
    APPDATA: join(home, "AppData", "Roaming"),
    LOCALAPPDATA: join(home, "AppData", "Local"),
  }
}

/**
 * Builds Obsidian's command line and environment. Throws, so nothing starts,
 * when the run would share a home folder with the user or the platform needs
 * an opt-in it was not given.
 */
export function planLaunch(input: LaunchInput, host: LaunchHost): LaunchPlan {
  assertLocalRunAllowed(host.platform, host.env)

  const paths = host.platform === "win32" ? path.win32 : path.posix
  // macOS and Windows file systems ignore case by default.
  const key = (p: string) => {
    const resolved = paths.resolve(p)
    return host.platform === "linux" ? resolved : resolved.toLowerCase()
  }
  const { home } = input
  if (!home || !paths.isAbsolute(home)) {
    throw new Error(`Obsidian needs a home folder of its own (an absolute path), got ${JSON.stringify(home)}.`)
  }
  const realHome = key(host.realHome)
  const ownHome = key(home)
  // Refuse the real home and every folder above it: either would let
  // Obsidian put ~/.obsidian-cli.sock (and its config) next to the user's.
  const fromOwnHome = paths.relative(ownHome, realHome)
  const leavesOwnHome = fromOwnHome === ".." || fromOwnHome.startsWith(`..${paths.sep}`)
  const containsRealHome = !leavesOwnHome && !paths.isAbsolute(fromOwnHome)
  if (containsRealHome) {
    throw new Error(
      `Refusing to start Obsidian with ${home} as its home: that is (or contains) the real home ` +
        `${host.realHome}, whose ~/.obsidian-cli.sock, settings and vaults belong to the owner.`,
    )
  }

  const args = ["--no-sandbox", `--user-data-dir=${input.configDir}`, `--remote-debugging-port=${input.port}`]
  // On macOS, a home of Obsidian's own has no login keychain, so Chromium asks
  // for one through a system dialog and Obsidian stops starting until someone
  // answers it. A mock keychain keeps the run unattended.
  if (host.platform === "darwin") args.push("--use-mock-keychain")

  return {
    args,
    env: {
      ...inheritedEnv(host),
      LD_LIBRARY_PATH: input.ldLibraryPath,
      ...homeEnv(home, paths.join),
    },
  }
}

/**
 * Only these runner variables reach Obsidian: what it needs to find programs,
 * the display and the locale. Anything else (D-Bus and runtime sockets,
 * CLAUDE_CONFIG_DIR, SSH_AUTH_SOCK, npm_config_*…) could lead it back to the
 * owner's things, so it is left out rather than listed.
 */
const INHERITED = new Set([
  "PATH",
  "DISPLAY",
  "WAYLAND_DISPLAY",
  "XAUTHORITY",
  "LANG",
  "LANGUAGE",
  "TZ",
  "USER",
  "LOGNAME",
  "SHELL",
  "TERM",
  "TMPDIR",
  // Windows cannot start a process without these.
  "SYSTEMROOT",
  "WINDIR",
  "COMSPEC",
  "PATHEXT",
  "SYSTEMDRIVE",
])

function inheritedEnv(host: LaunchHost): NodeJS.ProcessEnv {
  return Object.fromEntries(
    Object.entries(host.env).filter(([name]) => {
      const upper = name.toUpperCase()
      // Windows variable names ignore case; elsewhere only the exact name counts.
      const canonical = host.platform === "win32" ? upper : name
      return INHERITED.has(canonical) || canonical.startsWith("LC_")
    }),
  )
}
