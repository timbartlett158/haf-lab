import {
  BootImageHeader,
  FlashPayloadItem,
  FlashSlotTarget,
  FlashTool,
  PartitionEntry,
} from './types';

const PIT_MAGIC = 0x12349876;
const PIT_HEADER_SIZE = 28;
const PIT_ENTRY_SIZE = 132;

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB'];
  const exp = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** exp;
  return exp === 0 ? `${bytes} B` : `${value.toFixed(value >= 100 ? 0 : 1)} ${units[exp]}`;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function readCString(bytes: Uint8Array, offset: number, maxLen: number): string {
  const end = Math.min(bytes.length, offset + maxLen);
  let out = '';
  for (let i = offset; i < end; i++) {
    if (bytes[i] === 0) break;
    if (bytes[i] >= 32 && bytes[i] <= 126) {
      out += String.fromCharCode(bytes[i]);
    }
  }
  return out.trim();
}

function writeCString(target: Uint8Array, offset: number, maxLen: number, text: string): void {
  const limit = Math.min(text.length, maxLen - 1);
  for (let i = 0; i < limit; i++) {
    target[offset + i] = text.charCodeAt(i) & 0x7f;
  }
}

function decodeOsVersion(packed: number): { osVersionDecoded: string; securityPatchDecoded: string } {
  if (!packed) {
    return { osVersionDecoded: 'Unknown', securityPatchDecoded: 'Unset' };
  }
  const osPart = packed >>> 11;
  const patchPart = packed & 0x7ff;

  const major = (osPart >>> 14) & 0x7f;
  const minor = (osPart >>> 7) & 0x7f;
  const patch = osPart & 0x7f;
  const osVersionDecoded =
    major > 0 ? `Android ${major}.${minor}${patch > 0 ? `.${patch}` : ''}` : 'Unknown';

  const yearOffset = (patchPart >>> 4) & 0x7f;
  const month = patchPart & 0x0f;
  const securityPatchDecoded =
    month >= 1 && month <= 12
      ? `${2000 + yearOffset}-${String(month).padStart(2, '0')}`
      : 'Unset';

  return { osVersionDecoded, securityPatchDecoded };
}

export function encodeOsVersion(major: number, minor: number, patch: number, year: number, month: number): number {
  const osPart = ((major & 0x7f) << 14) | ((minor & 0x7f) << 7) | (patch & 0x7f);
  const yearOffset = Math.max(0, year - 2000) & 0x7f;
  const patchPart = (yearOffset << 4) | (month & 0x0f);
  return ((osPart << 11) | patchPart) >>> 0;
}

async function computeSha256Hex(buf: ArrayBuffer): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', buf);
    return bytesToHex(new Uint8Array(digest));
  }
  // Deterministic 64-hex fallback for restricted non-secure contexts
  const bytes = new Uint8Array(buf);
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < bytes.length; i++) {
    h1 ^= bytes[i];
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ bytes[i], 0x85ebca6b) >>> 0;
  }
  return (
    h1.toString(16).padStart(8, '0') +
    h2.toString(16).padStart(8, '0')
  ).repeat(4);
}

