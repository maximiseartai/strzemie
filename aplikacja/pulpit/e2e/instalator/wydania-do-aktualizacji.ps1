$ErrorActionPreference = 'Stop'

if (-not $env:GITHUB_ACTIONS) {
  throw 'Ten skrypt dopisuje do Windowsa zaufane certyfikaty, więc działa tylko na maszynie GitHuba.'
}

$pulpit = (Resolve-Path "$PSScriptRoot/../..").Path
$wydania = Join-Path $pulpit 'paczki/aktualizacje'
$tajne = Join-Path $env:RUNNER_TEMP 'podpis.pfx'
$haslo = [guid]::NewGuid().ToString()

function New-ZaufanyCertyfikat([string]$kto) {
  $certyfikat = New-SelfSignedCertificate -Type CodeSigningCert -Subject "CN=$kto" -CertStoreLocation Cert:\CurrentUser\My
  $publiczny = Join-Path $env:RUNNER_TEMP 'publiczny.cer'
  Export-Certificate -Cert $certyfikat -FilePath $publiczny | Out-Null
  Import-Certificate -FilePath $publiczny -CertStoreLocation Cert:\LocalMachine\Root | Out-Null
  $certyfikat
}

function Set-SkrotWydania([string]$katalog) {
  $plik = Get-ChildItem $katalog -Filter '*instalator.exe'
  $strumien = [IO.File]::OpenRead($plik.FullName)
  $skrot = [Convert]::ToBase64String([Security.Cryptography.SHA512]::Create().ComputeHash($strumien))
  $strumien.Close()
  $opis = Join-Path $katalog 'latest.yml'
  (Get-Content $opis -Raw) -replace 'sha512: \S+', "sha512: $skrot" -replace 'size: \d+', "size: $($plik.Length)" | Set-Content $opis -NoNewline
}

$nasz = New-ZaufanyCertyfikat 'Strzemię, próba'
$obcy = New-ZaufanyCertyfikat 'Ktoś inny'
Export-PfxCertificate -Cert $nasz -FilePath $tajne -Password (ConvertTo-SecureString $haslo -AsPlainText -Force) | Out-Null

$env:STRZEMIE_AKTUALIZACJE = 'http://127.0.0.1:47823'
$env:CSC_LINK = $tajne
$env:CSC_KEY_PASSWORD = $haslo

Push-Location $pulpit
node zbuduj.mjs
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

foreach ($wydanie in @(@('starsza', '0.0.2'), @('nowsza', '0.0.3'))) {
  node pakuj.mjs --win nsis --x64 "-c.extraMetadata.version=$($wydanie[1])" "-c.directories.output=paczki/aktualizacje/$($wydanie[0])" '-c.compression=store'
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}
Pop-Location

$signtool = (Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin\*\x64\signtool.exe" | Select-Object -Last 1).FullName

foreach ($wydanie in 'niepodpisana', 'obca') {
  $katalog = New-Item -ItemType Directory -Force (Join-Path $wydania $wydanie)
  Copy-Item "$wydania/nowsza/latest.yml", "$wydania/nowsza/*instalator.exe" $katalog
  $plik = (Get-ChildItem $katalog -Filter '*instalator.exe').FullName
  & $signtool remove /s $plik
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  if ($wydanie -eq 'obca') {
    $podpis = Set-AuthenticodeSignature -FilePath $plik -Certificate $obcy -HashAlgorithm SHA256
    if ($podpis.Status -ne 'Valid') { throw "Podpis obcej wersji: $($podpis.Status)" }
  }
  Set-SkrotWydania $katalog
}

Get-ChildItem $wydania -Recurse -Filter '*instalator.exe' | ForEach-Object { "$($_.Directory.Name): $((Get-AuthenticodeSignature $_.FullName).Status)" }
Remove-Item $tajne
