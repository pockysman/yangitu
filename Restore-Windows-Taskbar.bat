@echo off
title Restore Windows Taskbar
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "Add-Type -TypeDefinition 'using System; using System.Runtime.InteropServices; public class TB { [DllImport(\"user32.dll\")] public static extern IntPtr FindWindow(string cls, string title); [DllImport(\"user32.dll\")] public static extern bool ShowWindow(IntPtr h, int cmd); [DllImport(\"user32.dll\")] public static extern int SetWindowRgn(IntPtr h, IntPtr rgn, bool redraw); }'; " ^
  "$h = [TB]::FindWindow('Shell_TrayWnd', $null); if ($h -ne [IntPtr]::Zero) { [TB]::SetWindowRgn($h, [IntPtr]::Zero, $true) | Out-Null; [TB]::ShowWindow($h, 5) | Out-Null }; " ^
  "$h2 = [TB]::FindWindow('Shell_SecondaryTrayWnd', $null); if ($h2 -ne [IntPtr]::Zero) { [TB]::SetWindowRgn($h2, [IntPtr]::Zero, $true) | Out-Null; [TB]::ShowWindow($h2, 5) | Out-Null }; " ^
  "Write-Host 'Windows Taskbar restored successfully.' -ForegroundColor Green"
timeout /t 2 >nul