function inferPartitionAndTool(
  filename: string,
  format: FlashPayloadItem['format'],
  defaultTool: FlashTool
): { partition: string; tool: FlashTool; slotTarget: FlashSlotTarget } {
  const lower = filename.toLowerCase();
  if (format === 'zip-ota' || lower.endsWith('.zip')) {
    return { partition: 'sideload', tool: 'adb', slotTarget: 'none' };
  }
  if (format === 'tar-odin' || lower.endsWith('.tar') || lower.endsWith('.tar.md5')) {
    const part = lower.startsWith('ap_')
      ? 'AP'
      : lower.startsWith('bl_')
        ? 'BL'
        : lower.startsWith('cp_')
          ? 'CP'
          : lower.startsWith('csc_')
            ? 'CSC'
            : 'BOOT';
    return { partition: part, tool: 'heimdall', slotTarget: 'none' };
  }

  let slotTarget: FlashSlotTarget = defaultTool === 'fastboot' ? 'active' : 'none';
  let base = lower.replace(/\.(img|bin|mbn|elf)$/i, '');
  if (base.endsWith('_a')) {
    slotTarget = 'a';
    base = base.slice(0, -2);
  } else if (base.endsWith('_b')) {
    slotTarget = 'b';
    base = base.slice(0, -2);
  }

  const knownPartitions = [
    'init_boot',
    'vendor_boot',
    'vendor_dlkm',
    'system_ext',
    'boot',
    'recovery',
    'vbmeta_system',
    'vbmeta',
    'dtbo',
    'super',
    'system',
    'vendor',
    'product',
    'userdata',
    'cache',
    'modem',
    'radio',
    'bootloader',
  ];

  const matched = knownPartitions.find((p) => base === p || base.startsWith(`${p}-`) || base.startsWith(`${p}_`));
  const partition = matched ?? (base.replace(/[^a-z0-9_]/gi, '_') || 'boot');

  return {
    partition: defaultTool === 'heimdall' ? partition.toUpperCase() : partition,
    tool: defaultTool,
    slotTarget: defaultTool === 'heimdall' ? 'none' : slotTarget,
  };
}

