$ErrorActionPreference = "Stop"

$projectRoot = Split-Path -Parent $PSScriptRoot
$sourceDataPath = Join-Path $projectRoot "data\my_budget.dodo"
$distPath = Join-Path $projectRoot "dist"
$outputPath = Join-Path $projectRoot "web-release"
$outputHtmlPath = Join-Path $outputPath "BudgetApp.html"

if (-not (Test-Path -LiteralPath $sourceDataPath -PathType Leaf)) {
  throw "The data file could not be found: $sourceDataPath"
}

Push-Location $projectRoot
try {
  $env:BUDGETAPP_STANDALONE = "1"
  pnpm build
  if ($LASTEXITCODE -ne 0) {
    throw "The web build failed."
  }
}
finally {
  Remove-Item Env:BUDGETAPP_STANDALONE -ErrorAction SilentlyContinue
  Pop-Location
}

$builtHtmlPath = Join-Path $distPath "index.html"
$builtHtml = Get-Content -LiteralPath $builtHtmlPath -Raw -Encoding UTF8

$stylesheetMatch = [regex]::Match(
  $builtHtml,
  '<link rel="stylesheet" crossorigin href="(?<path>[^"]+)">'
)
if (-not $stylesheetMatch.Success) {
  throw "The compiled stylesheet could not be found."
}
$stylesheetPath = Join-Path $distPath $stylesheetMatch.Groups["path"].Value.TrimStart("./")
$stylesheet = Get-Content -LiteralPath $stylesheetPath -Raw -Encoding UTF8
$builtHtml = $builtHtml.Replace($stylesheetMatch.Value, "<style>$stylesheet</style>")

$scriptMatch = [regex]::Match(
  $builtHtml,
  '<script type="module" crossorigin src="(?<path>[^"]+)"></script>'
)
if (-not $scriptMatch.Success) {
  throw "The compiled web program could not be found."
}
$scriptPath = Join-Path $distPath $scriptMatch.Groups["path"].Value.TrimStart("./")
$script = Get-Content -LiteralPath $scriptPath -Raw -Encoding UTF8
$script = $script.Replace("</script", "<\/script")

$dataBytes = [IO.File]::ReadAllBytes($sourceDataPath)
$encodedData = [Convert]::ToBase64String($dataBytes)
$dataHash = (Get-FileHash -LiteralPath $sourceDataPath -Algorithm SHA256).Hash.ToLowerInvariant()
$bootstrapScript = @"
<script>
window.__BUDGETAPP_INITIAL_DATA_ID__ = "$dataHash";
window.__BUDGETAPP_INITIAL_DATA_BASE64__ = "$encodedData";
</script>
"@
$inlineScript = "$bootstrapScript`n<script type=`"module`">$script</script>"
$builtHtml = $builtHtml.Replace($scriptMatch.Value, $inlineScript)

New-Item -ItemType Directory -Path $outputPath -Force | Out-Null
[IO.File]::WriteAllText($outputHtmlPath, $builtHtml, [Text.UTF8Encoding]::new($false))
Copy-Item -LiteralPath $sourceDataPath -Destination (Join-Path $outputPath "my_budget.dodo") -Force

$remainingLocalAssets = [regex]::Matches(
  $builtHtml,
  '(?:src|href)="(?:\./)?assets/'
)
if ($remainingLocalAssets.Count -gt 0) {
  throw "The standalone HTML still references external files."
}

Write-Host "Standalone web version created: $outputHtmlPath"
