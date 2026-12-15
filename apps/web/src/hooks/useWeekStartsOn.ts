import { isLoopbackHostname, readPrimaryEnvironmentTarget } from "../environments/primary/target";
import { usePrimaryEnvironment } from "../state/environments";
import { systemWeekStartsOn } from "../timestampFormat";

export function useWeekStartsOn() {
  const primary = usePrimaryEnvironment();
  // Browsers can expose the interface language even when the OS has a separate time locale.
  const localWeb =
    !window.desktopBridge &&
    isLoopbackHostname(window.location.hostname) &&
    readPrimaryEnvironmentTarget()?.source === "window-origin";
  return systemWeekStartsOn(localWeb ? primary?.serverConfig?.hostWeekStartsOn : undefined);
}
