import {spawn, type ChildProcessByStdio} from 'node:child_process'
import type {Writable} from 'node:stream'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

/**
 * Windows Terminal / ConEmu taskbar progress via OSC 9;4 escape sequences.
 * state: 0 = hidden, 1 = normal, 2 = error, 3 = indeterminate
 */
export function formatOsc94(state: 0 | 1 | 2 | 3, percent = 0): string {
  const clamped = Math.max(0, Math.min(100, Math.round(Number.isFinite(percent) ? percent : 0)))
  return `\x1b]9;4;${state};${clamped}\x07`
}

const WIN32_HELPER_PS1 = `param([uint32]$ParentPid, [string]$IcoPath)
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class JsDwWin {
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool FreeConsole();
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool AttachConsole(uint dwProcessId);
    [DllImport("kernel32.dll")] static extern IntPtr GetConsoleWindow();
    [DllImport("kernel32.dll", CharSet = CharSet.Auto, SetLastError = true)]
    static extern IntPtr CreateFile(string name, uint access, uint share, IntPtr sec, uint disp, uint flags, IntPtr tmpl);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool GetConsoleMode(IntPtr h, out uint mode);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool SetConsoleMode(IntPtr h, uint mode);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool CloseHandle(IntPtr h);
    [DllImport("user32.dll", CharSet = CharSet.Auto)] static extern IntPtr SendMessage(IntPtr hWnd, int Msg, IntPtr wParam, IntPtr lParam);
    [DllImport("user32.dll", CharSet = CharSet.Auto, SetLastError = true)] static extern IntPtr LoadImage(IntPtr hInst, string lpszName, uint uType, int cxDesired, int cyDesired, uint fuLoad);
    [DllImport("user32.dll")] static extern bool DestroyIcon(IntPtr hIcon);
    [ComImport, Guid("ea1afb91-9e28-4b86-90e9-9e9f8a5eefaf"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface ITaskbarList3 {
        [PreserveSig] int HrInit();
        [PreserveSig] int AddTab(IntPtr hwnd);
        [PreserveSig] int DeleteTab(IntPtr hwnd);
        [PreserveSig] int ActivateTab(IntPtr hwnd);
        [PreserveSig] int SetActiveAlt(IntPtr hwnd);
        [PreserveSig] int MarkFullscreenWindow(IntPtr hwnd, [MarshalAs(UnmanagedType.Bool)] bool fFullscreen);
        [PreserveSig] int SetProgressValue(IntPtr hwnd, UInt64 ullCompleted, UInt64 ullTotal);
        [PreserveSig] int SetProgressState(IntPtr hwnd, int tbpFlags);
    }
    [ComImport, Guid("56fdf344-fd6d-11d0-958a-006097c9a090")]
    class TaskbarInstance {}
    static IntPtr _hwnd;
    static IntPtr _conIn = new IntPtr(-1);
    static uint _origInMode;
    static bool _savedInMode;
    static ITaskbarList3 _tb;
    static IntPtr _bigIcon;
    static IntPtr _smallIcon;
    const uint ENABLE_MOUSE_INPUT = 0x0010;
    const uint ENABLE_QUICK_EDIT_MODE = 0x0040;
    const uint ENABLE_EXTENDED_FLAGS = 0x0080;
    public static bool Init(uint pid) {
        FreeConsole();
        bool ok = AttachConsole(pid);
        _hwnd = GetConsoleWindow();
        if (ok) {
            try {
                // Open CONIN$ directly so redirected stdin pipe does not hide the console input handle
                IntPtr hIn = CreateFile("CONIN$", 0xC0000000u, 3u, IntPtr.Zero, 3u, 0u, IntPtr.Zero);
                if (hIn != new IntPtr(-1) && GetConsoleMode(hIn, out _origInMode)) {
                    _conIn = hIn;
                    _savedInMode = true;
                    uint nextMode = (_origInMode & ~ENABLE_QUICK_EDIT_MODE) | ENABLE_EXTENDED_FLAGS | ENABLE_MOUSE_INPUT;
                    SetConsoleMode(hIn, nextMode);
                } else if (hIn != new IntPtr(-1)) {
                    CloseHandle(hIn);
                }
            } catch {}
        }
        try {
            _tb = (ITaskbarList3)new TaskbarInstance();
            _tb.HrInit();
        } catch { _tb = null; }
        return ok && _hwnd != IntPtr.Zero;
    }
    public static void SetIcon(string path) {
        if (_hwnd == IntPtr.Zero || string.IsNullOrEmpty(path)) return;
        IntPtr nextBig = LoadImage(IntPtr.Zero, path, 1, 256, 256, 0x10);
        IntPtr nextSmall = LoadImage(IntPtr.Zero, path, 1, 32, 32, 0x10);
        if (nextBig != IntPtr.Zero) {
            SendMessage(_hwnd, 0x80, (IntPtr)1, nextBig);
            if (_bigIcon != IntPtr.Zero) DestroyIcon(_bigIcon);
            _bigIcon = nextBig;
        }
        if (nextSmall != IntPtr.Zero) {
            SendMessage(_hwnd, 0x80, (IntPtr)0, nextSmall);
            if (_smallIcon != IntPtr.Zero) DestroyIcon(_smallIcon);
            _smallIcon = nextSmall;
        }
    }
    public static void SetState(int state) {
        if (_hwnd == IntPtr.Zero || _tb == null) return;
        _tb.SetProgressState(_hwnd, state);
    }
    public static void SetProgress(ulong val, ulong max) {
        if (_hwnd == IntPtr.Zero || _tb == null) return;
        _tb.SetProgressState(_hwnd, 2);
        _tb.SetProgressValue(_hwnd, val, max);
    }
    public static void Cleanup() {
        try { if (_savedInMode && _conIn != new IntPtr(-1)) SetConsoleMode(_conIn, _origInMode); } catch {}
        if (_conIn != new IntPtr(-1)) { CloseHandle(_conIn); _conIn = new IntPtr(-1); }
        try { if (_hwnd != IntPtr.Zero && _tb != null) _tb.SetProgressState(_hwnd, 0); } catch {}
        if (_bigIcon != IntPtr.Zero) { DestroyIcon(_bigIcon); _bigIcon = IntPtr.Zero; }
        if (_smallIcon != IntPtr.Zero) { DestroyIcon(_smallIcon); _smallIcon = IntPtr.Zero; }
    }
}
"@
if (-not [JsDwWin]::Init($ParentPid)) { exit 0 }
if ($IcoPath -and (Test-Path $IcoPath)) { [JsDwWin]::SetIcon($IcoPath) }
while ($true) {
    $line = [Console]::In.ReadLine()
    if ($null -eq $line -or $line -eq 'Q') { break }
    if ($line -eq 'C') { [JsDwWin]::SetState(0) }
    elseif ($line -eq 'I') { [JsDwWin]::SetState(1) }
    elseif ($line -eq 'E') { [JsDwWin]::SetState(4); [JsDwWin]::SetProgress(100, 100); [JsDwWin]::SetState(4) }
    elseif ($line.StartsWith('P ')) {
        [ulong]$v = 0
        if ([ulong]::TryParse($line.Substring(2).Trim(), [ref]$v)) {
            if ($v -gt 100) { $v = 100 }
            [JsDwWin]::SetProgress($v, 100)
        }
    }
    elseif ($line.StartsWith('ICON ')) {
        $p = $line.Substring(5).Trim()
        if ($p -and (Test-Path $p)) { [JsDwWin]::SetIcon($p) }
    }
}
[JsDwWin]::Cleanup()
`

