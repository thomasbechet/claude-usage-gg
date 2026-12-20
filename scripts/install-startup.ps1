# Registers claude-usage-gg to start hidden at Windows logon (per-user Startup folder).
# Usage:  powershell -ExecutionPolicy Bypass -File scripts\install-startup.ps1 [-Uninstall]
param([switch]$Uninstall)

$root = Split-Path -Parent $PSScriptRoot
$startup = [Environment]::GetFolderPath('Startup')
$launcher = Join-Path $startup 'claude-usage-gg.vbs'

if ($Uninstall) {
    Remove-Item $launcher -ErrorAction SilentlyContinue
    Write-Host "Removed $launcher"
    exit 0
}

$node = (Get-Command node -ErrorAction Stop).Source
$script = Join-Path $root 'src\index.js'
$log = Join-Path $root 'claude-usage-gg.log'

# A .vbs wrapper runs node without a console window.
$cmd = 'cmd /c ""{0}" "{1}" > "{2}" 2>&1"' -f $node, $script, $log
$vbs = 'CreateObject("WScript.Shell").Run "{0}", 0, False' -f $cmd.Replace('"', '""')
Set-Content -Path $launcher -Value $vbs -Encoding ASCII
Write-Host "Installed $launcher"
Write-Host "Starting now..."
Start-Process wscript.exe -ArgumentList "`"$launcher`""
