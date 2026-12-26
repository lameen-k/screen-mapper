import { useEffect, useRef } from "react";

/** Loads the page again when the server was updated behind it, so that both are the same version. */
export function useNewVersion(version: string) {
  const first = useRef(version);
  useEffect(() => {
    if (version !== first.current) window.location.reload();
  }, [version]);
}