let exitHookRegistered = false
let winHelper: ChildProcessByStdio<Writable, null, null> | undefined
let winHelperScriptPath: string | undefined
let winHelperFailed = false
let lastWinIconPath: string | undefined

function isWindowsTerminal(): boolean {
  return Boolean(process.env.WT_SESSION)
}

function shouldUseWin32Helper(): boolean {
  return process.platform === 'win32' && Boolean(process.stdout.isTTY) && !isWindowsTerminal() && !winHelperFailed
}

function ensureWin32Helper(initialIconPath?: string): ChildProcessByStdio<Writable, null, null> | undefined {
  if (!shouldUseWin32Helper()) return undefined
  if (winHelper && !winHelper.killed && winHelper.exitCode === null) return winHelper

  try {
    const scriptPath = path.join(os.tmpdir(), `jsdw-tb-${process.pid}.ps1`)
    fs.writeFileSync(scriptPath, WIN32_HELPER_PS1, 'utf8')
    winHelperScriptPath = scriptPath

    const args = [
      '-NoProfile',
      '-NonInteractive',
      '-ExecutionPolicy',
      'Bypass',
      '-File',
      scriptPath,
      '-ParentPid',
      String(process.pid),
    ]
    if (initialIconPath) args.push('-IcoPath', initialIconPath)

    const child = spawn('powershell.exe', args, {
      stdio: ['pipe', 'ignore', 'ignore'],
      windowsHide: true,
    })
    child.on('error', () => {
      winHelperFailed = true
      winHelper = undefined
    })
    child.on('close', () => {
      winHelper = undefined
      if (winHelperScriptPath) {
        try {
          fs.rmSync(winHelperScriptPath, {force: true})
        } catch {
          // ignore cleanup errors
        }
        winHelperScriptPath = undefined
      }
    })
    child.stdin.on('error', () => {
      // ignore EPIPE if helper exited early
    })
    child.unref()
    winHelper = child
    return child
  } catch {
    winHelperFailed = true
    return undefined
  }
}

