import { encodeOsVersion, parseBootImage } from './parsers';
import {
  BootImageHeader,
  DeviceState,
  FlashPayloadItem,
  LogEntry,
  PartitionEntry,
} from './types';

export interface BenchProfile {
  device: DeviceState;
  partitions: PartitionEntry[];
  sampleQueue: FlashPayloadItem[];
  sampleLogs: LogEntry[];
  bootPreset: {
    filename: string;
    headerVersion: number;
    pageSize: number;
    kernelSize: number;
    ramdiskSize: number;
    dtbSize: number;
    osMajor: number;
    osMinor: number;
    patchYear: number;
    patchMonth: number;
    boardName: string;
    kernelAddr: number;
    cmdline: string;
  };
}

export const BENCH_PROFILES: BenchProfile[] = [
  {
    device: {
      id: 'pixel-oriole-fastboot',
      label: 'Google Pixel 6 (oriole)',
      codename: 'oriole',
      manufacturer: 'Google',
      protocolMode: 'fastboot',
      transport: 'bench',
      serial: '1A231FDF600482',
      vidPid: '18d1:4ee0',
      usbBusPort: 'Bench Profile (Bus 001 Port 004)',
      bootloaderUnlocked: true,
      activeSlot: 'a',
      antiRollbackIndex: 4,
      batteryPercent: 86,
      maxDownloadSizeBytes: 261095424,
      kernelRelease: '5.10.177-android13-4-g8b12c',
    },
    partitions: [
      {
        id: 1,
        name: 'abl_a',
        flashFilename: 'abl.img',
        pitBinaryType: 0,
        pitDeviceType: 2,
        lbaStart: 2048,
        lbaCount: 4096,
        sectorSize: 4096,
        sizeBytes: 16 * 1024 * 1024,
        filesystem: 'raw',
        flags: ['RO', '4K_ALIGNED', 'SLOT_A'],
        alignmentOk: true,
        readOnly: true,
        slot: 'a',
      },
      {
        id: 2,
        name: 'boot_a',
        flashFilename: 'boot.img',
        pitBinaryType: 0,
        pitDeviceType: 2,
        lbaStart: 6144,
        lbaCount: 16384,
        sectorSize: 4096,
        sizeBytes: 64 * 1024 * 1024,
        filesystem: 'raw',
        flags: ['RW', '4K_ALIGNED', 'SLOT_A'],
        alignmentOk: true,
        readOnly: false,
        slot: 'a',
      },
      {
        id: 3,
        name: 'init_boot_a',
        flashFilename: 'init_boot.img',
        pitBinaryType: 0,
        pitDeviceType: 2,
        lbaStart: 22528,
        lbaCount: 2048,
        sectorSize: 4096,
        sizeBytes: 8 * 1024 * 1024,
        filesystem: 'raw',
        flags: ['RW', '4K_ALIGNED', 'SLOT_A'],
        alignmentOk: true,
        readOnly: false,
        slot: 'a',
      },
      {
        id: 4,
        name: 'vbmeta_a',
        flashFilename: 'vbmeta.img',
        pitBinaryType: 0,
        pitDeviceType: 2,
        lbaStart: 24576,
        lbaCount: 256,
        sectorSize: 4096,
        sizeBytes: 1024 * 1024,
        filesystem: 'raw',
        flags: ['RW', '4K_ALIGNED', 'AVB2'],
        alignmentOk: true,
        readOnly: false,
        slot: 'a',
      },
      {
        id: 5,
        name: 'super',
        flashFilename: 'super.img',
        pitBinaryType: 0,
        pitDeviceType: 2,
        lbaStart: 26624,
        lbaCount: 2097152,
        sectorSize: 4096,
        sizeBytes: 8 * 1024 * 1024 * 1024,
        filesystem: 'erofs',
        flags: ['RW', 'DYNAMIC_LP', '4K_ALIGNED'],
        alignmentOk: true,
        readOnly: false,
        slot: 'common',
      },
      {
        id: 6,
        name: 'userdata',
        flashFilename: 'userdata.img',
        pitBinaryType: 0,
        pitDeviceType: 2,
        lbaStart: 2123776,
        lbaCount: 4194304,
        sectorSize: 4096,
        sizeBytes: 16 * 1024 * 1024 * 1024,
        filesystem: 'f2fs',
        flags: ['RW', 'FBE', '4K_ALIGNED'],
        alignmentOk: true,
        readOnly: false,
        slot: 'common',
      },
    ],
    sampleQueue: [
      {
        id: 'bench-boot-oriole',
        filename: 'boot-oriole-gki.img',
        format: 'android-boot',
        partition: 'boot',
        tool: 'fastboot',
        slotTarget: 'a',
        sizeBytes: 64 * 1024 * 1024,
        sha256: '4f8b92a1e47c0c1f3b7d9e41092a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c',
        expectedSha256: '4f8b92a1e47c0c1f3b7d9e41092a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c',
        status: 'verified',
        progress: 0,
        isRealFile: false,
      },
      {
        id: 'bench-vbmeta-oriole',
        filename: 'vbmeta.img',
        format: 'raw-img',
        partition: 'vbmeta',
        tool: 'fastboot',
        slotTarget: 'a',
        sizeBytes: 4096,
        sha256: '9b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c',
        expectedSha256: '9b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c',
        status: 'verified',
        progress: 0,
        isRealFile: false,
      },
    ],
    sampleLogs: [
      {
        id: 'log-o-1',
        timestamp: '07:00:01.102',
        monotonicSec: 12.102,
        source: 'dmesg',
        level: 'USB',
        rawLine: 'usb 1-4: New USB device found, idVendor=18d1, idProduct=4ee0, bcdDevice= 1.00',
        bookmarked: false,
      },
      {
        id: 'log-o-2',
        timestamp: '07:00:01.418',
        monotonicSec: 12.418,
        source: 'fastboot',
        level: 'INFO',
        rawLine: 'getvar:current-slot -> OKAY a | getvar:unlocked -> OKAY yes | max-download-size -> 0x0f900000',
        bookmarked: false,
      },
      {
        id: 'log-o-3',
        timestamp: '07:00:02.044',
        monotonicSec: 13.044,
        source: 'fastboot',
        level: 'WARN',
        rawLine: 'WARNING: vbmeta verification enabled; flash with --disable-verity --disable-verification for unsigned boot.',
        bookmarked: false,
      },
    ],
    bootPreset: {
      filename: 'boot-oriole-gki.img',
      headerVersion: 4,
      pageSize: 4096,
      kernelSize: 28 * 1024 * 1024,
      ramdiskSize: 4 * 1024 * 1024,
      dtbSize: 0,
      osMajor: 14,
      osMinor: 0,
      patchYear: 2025,
      patchMonth: 3,
      boardName: 'oriole',
      kernelAddr: 0x00008000,
      cmdline: 'console=ttySAC0,115200n8 earlycon=exynos4210,0x10A00000 androidboot.hardware=oriole',
    },
  },
  {
    device: {
      id: 'samsung-b0q-heimdall',
      label: 'Samsung Galaxy S22 Ultra (b0q)',
      codename: 'b0q',
      manufacturer: 'Samsung',
      protocolMode: 'heimdall',
      transport: 'bench',
      serial: 'R5CT309ABCD',
      vidPid: '04e8:685d',
      usbBusPort: 'Bench Profile (Bus 001 Port 002)',
      bootloaderUnlocked: true,
      activeSlot: 'none',
      antiRollbackIndex: 7,
      batteryPercent: 74,
      maxDownloadSizeBytes: 536870912,
      kernelRelease: '5.10.168-qgki-g21b9d',
    },
    partitions: [
      {
        id: 1,
        name: 'PIT',
        flashFilename: 'b0q_eur_openx.pit',
        pitBinaryType: 0,
        pitDeviceType: 8,
        lbaStart: 0,
        lbaCount: 256,
        sectorSize: 4096,
        sizeBytes: 1024 * 1024,
        filesystem: 'raw',
        flags: ['RO', '4K_ALIGNED', 'AP'],
        alignmentOk: true,
        readOnly: true,
        slot: 'common',
      },
      {
        id: 2,
        name: 'BOOT',
        flashFilename: 'boot.img',
        pitBinaryType: 0,
        pitDeviceType: 8,
        lbaStart: 2048,
        lbaCount: 24576,
        sectorSize: 4096,
        sizeBytes: 96 * 1024 * 1024,
        filesystem: 'raw',
        flags: ['RW', '4K_ALIGNED', 'AP'],
        alignmentOk: true,
        readOnly: false,
        slot: 'common',
      },
      {
        id: 3,
        name: 'RECOVERY',
        flashFilename: 'recovery.img',
        pitBinaryType: 0,
        pitDeviceType: 8,
        lbaStart: 26624,
        lbaCount: 24576,
        sectorSize: 4096,
        sizeBytes: 96 * 1024 * 1024,
        filesystem: 'raw',
        flags: ['RW', '4K_ALIGNED', 'AP'],
        alignmentOk: true,
        readOnly: false,
        slot: 'common',
      },
      {
        id: 4,
        name: 'VBMETA',
        flashFilename: 'vbmeta.img',
        pitBinaryType: 0,
        pitDeviceType: 8,
        lbaStart: 51200,
        lbaCount: 256,
        sectorSize: 4096,
        sizeBytes: 1024 * 1024,
        filesystem: 'raw',
        flags: ['RW', '4K_ALIGNED', 'AP'],
        alignmentOk: true,
        readOnly: false,
        slot: 'common',
      },
      {
        id: 5,
        name: 'SUPER',
        flashFilename: 'super.img',
        pitBinaryType: 0,
        pitDeviceType: 8,
        lbaStart: 53248,
        lbaCount: 2621440,
        sectorSize: 4096,
        sizeBytes: 10 * 1024 * 1024 * 1024,
        filesystem: 'erofs',
        flags: ['RW', '4K_ALIGNED', 'AP'],
        alignmentOk: true,
        readOnly: false,
        slot: 'common',
      },
    ],
    sampleQueue: [
      {
        id: 'bench-boot-b0q',
        filename: 'boot.img',
        format: 'android-boot',
        partition: 'BOOT',
        tool: 'heimdall',
        slotTarget: 'none',
        sizeBytes: 96 * 1024 * 1024,
        sha256: 'a1b2c3d4e5f60718293a4b5c6d7e8f90123456789abcdef0123456789abcdef0',
        expectedSha256: 'a1b2c3d4e5f60718293a4b5c6d7e8f90123456789abcdef0123456789abcdef0',
        status: 'verified',
        progress: 0,
        isRealFile: false,
      },
    ],
    sampleLogs: [
      {
        id: 'log-s-1',
        timestamp: '07:01:10.015',
        monotonicSec: 45.015,
        source: 'dmesg',
        level: 'USB',
        rawLine: 'usb 1-2: Product: SAMSUNG_Android, idVendor=04e8, idProduct=685d (Odin/Download)',
        bookmarked: false,
      },
      {
        id: 'log-s-2',
        timestamp: '07:01:10.502',
        monotonicSec: 45.502,
        source: 'heimdall',
        level: 'ERR',
        rawLine: 'ERROR: Claiming interface failed! (LIBUSB_ERROR_BUSY - kernel cdc_acm holding interface 0)',
        bookmarked: true,
      },
    ],
    bootPreset: {
      filename: 'boot-b0q.img',
      headerVersion: 2,
      pageSize: 4096,
      kernelSize: 34 * 1024 * 1024,
      ramdiskSize: 6 * 1024 * 1024,
      dtbSize: 1572864,
      osMajor: 14,
      osMinor: 0,
      patchYear: 2025,
      patchMonth: 2,
      boardName: 'taro',
      kernelAddr: 0x10008000,
      cmdline: 'console=ttyMSM0,115200n8 androidboot.hardware=qcom androidboot.selinux=permissive',
    },
  },
];

