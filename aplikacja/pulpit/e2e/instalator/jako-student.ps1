param(
  [Parameter(Mandatory)][string]$Repo,
  [Parameter(Mandatory)][string]$Node,
  [Parameter(Mandatory)][string]$Zapis
)

$env:CI = '1'
$env:Path = "$Node;$env:Path"
[Console]::OutputEncoding = [Text.Encoding]::UTF8

$foldery = @{ Personal = 'Dokumenty'; Desktop = 'Pulpit' }

foreach ($folder in $foldery.Keys) {
  $miejsce = Join-Path $env:USERPROFILE "OneDrive\$($foldery[$folder])"
  New-Item -ItemType Directory -Force $miejsce | Out-Null
  New-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders' $folder -Value $miejsce -PropertyType ExpandString -Force | Out-Null
}

Set-Location (Join-Path $Repo 'aplikacja/pulpit')

& {
  "Profil: $env:USERPROFILE"
  npm.cmd run instalator:test -- --output=test-results/instalator 2>&1
  $script:instalator = $LASTEXITCODE
  npm.cmd test -- --output=test-results/program 2>&1
  $script:program = $LASTEXITCODE
} | Out-File $Zapis -Encoding utf8

exit [int]($instalator -ne 0 -or $program -ne 0)
