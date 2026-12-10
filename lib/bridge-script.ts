export const BRIDGE_DEFAULT_URL = 'http://127.0.0.1:27183';

export const LINUX_BRIDGE_DAEMON_SCRIPT = `#!/usr/bin/env node
// HAF-Lab Zero-Dependency Local Linux Companion Bridge
// Usage: node linux-bridge-daemon.mjs

import http from 'node:http';
import os from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const HOST = '127.0.0.1';
const PORT = Number(process.env.HAF_BRIDGE_PORT || 27183);
const ALLOWED_BINS = new Set(['heimdall', 'adb', 'fastboot', 'sgdisk', 'dmesg']);

function setCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

function sendJson(res, statusCode, payload) {
  setCors(res);
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

async function whichBin(bin) {
  try {
    const { stdout } = await execFileAsync('which', [bin], { timeout: 2000 });
    return stdout.trim() || true;
  } catch {
    return false;
  }
}

async function probeDevices() {
  const devices = [];
  for (const [protocol, bin, args] of [
    ['adb', 'adb', ['devices', '-l']],
    ['fastboot', 'fastboot', ['devices']],
    ['heimdall', 'heimdall', ['detect']],
  ]) {
    try {
      const { stdout } = await execFileAsync(bin, args, { timeout: 2500 });
      const lines = stdout.split(/\\r?\\n/).map((l) => l.trim()).filter(Boolean);
      for (const raw of lines) {
        if (!raw.startsWith('List of devices')) {
          devices.push({ protocol, raw });
        }
      }
    } catch {
      // Tool missing or no attached device
    }
  }
  return devices;
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    setCors(res);
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.method === 'GET' && req.url === '/health') {
    const binaries = {};
    for (const bin of ALLOWED_BINS) {
      binaries[bin] = await whichBin(bin);
    }
    const devices = await probeDevices();
    sendJson(res, 200, {
      ok: true,
      platform: os.platform(),
      arch: os.arch(),
      pid: process.pid,
      binaries,
      devices,
    });
    return;
  }

  if (req.method === 'POST' && req.url === '/exec') {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 1024 * 1024) req.destroy();
    });
    req.on('end', async () => {
      try {
        const { bin, args } = JSON.parse(body || '{}');
        if (!ALLOWED_BINS.has(bin) || !Array.isArray(args)) {
          sendJson(res, 400, { error: 'Disallowed binary or invalid args array.' });
          return;
        }
        const cleanArgs = args.map((a) => String(a));
        try {
          const { stdout, stderr } = await execFileAsync(bin, cleanArgs, { timeout: 30000 });
          sendJson(res, 200, { exitCode: 0, stdout, stderr });
        } catch (err) {
          sendJson(res, 200, {
            exitCode: typeof err.code === 'number' ? err.code : 1,
            stdout: err.stdout || '',
            stderr: err.stderr || err.message || 'Execution failed',
          });
        }
      } catch {
        sendJson(res, 400, { error: 'Invalid JSON request body.' });
      }
    });
    return;
  }

  sendJson(res, 404, { error: 'Not found' });
});

server.listen(PORT, HOST, () => {
  console.log(\`[HAF-Lab Bridge] Listening on http://\${HOST}:\${PORT}\`);
});
`;

export const UDEV_RULES_CONTENT = `# /etc/udev/rules.d/51-android.rules
# Install:
#   sudo cp 51-android.rules /etc/udev/rules.d/51-android.rules
#   sudo chmod a+r /etc/udev/rules.d/51-android.rules
#   sudo udevadm control --reload-rules && sudo udevadm trigger

# Google (Pixel / Nexus / AOSP Fastboot & ADB)
SUBSYSTEM=="usb", ATTR{idVendor}=="18d1", MODE="0666", GROUP="plugdev", TAG+="uaccess"
# Samsung (Odin / Heimdall Download Mode & MTP/ADB)
SUBSYSTEM=="usb", ATTR{idVendor}=="04e8", MODE="0666", GROUP="plugdev", TAG+="uaccess"
# OnePlus / Oppo
SUBSYSTEM=="usb", ATTR{idVendor}=="2a70", MODE="0666", GROUP="plugdev", TAG+="uaccess"
SUBSYSTEM=="usb", ATTR{idVendor}=="22d9", MODE="0666", GROUP="plugdev", TAG+="uaccess"
# Xiaomi / Redmi / POCO
SUBSYSTEM=="usb", ATTR{idVendor}=="2717", MODE="0666", GROUP="plugdev", TAG+="uaccess"
# Sony Xperia
SUBSYSTEM=="usb", ATTR{idVendor}=="0fce", MODE="0666", GROUP="plugdev", TAG+="uaccess"
# Motorola
SUBSYSTEM=="usb", ATTR{idVendor}=="22b8", MODE="0666", GROUP="plugdev", TAG+="uaccess"
# Qualcomm EDL 9008 / Diagnostic
SUBSYSTEM=="usb", ATTR{idVendor}=="05c6", MODE="0666", GROUP="plugdev", TAG+="uaccess"
`;