function sendWinCommand(cmd: string): void {
  if (!shouldUseWin32Helper()) return
  const child = ensureWin32Helper(lastWinIconPath)
  if (!child || !child.stdin.writable) return
  try {
    child.stdin.write(`${cmd}\n`)
  } catch {
    // ignore broken pipe
  }
}

function writeOsc(seq: string): void {
  if (!process.stdout.isTTY) return
  try {
    process.stdout.write(seq)
  } catch {
    // best-effort terminal UI enhancement
  }
}

export function ensureTaskbarCleanup(): void {
  if (exitHookRegistered || !process.stdout.isTTY) return
  exitHookRegistered = true
  process.on('exit', () => {
    writeOsc(formatOsc94(0, 0))
    if (winHelper && !winHelper.killed && winHelper.stdin.writable) {
      try {
        winHelper.stdin.write('Q\n')
        winHelper.stdin.end()
      } catch {
        // ignore
      }
    }
    if (winHelperScriptPath) {
      try {
        fs.rmSync(winHelperScriptPath, {force: true})
      } catch {
        // ignore
      }
    }
  })
}

export function setTaskbarIcon(iconPath?: string): void {
  if (!iconPath || !shouldUseWin32Helper()) return
  lastWinIconPath = iconPath
  ensureTaskbarCleanup()
  if (winHelper && !winHelper.killed && winHelper.stdin.writable) {
    sendWinCommand(`ICON ${iconPath}`)
  } else {
    ensureWin32Helper(iconPath)
  }
}

export function setTaskbarProgress(percent: number): void {
  ensureTaskbarCleanup()
  const clamped = Math.max(0, Math.min(100, Math.round(Number.isFinite(percent) ? percent : 0)))
  writeOsc(formatOsc94(1, clamped))
  if (shouldUseWin32Helper()) sendWinCommand(`P ${clamped}`)
}

export function setTaskbarIndeterminate(): void {
  ensureTaskbarCleanup()
  writeOsc(formatOsc94(3, 0))
  if (shouldUseWin32Helper()) sendWinCommand('I')
}

export function setTaskbarError(): void {
  ensureTaskbarCleanup()
  writeOsc(formatOsc94(2, 100))
  if (shouldUseWin32Helper()) sendWinCommand('E')
}

export function clearTaskbarProgress(): void {
  writeOsc(formatOsc94(0, 0))
  if (shouldUseWin32Helper() && winHelper) sendWinCommand('C')
}
