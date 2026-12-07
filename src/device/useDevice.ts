import { useEffect, useRef, useState } from "react";
import { DeviceController } from "./deviceController";
import type { DeviceState } from "./types";

export function useDevice() {
  const controllerRef = useRef<DeviceController | null>(null);
  if (!controllerRef.current) {
    controllerRef.current = new DeviceController();
  }
  const controller = controllerRef.current;

  const [state, setState] = useState<DeviceState>(() => controller.getState());

  useEffect(() => {
    const unsubscribe = controller.subscribe(setState);
    controller.start();
    return () => {
      unsubscribe();
      controller.stop();
    };
  }, [controller]);

  return { state, controller };
}