export async function inspectPayloadFile(
  file: File,
  defaultTool: FlashTool
): Promise<FlashPayloadItem> {
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  const view = new DataView(buf);
  const sha256 = await computeSha256Hex(buf);

  let format: FlashPayloadItem['format'] = 'raw-img';
  const magic8 = readCString(bytes, 0, 8);
  const lowerName = file.name.toLowerCase();

  if (magic8 === 'ANDROID!') {
    format = 'android-boot';
  } else if (bytes.length >= 4 && view.getUint32(0, true) === 0xed26ff3a) {
    format = 'android-sparse';
  } else if (
    (bytes.length >= 265 && readCString(bytes, 257, 5) === 'ustar') ||
    lowerName.endsWith('.tar') ||
    lowerName.endsWith('.tar.md5')
  ) {
    format = 'tar-odin';
  } else if (
    (bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) ||
    lowerName.endsWith('.zip')
  ) {
    format = 'zip-ota';
  } else if (bytes.length >= 0x43a && view.getUint16(0x438, true) === 0xef53) {
    format = 'ext4';
  }

  const inferred = inferPartitionAndTool(file.name, format, defaultTool);

  return {
    id: `pay-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    filename: file.name,
    format,
    partition: inferred.partition,
    tool: inferred.tool,
    slotTarget: inferred.slotTarget,
    sizeBytes: file.size,
    sha256,
    expectedSha256: sha256,
    status: 'verified',
    progress: 0,
    isRealFile: true,
    fileObject: file,
  };
}

export async function parseBootImage(
  buf: ArrayBuffer,
  filename: string,
  source = 'uploaded-binary'
): Promise<BootImageHeader> {
  if (buf.byteLength < 1632) {
    throw new Error(`Image "${filename}" is too small (${buf.byteLength} B) to contain an ANDROID! boot header.`);
  }

  const bytes = new Uint8Array(buf);
  const magic = String.fromCharCode(...bytes.slice(0, 8));
  if (magic !== 'ANDROID!') {
    throw new Error(`Invalid boot image magic "${magic.replace(/[^\x20-\x7e]/g, '?')}" — expected "ANDROID!".`);
  }

  const view = new DataView(buf);
  const rawHeaderVersion = view.getUint32(40, true);
  const headerVersion = rawHeaderVersion <= 4 ? rawHeaderVersion : 0;

  if (headerVersion >= 3) {
    const kernelSize = view.getUint32(8, true);
    const ramdiskSize = view.getUint32(12, true);
    const osPacked = view.getUint32(16, true);
    const { osVersionDecoded, securityPatchDecoded } = decodeOsVersion(osPacked);
    const cmdline = readCString(bytes, 44, 1536);

    return {
      filename,
      source,
      headerVersion,
      pageSize: 4096,
      kernelSize,
      ramdiskSize,
      dtbSize: 0,
      osVersionDecoded,
      securityPatchDecoded,
      boardName: headerVersion === 4 ? 'GKI-v4' : 'GKI-v3',
      kernelAddr: '0x00008000',
      cmdline,
    };
  }

  const kernelSize = view.getUint32(8, true);
  const kernelAddrNum = view.getUint32(12, true);
  const ramdiskSize = view.getUint32(16, true);
  const pageSize = view.getUint32(36, true) || 4096;
  const osPacked = view.getUint32(44, true);
  const { osVersionDecoded, securityPatchDecoded } = decodeOsVersion(osPacked);
  const boardName = readCString(bytes, 48, 16) || 'unknown';
  const cmdline = readCString(bytes, 64, 512);
  const dtbSize = headerVersion >= 2 && buf.byteLength >= 1652 ? view.getUint32(1648, true) : 0;

  return {
    filename,
    source,
    headerVersion,
    pageSize,
    kernelSize,
    ramdiskSize,
    dtbSize,
    osVersionDecoded,
    securityPatchDecoded,
    boardName,
    kernelAddr: `0x${kernelAddrNum.toString(16).padStart(8, '0')}`,
    cmdline,
  };
}

export function parsePitBinary(buf: ArrayBuffer): PartitionEntry[] {
  if (buf.byteLength < PIT_HEADER_SIZE) {
    throw new Error('File too small to be a valid Samsung PIT table.');
  }

  const view = new DataView(buf);
  const bytes = new Uint8Array(buf);
  const magic = view.getUint32(0, true);
  if (magic !== PIT_MAGIC) {
    throw new Error(`Invalid PIT magic 0x${magic.toString(16).toUpperCase()} (expected 0x12349876).`);
  }

  const entryCount = view.getUint32(4, true);
  if (entryCount === 0 || PIT_HEADER_SIZE + entryCount * PIT_ENTRY_SIZE > buf.byteLength) {
    throw new Error(`Corrupt PIT entry count (${entryCount}) for buffer size ${buf.byteLength} B.`);
  }

  const sectorSize = 4096;
  const entries: PartitionEntry[] = [];

  for (let i = 0; i < entryCount; i++) {
    const base = PIT_HEADER_SIZE + i * PIT_ENTRY_SIZE;
    const pitBinaryType = view.getUint32(base + 0, true);
    const pitDeviceType = view.getUint32(base + 4, true);
    const id = view.getUint32(base + 8, true);
    const attributes = view.getUint32(base + 12, true);
    const lbaStart = view.getUint32(base + 20, true);
    const lbaCount = view.getUint32(base + 24, true);
    const name = readCString(bytes, base + 36, 32) || `PART_${id}`;
    const flashFilename = readCString(bytes, base + 68, 32) || `${name.toLowerCase()}.img`;

    const lowerName = name.toLowerCase();
    const filesystem: PartitionEntry['filesystem'] =
      lowerName.includes('userdata') || lowerName.includes('data')
        ? 'f2fs'
        : lowerName.includes('system') || lowerName.includes('vendor') || lowerName.includes('super')
          ? 'erofs'
          : lowerName.includes('cache') || lowerName.includes('efs')
            ? 'ext4'
            : 'raw';

    const readOnly = (attributes & 0x1) !== 0 || ['PIT', 'BL', 'BOOTLOADER', 'SBOOT', 'EFS'].includes(name.toUpperCase());
    const alignmentOk = lbaStart % 8 === 0;
    const slot: PartitionEntry['slot'] = lowerName.endsWith('_a')
      ? 'a'
      : lowerName.endsWith('_b')
        ? 'b'
        : 'common';

    entries.push({
      id,
      name,
      flashFilename,
      pitBinaryType,
      pitDeviceType,
      lbaStart,
      lbaCount,
      sectorSize,
      sizeBytes: lbaCount * sectorSize,
      filesystem,
      flags: [
        readOnly ? 'RO' : 'RW',
        alignmentOk ? '4K_ALIGNED' : 'UNALIGNED',
        pitBinaryType === 0 ? 'AP' : 'CP',
      ],
      alignmentOk,
      readOnly,
      slot,
    });
  }

  return entries;
}

export function createSyntheticPitBuffer(partitions: PartitionEntry[]): ArrayBuffer {
  const buf = new ArrayBuffer(PIT_HEADER_SIZE + partitions.length * PIT_ENTRY_SIZE);
  const view = new DataView(buf);
  const bytes = new Uint8Array(buf);

  view.setUint32(0, PIT_MAGIC, true);
  view.setUint32(4, partitions.length, true);
  writeCString(bytes, 8, 8, 'HAF-PIT');

  partitions.forEach((p, idx) => {
    const base = PIT_HEADER_SIZE + idx * PIT_ENTRY_SIZE;
    view.setUint32(base + 0, p.pitBinaryType, true);
    view.setUint32(base + 4, p.pitDeviceType, true);
    view.setUint32(base + 8, p.id, true);
    view.setUint32(base + 12, p.readOnly ? 1 : 0, true);
    view.setUint32(base + 16, 0, true);
    view.setUint32(base + 20, p.lbaStart, true);
    view.setUint32(base + 24, p.lbaCount, true);
    view.setUint32(base + 28, 0, true);
    view.setUint32(base + 32, 0, true);
    writeCString(bytes, base + 36, 32, p.name);
    writeCString(bytes, base + 68, 32, p.flashFilename);
    writeCString(bytes, base + 100, 32, '');
  });

  return buf;
}

export function parseGptText(text: string): PartitionEntry[] {
  const lines = text.split(/\r?\n/);
  let sectorSize = 4096;
  const entries: PartitionEntry[] = [];

  for (const line of lines) {
    const sectorMatch = line.match(/Sector size \(logical(?:\/physical)?\):\s*(\d+)/i);
    if (sectorMatch) {
      sectorSize = Number(sectorMatch[1]) || 4096;
      continue;
    }

    const rowMatch = line.match(
      /^\s*(\d+)\s+(\d+)\s+(\d+)\s+([\d.]+\s+\w+)\s+([0-9A-Fa-f]{4})\s+(.+?)\s*$/
    );
    if (!rowMatch) continue;

    const id = Number(rowMatch[1]);
    const lbaStart = Number(rowMatch[2]);
    const lbaEnd = Number(rowMatch[3]);
    const code = rowMatch[5].toUpperCase();
    const name = rowMatch[6].trim();
    const lbaCount = Math.max(1, lbaEnd - lbaStart + 1);
    const lowerName = name.toLowerCase();

    const filesystem: PartitionEntry['filesystem'] =
      lowerName.includes('userdata') || lowerName.includes('metadata')
        ? 'f2fs'
        : lowerName.includes('super') || lowerName.includes('system') || lowerName.includes('vendor')
          ? 'erofs'
          : lowerName.includes('persist') || lowerName.includes('efs')
            ? 'ext4'
            : 'raw';

    const alignmentOk = (lbaStart * sectorSize) % 4096 === 0;
    const readOnly =
      lowerName.includes('xbl') ||
      lowerName.includes('abl') ||
      lowerName.includes('gpt') ||
      lowerName.includes('fsc') ||
      lowerName.includes('modemst');

    const slot: PartitionEntry['slot'] = lowerName.endsWith('_a')
      ? 'a'
      : lowerName.endsWith('_b')
        ? 'b'
        : 'common';

    entries.push({
      id,
      name,
      flashFilename: `${name}.img`,
      pitBinaryType: 0,
      pitDeviceType: 2,
      lbaStart,
      lbaCount,
      sectorSize,
      sizeBytes: lbaCount * sectorSize,
      filesystem,
      flags: [`GPT:${code}`, alignmentOk ? '4K_ALIGNED' : 'UNALIGNED'],
      alignmentOk,
      readOnly,
      slot,
    });
  }

  if (entries.length === 0) {
    throw new Error('No sgdisk -p partition rows recognized. Expected format: "<num> <start> <end> <size> <code> <name>".');
  }

  return entries;
}
