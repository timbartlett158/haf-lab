export interface USBDeviceFilter {
  vendorId?: number;
  productId?: number;
  classCode?: number;
  subclassCode?: number;
  protocolCode?: number;
  serialNumber?: string;
}

export interface USBEndpoint {
  endpointNumber: number;
  direction: 'in' | 'out';
  type: 'bulk' | 'interrupt' | 'isochronous';
  packetSize: number;
}

export interface USBAlternateInterface {
  alternateSetting: number;
  interfaceClass: number;
  interfaceSubclass: number;
  interfaceProtocol: number;
  endpoints: USBEndpoint[];
}

export interface USBInterface {
  interfaceNumber: number;
  alternate: USBAlternateInterface;
  alternates: USBAlternateInterface[];
  claimed: boolean;
}

export interface USBConfiguration {
  configurationValue: number;
  interfaces: USBInterface[];
}

export interface USBTransferResult {
  status: 'ok' | 'stall' | 'babble';
  data?: DataView;
  bytesWritten?: number;
}

export interface USBDevice {
  vendorId: number;
  productId: number;
  manufacturerName?: string;
  productName?: string;
  serialNumber?: string;
  opened: boolean;
  configuration: USBConfiguration | null;
  configurations: USBConfiguration[];
  open(): Promise<void>;
  close(): Promise<void>;
  selectConfiguration(configurationValue: number): Promise<void>;
  claimInterface(interfaceNumber: number): Promise<void>;
  releaseInterface(interfaceNumber: number): Promise<void>;
  transferIn(endpointNumber: number, length: number): Promise<USBTransferResult>;
  transferOut(endpointNumber: number, data: BufferSource): Promise<USBTransferResult>;
}

interface NavigatorWithWebUsb extends Navigator {
  usb?: {
    requestDevice(options: { filters: USBDeviceFilter[] }): Promise<USBDevice>;
    getDevices(): Promise<USBDevice[]>;
  };
}

export interface WebUsbDeviceHandle {
  device: USBDevice;
  mode: 'fastboot' | 'heimdall' | 'adb' | 'unknown';
  manufacturerName: string;
  productName: string;
  vidPid: string;
  serial: string;
  interfaceNumber: number;
  endpointIn: number;
  endpointOut: number;
}

export interface FastbootResponse {
  status: 'OKAY' | 'FAIL' | 'INFO' | 'DATA';
  payload: string;
  infoMessages: string[];
}

const ANDROID_USB_FILTERS: USBDeviceFilter[] = [
  // Fastboot bulk interface
  { classCode: 0xff, subclassCode: 0x42, protocolCode: 0x03 },
  // ADB bulk interface
  { classCode: 0xff, subclassCode: 0x42, protocolCode: 0x01 },
  // Samsung Odin / Download Mode (Heimdall)
  { vendorId: 0x04e8 },
  // Google Pixel / Nexus
  { vendorId: 0x18d1 },
];

export function isWebUsbSupported(): boolean {
  if (typeof navigator === 'undefined') return false;
  return Boolean((navigator as NavigatorWithWebUsb).usb);
}

function detectInterfaceMode(alt: USBAlternateInterface, vendorId: number): WebUsbDeviceHandle['mode'] {
  if (alt.interfaceClass === 0xff && alt.interfaceSubclass === 0x42) {
    if (alt.interfaceProtocol === 0x03) return 'fastboot';
    if (alt.interfaceProtocol === 0x01) return 'adb';
  }
  if (vendorId === 0x04e8) return 'heimdall';
  return 'unknown';
}

