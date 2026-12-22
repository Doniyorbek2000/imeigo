export interface TacDeviceInfo {
  tac: string;
  brand: string;
  model: string;
  recognized: boolean;
}

/** "Apple iPhone 15 Pro" for a known TAC, "" for an unknown one. */
export function deviceName(device: Pick<TacDeviceInfo, "brand" | "model">): string {
  return [device.brand, device.model].filter(Boolean).join(" ");
}
