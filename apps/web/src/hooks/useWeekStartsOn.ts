import { useAtomValue } from "@effect/atom-react";

import { isLoopbackHostname, readPrimaryEnvironmentTarget } from "../environments/primary/target";
import { usePrimaryEnvironmentId } from "../state/environments";
import { environmentPresentations } from "../state/presentation";
import { systemWeekStartsOn } from "../timestampFormat";

export function useWeekStartsOn() {
  const primaryId = usePrimaryEnvironmentId();
  const hostWeekStartsOn = useAtomValue(environmentPresentations.presentationsAtom, (byId) =>
    primaryId === null ? undefined : byId.get(primaryId)?.serverConfig?.hostWeekStartsOn,
  );
  // Browsers can expose the interface language even when the OS has a separate time locale.
  const localWeb =
    !window.desktopBridge &&
    isLoopbackHostname(window.location.hostname) &&
    readPrimaryEnvironmentTarget()?.source === "window-origin";
  return systemWeekStartsOn(localWeb ? hostWeekStartsOn : undefined);
}