export async function requestAndroidWebUsbDevice(): Promise<WebUsbDeviceHandle> {
  const nav = typeof navigator !== 'undefined' ? (navigator as NavigatorWithWebUsb) : undefined;
  if (!nav?.usb) {
    throw new Error('WebUSB is unavailable in this browser. Use Chromium over HTTPS or localhost.');
  }

  const device = await nav.usb.requestDevice({ filters: ANDROID_USB_FILTERS });
  if (!device.opened) {
    await device.open();
  }
  if (!device.configuration && device.configurations.length > 0) {
    await device.selectConfiguration(device.configurations[0].configurationValue);
  }

  const interfaces = device.configuration?.interfaces ?? [];
  let chosenIface: USBInterface | null = null;
  let chosenMode: WebUsbDeviceHandle['mode'] = 'unknown';

  for (const iface of interfaces) {
    const mode = detectInterfaceMode(iface.alternate, device.vendorId);
    const hasBulkIn = iface.alternate.endpoints.some((e) => e.direction === 'in' && e.type === 'bulk');
    const hasBulkOut = iface.alternate.endpoints.some((e) => e.direction === 'out' && e.type === 'bulk');
    if (hasBulkIn && hasBulkOut && (mode !== 'unknown' || !chosenIface)) {
      chosenIface = iface;
      chosenMode = mode;
      if (mode === 'fastboot' || mode === 'adb') break;
    }
  }

  if (!chosenIface) {
    throw new Error('No bulk IN/OUT USB interface found on selected device.');
  }

  await device.claimInterface(chosenIface.interfaceNumber);

  const epIn = chosenIface.alternate.endpoints.find((e) => e.direction === 'in' && e.type === 'bulk');
  const epOut = chosenIface.alternate.endpoints.find((e) => e.direction === 'out' && e.type === 'bulk');
  if (!epIn || !epOut) {
    throw new Error('Selected USB interface lacks bulk IN/OUT endpoints.');
  }

  const vid = device.vendorId.toString(16).padStart(4, '0');
  const pid = device.productId.toString(16).padStart(4, '0');

  return {
    device,
    mode: chosenMode,
    manufacturerName: device.manufacturerName || 'Android',
    productName: device.productName || 'USB Target',
    vidPid: `${vid}:${pid}`,
    serial: device.serialNumber || 'UNKNOWN',
    interfaceNumber: chosenIface.interfaceNumber,
    endpointIn: epIn.endpointNumber,
    endpointOut: epOut.endpointNumber,
  };
}

async function readFastbootResponse(handle: WebUsbDeviceHandle): Promise<FastbootResponse> {
  const decoder = new TextDecoder();
  const infoMessages: string[] = [];

  for (let i = 0; i < 64; i++) {
    const res = await handle.device.transferIn(handle.endpointIn, 512);
    if (res.status !== 'ok' || !res.data) {
      throw new Error(`USB bulk IN transfer status: ${res.status}`);
    }
    const packet = decoder.decode(res.data.buffer.slice(res.data.byteOffset, res.data.byteOffset + res.data.byteLength));
    const prefix = packet.slice(0, 4);
    const payload = packet.slice(4).replace(/\0+$/, '').trim();

    if (prefix === 'INFO') {
      infoMessages.push(payload);
      continue;
    }
    if (prefix === 'OKAY' || prefix === 'FAIL' || prefix === 'DATA') {
      return { status: prefix, payload, infoMessages };
    }
    throw new Error(`Unexpected Fastboot response packet: "${packet}"`);
  }

  throw new Error('Exceeded maximum Fastboot INFO packet count without terminal response.');
}

export async function sendFastbootCommand(
  handle: WebUsbDeviceHandle,
  command: string
): Promise<FastbootResponse> {
  const encoded = new TextEncoder().encode(command);
  const out = await handle.device.transferOut(handle.endpointOut, encoded);
  if (out.status !== 'ok') {
    throw new Error(`USB bulk OUT failed with status: ${out.status}`);
  }
  return readFastbootResponse(handle);
}

export async function fastbootFlashBuffer(
  handle: WebUsbDeviceHandle,
  partition: string,
  data: ArrayBuffer,
  onProgress?: (pct: number) => void
): Promise<void> {
  const sizeHex = data.byteLength.toString(16).padStart(8, '0');
  const dlInit = await sendFastbootCommand(handle, `download:${sizeHex}`);
  if (dlInit.status !== 'DATA') {
    throw new Error(`Fastboot download rejected (${dlInit.status}): ${dlInit.payload}`);
  }

  const chunkSize = 1024 * 1024;
  const total = data.byteLength;
  for (let offset = 0; offset < total; offset += chunkSize) {
    const end = Math.min(total, offset + chunkSize);
    const chunk = data.slice(offset, end);
    const xfer = await handle.device.transferOut(handle.endpointOut, chunk);
    if (xfer.status !== 'ok') {
      throw new Error(`USB data chunk transfer failed at offset ${offset}: ${xfer.status}`);
    }
    onProgress?.(Math.min(90, Math.round((end / total) * 90)));
  }

  const dlDone = await readFastbootResponse(handle);
  if (dlDone.status !== 'OKAY') {
    throw new Error(`Fastboot download verification failed: ${dlDone.payload}`);
  }

  const flashRes = await sendFastbootCommand(handle, `flash:${partition}`);
  if (flashRes.status !== 'OKAY') {
    throw new Error(`Fastboot flash:${partition} failed: ${flashRes.payload}`);
  }
  onProgress?.(100);
}
