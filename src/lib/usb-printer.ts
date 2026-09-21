/**
 * Web USB API helper for thermal printers.
 *
 * Most USB thermal printers use vendor-specific interfaces.
 * Common vendors: Xprinter, Epson, Star, Citizen.
 *
 * Filter for generic printer class (0x07):
 *  interfaceClass: 0x07 (Printer)
 */

export interface USBDeviceInfo {
  vendorId: number;
  productId: number;
  productName?: string;
  manufacturerName?: string;
}

const PRINTER_FILTERS: USBDeviceFilter[] = [
  // Generic printer class
  { classCode: 0x07 },
  // Common vendor IDs
  { vendorId: 0x04b8 }, // Epson
  { vendorId: 0x0519 }, // Star
  { vendorId: 0x0fe6 }, // ICS Advent
  { vendorId: 0x0416 }, // Winbond
  { vendorId: 0x1a86 }, // QinHeng (CH340 clone)
];

export async function isUSBSupported(): Promise<boolean> {
  return typeof navigator !== 'undefined' && 'usb' in navigator;
}

export async function requestPrinter(): Promise<USBDevice | null> {
  if (!await isUSBSupported()) {
    throw new Error('Web USB غير مدعوم في هذا المتصفح. استخدم Chrome على سطح المكتب.');
  }
  const device = await navigator.usb.requestDevice({ filters: PRINTER_FILTERS });
  return device;
}

export async function getConnectedPrinters(): Promise<USBDevice[]> {
  if (!await isUSBSupported()) return [];
  return navigator.usb.getDevices();
}

export async function connectAndClaim(device: USBDevice): Promise<USBDevice> {
  await device.open();
  if (device.configuration === null) {
    await device.selectConfiguration(1);
  }

  // Find printer interface (class 0x07)
  const config = device.configuration;
  if (!config) throw new Error('لا يوجد configuration');

  const usbInterface = config.interfaces.find(i =>
    i.alternates.some(a => a.interfaceClass === 0x07)
  );

  if (!usbInterface) throw new Error('لا يوجد واجهة طابعة');

  const printerInterface = usbInterface.alternates.find(a => a.interfaceClass === 0x07)
    ?? usbInterface.alternates[0];

  const { interfaceNumber } = usbInterface;

  await device.claimInterface(interfaceNumber);

  // Find bulk OUT endpoint
  const endpoint = printerInterface.endpoints.find(e => e.direction === 'out');
  if (!endpoint) throw new Error('لا يوجد endpoint للإرسال');

  return device;
}

export async function printBytes(device: USBDevice, data: Uint8Array): Promise<void> {
  const config = device.configuration;
  if (!config) throw new Error('الجهاز مش متصل');

  const printerInterface = config.interfaces
    .flatMap(i => i.alternates)
    .find(a => a.interfaceClass === 0x07);

  if (!printerInterface) throw new Error('لا يوجد واجهة طابعة');

  const endpoint = printerInterface.endpoints.find(e => e.direction === 'out');
  if (!endpoint) throw new Error('لا يوجد endpoint');

  const endpointNumber = endpoint.endpointNumber;

  // Send in chunks (USB max packet size is typically 64 bytes for full-speed, 512 for high-speed)
  const CHUNK_SIZE = 64;
  for (let i = 0; i < data.length; i += CHUNK_SIZE) {
    const chunk = data.slice(i, i + CHUNK_SIZE);
    await device.transferOut(endpointNumber, chunk);
  }
}

export async function printReceipt(device: USBDevice, receiptBytes: Uint8Array): Promise<void> {
  await connectAndClaim(device);
  await printBytes(device, receiptBytes);
}