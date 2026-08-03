$ErrorActionPreference = "Stop"

$projectRoot = Split-Path -Parent $PSScriptRoot
$packagePath = Join-Path $projectRoot "package.json"
$standaloneBuildScript = Join-Path $PSScriptRoot "build-standalone.ps1"
$webReleasePath = Join-Path $projectRoot "web-release"
$releasePath = Join-Path $projectRoot "Release"
$sourceHtmlPath = Join-Path $webReleasePath "BudgetApp.html"
$sourceDataPath = Join-Path $webReleasePath "my_budget.dodo"
$releaseHtmlPath = Join-Path $releasePath "BudgetApp.html"
$releaseDataPath = Join-Path $releasePath "Sauvegarde-initiale.dodo"
$releaseGuidePath = Join-Path $releasePath "LISEZ-MOI.txt"
$releaseVersionPath = Join-Path $releasePath "VERSION.txt"
$releaseChecksumsPath = Join-Path $releasePath "SHA256SUMS.txt"
$releaseLicensesPath = Join-Path $releasePath "LICENCES"

& $standaloneBuildScript
if ($LASTEXITCODE -ne 0) {
  throw "La construction de l'application autonome a échoué."
}

if (-not (Test-Path -LiteralPath $sourceHtmlPath -PathType Leaf)) {
  throw "L'application autonome est introuvable: $sourceHtmlPath"
}
if (-not (Test-Path -LiteralPath $sourceDataPath -PathType Leaf)) {
  throw "La sauvegarde initiale est introuvable: $sourceDataPath"
}

$package = Get-Content -LiteralPath $packagePath -Raw -Encoding UTF8 | ConvertFrom-Json
$version = [string]$package.version
$buildDate = Get-Date -Format "yyyy-MM-dd"

$resolvedProjectRoot = [IO.Path]::GetFullPath($projectRoot).TrimEnd('\')
$resolvedReleasePath = [IO.Path]::GetFullPath($releasePath).TrimEnd('\')
if ([IO.Path]::GetDirectoryName($resolvedReleasePath) -ne $resolvedProjectRoot) {
  throw "Le dossier Release doit être un enfant direct du projet."
}
if (Test-Path -LiteralPath $resolvedReleasePath) {
  $releaseItem = Get-Item -LiteralPath $resolvedReleasePath -Force
  if ($releaseItem.Attributes -band [IO.FileAttributes]::ReparsePoint) {
    throw "Le dossier Release ne peut pas être un lien symbolique."
  }
  Remove-Item -LiteralPath $resolvedReleasePath -Recurse -Force
}

New-Item -ItemType Directory -Path $releasePath -Force | Out-Null
New-Item -ItemType Directory -Path $releaseLicensesPath -Force | Out-Null
Copy-Item -LiteralPath $sourceHtmlPath -Destination $releaseHtmlPath -Force
Copy-Item -LiteralPath $sourceDataPath -Destination $releaseDataPath -Force

$licensedPackages = @("react", "react-dom", "lucide-react", "pdfjs-dist", "xlsx")
foreach ($packageName in $licensedPackages) {
  $licensePath = Join-Path $projectRoot "node_modules\$packageName\LICENSE"
  if (-not (Test-Path -LiteralPath $licensePath -PathType Leaf)) {
    throw "La licence de $packageName est introuvable: $licensePath"
  }
  Copy-Item `
    -LiteralPath $licensePath `
    -Destination (Join-Path $releaseLicensesPath "$packageName-LICENSE.txt") `
    -Force
}

$guide = @"
BUDGETAPP $version - VERSION PORTABLE
=====================================

DEMARRAGE
1. Double-cliquez sur BudgetApp.html.
2. Ouvrez-le avec un navigateur récent (Edge, Chrome ou Firefox) si Windows vous le demande.
3. Aucune installation et aucune connexion Internet ne sont nécessaires.

DONNEES
- Une copie des données initiales est déjà intégrée à BudgetApp.html.
- Les changements sont ensuite conservés localement dans le navigateur de chaque utilisateur.
- Pour transmettre des données mises à jour, utilisez Import/export dans l'application et échangez un fichier .dodo.
- Sauvegarde-initiale.dodo permet de restaurer manuellement le jeu de données livré.

CONFIDENTIALITE
Ce dossier contient des données financières privées. Partagez l'archive uniquement avec les personnes concernées.

CONTROLE
SHA256SUMS.txt contient les empreintes des deux fichiers de données et d'application.
Le dossier LICENCES contient les licences des bibliothèques intégrées.
"@
[IO.File]::WriteAllText($releaseGuidePath, $guide, [Text.UTF8Encoding]::new($false))

$versionText = "BudgetApp $version`nConstruction: $buildDate`nFormat: application HTML autonome`n"
[IO.File]::WriteAllText($releaseVersionPath, $versionText, [Text.UTF8Encoding]::new($false))

$checksumLines = @($releaseHtmlPath, $releaseDataPath) | ForEach-Object {
  $hash = (Get-FileHash -LiteralPath $_ -Algorithm SHA256).Hash.ToLowerInvariant()
  "$hash  $([IO.Path]::GetFileName($_))"
}
[IO.File]::WriteAllLines(
  $releaseChecksumsPath,
  $checksumLines,
  [Text.UTF8Encoding]::new($false)
)

Write-Host "Release portable créée: $releasePath"
