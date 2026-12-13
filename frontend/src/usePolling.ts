import { useEffect, useEffectEvent } from "react";

// Skip background tabs and let slow requests finish before starting another.
export function usePolling<T>(
  path: string | null,
  revision: number,
  load: (path: string) => Promise<T>,
  receive: (data: T) => void,
  onError: (error: Error) => void,
) {
  const success = useEffectEvent(receive);
  const failure = useEffectEvent(onError);

  useEffect(() => {
    if (!path) return;
    let active = true;
    let fetching = false;
    const update = async () => {
      if (document.hidden || fetching) return;
      fetching = true;
      try {
        const data = await load(path);
        if (active) success(data);
      } catch (error) {
        if (active) failure(error as Error);
      } finally {
        fetching = false;
      }
    };
    void update();
    const timer = setInterval(update, 3000);
    document.addEventListener("visibilitychange", update);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [path, revision, load]);
}