export async function loadBenchBootHeader(profile: BenchProfile): Promise<BootImageHeader | null> {
  const p = profile.bootPreset;
  const buf = new ArrayBuffer(2048);
  const bytes = new Uint8Array(buf);
  const view = new DataView(buf);

  const magic = 'ANDROID!';
  for (let i = 0; i < magic.length; i++) {
    bytes[i] = magic.charCodeAt(i);
  }

  const osPacked = encodeOsVersion(p.osMajor, p.osMinor, 0, p.patchYear, p.patchMonth);

  if (p.headerVersion >= 3) {
    view.setUint32(8, p.kernelSize, true);
    view.setUint32(12, p.ramdiskSize, true);
    view.setUint32(16, osPacked, true);
    view.setUint32(20, 1580, true);
    view.setUint32(40, p.headerVersion, true);
    for (let i = 0; i < Math.min(p.cmdline.length, 1535); i++) {
      bytes[44 + i] = p.cmdline.charCodeAt(i) & 0x7f;
    }
  } else {
    view.setUint32(8, p.kernelSize, true);
    view.setUint32(12, p.kernelAddr, true);
    view.setUint32(16, p.ramdiskSize, true);
    view.setUint32(36, p.pageSize, true);
    view.setUint32(40, p.headerVersion, true);
    view.setUint32(44, osPacked, true);
    for (let i = 0; i < Math.min(p.boardName.length, 15); i++) {
      bytes[48 + i] = p.boardName.charCodeAt(i) & 0x7f;
    }
    for (let i = 0; i < Math.min(p.cmdline.length, 511); i++) {
      bytes[64 + i] = p.cmdline.charCodeAt(i) & 0x7f;
    }
    if (p.headerVersion >= 2) {
      view.setUint32(1648, p.dtbSize, true);
    }
  }

  return parseBootImage(buf, p.filename, 'bench-synthetic');
}
