$ErrorActionPreference = 'Stop'

if (-not $env:GITHUB_ACTIONS) {
  throw 'Ten skrypt zakłada na komputerze konto użytkownika, więc działa tylko na maszynie GitHuba.'
}

$nazwa = 'Zażółć Gęślą'
$repo = (Resolve-Path "$PSScriptRoot/../../../..").Path
$node = Split-Path (Get-Command node).Source
$zapis = Join-Path $repo '.tmp/student.txt'

$haslo = ConvertTo-SecureString ('Aa1!' + [guid]::NewGuid()) -AsPlainText -Force
New-LocalUser -Name $nazwa -Password $haslo | Out-Null
Add-LocalGroupMember -SID 'S-1-5-32-545' -Member $nazwa

New-Item -ItemType Directory -Force (Join-Path $repo '.tmp') | Out-Null
icacls $repo /grant '*S-1-5-32-545:(OI)(CI)M' /Q | Out-Null

$argumenty = '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', (Join-Path $PSScriptRoot 'jako-student.ps1'), $repo, $node, $zapis
$kto = [pscredential]::new("$env:COMPUTERNAME\$nazwa", $haslo)
$proces = Start-Process pwsh -Credential $kto -LoadUserProfile -UseNewEnvironment -PassThru -WorkingDirectory $repo -ArgumentList $argumenty
$proces.WaitForExit()

[Console]::OutputEncoding = [Text.Encoding]::UTF8
Get-Content $zapis -Encoding utf8
exit $proces.ExitCode
