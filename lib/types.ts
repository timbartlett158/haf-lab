export type WorkspaceModule = 'flasher' | 'partitions' | 'kernel' | 'logs' | 'commands';

export type TransportMode = 'webusb' | 'bridge' | 'bench';

export type ProtocolMode = 'fastboot' | 'heimdall' | 'adb' | 'disconnected';

export type ActiveSlot = 'a' | 'b' | 'none';

export type FlashSlotTarget = 'none' | 'active' | 'a' | 'b' | 'both';

export type FlashTool = 'fastboot' | 'heimdall' | 'adb';

export type LogSource = 'adb' | 'fastboot' | 'heimdall' | 'dmesg' | 'bridge';

export type LogLevel = 'INFO' | 'WARN' | 'ERR' | 'USB';

export type KconfigValue = 'y' | 'm' | 'n';

export type KconfigCategory =
  | 'Core'
  | 'Filesystem'
  | 'Networking'
  | 'Debugging'
  | 'Security'
  | 'USB/Gadget';

export interface DeviceState {
  id: string;
  label: string;
  codename: string;
  manufacturer: string;
  protocolMode: ProtocolMode;
  transport: TransportMode;
  serial: string;
  vidPid: string;
  usbBusPort: string;
  bootloaderUnlocked: boolean;
  activeSlot: ActiveSlot;
  antiRollbackIndex: number;
  batteryPercent: number;
  maxDownloadSizeBytes: number;
  kernelRelease: string;
}

export interface PartitionEntry {
  id: number;
  name: string;
  flashFilename: string;
  pitBinaryType: number;
  pitDeviceType: number;
  lbaStart: number;
  lbaCount: number;
  sectorSize: number;
  sizeBytes: number;
  filesystem: 'ext4' | 'f2fs' | 'erofs' | 'raw';
  flags: string[];
  alignmentOk: boolean;
  readOnly: boolean;
  slot: 'a' | 'b' | 'common';
}

export interface FlashPayloadItem {
  id: string;
  filename: string;
  format: 'android-boot' | 'android-sparse' | 'ext4' | 'tar-odin' | 'zip-ota' | 'raw-img';
  partition: string;
  tool: FlashTool;
  slotTarget: FlashSlotTarget;
  sizeBytes: number;
  sha256: string;
  expectedSha256: string;
  status: 'verified' | 'flashing' | 'completed' | 'failed';
  progress: number;
  isRealFile: boolean;
  fileObject?: File;
}

export interface PreFlightCheck {
  id: string;
  name: string;
  detail: string;
  status: 'PASS' | 'WARN' | 'FAIL' | 'PENDING';
  blocking: boolean;
}

export interface BootImageHeader {
  filename: string;
  source: string;
  headerVersion: number;
  pageSize: number;
  kernelSize: number;
  ramdiskSize: number;
  dtbSize: number;
  osVersionDecoded: string;
  securityPatchDecoded: string;
  boardName: string;
  kernelAddr: string;
  cmdline: string;
}

export interface KernelSymbol {
  symbol: string;
  category: KconfigCategory;
  currentValue: KconfigValue;
  targetValue: KconfigValue;
  description: string;
  dependencies?: string[];
}

export interface LogEntry {
  id: string;
  timestamp: string;
  monotonicSec: number;
  source: LogSource;
  level: LogLevel;
  rawLine: string;
  bookmarked: boolean;
}

export interface SuggestedCommand {
  command: string;
  purpose: string;
  risk: string;
}

export interface DiagnosticResult {
  id: string;
  createdAt: string;
  triggerLine: string;
  summary: string;
  rootCause: string;
  subsystem: string;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  remediationSteps: string[];
  suggestedCommands: SuggestedCommand[];
  safetyWarning: string;
}

export interface AdvisorCommand {
  command: string;
  description: string;
  risk: string;
}

export interface AdvisorMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  commands?: AdvisorCommand[];
}

export interface CommandFlagEntry {
  flag: string;
  description: string;
  caution?: string;
}

export interface CommandReferenceEntry {
  id: string;
  tool: 'heimdall' | 'fastboot' | 'adb' | 'mkbootimg' | 'udev';
  risk: 'SAFE' | 'ELEVATED' | 'DESTRUCTIVE';
  protocolModes: string[];
  summary: string;
  command: string;
  flags: CommandFlagEntry[];
  commonErrors: string[];
}
