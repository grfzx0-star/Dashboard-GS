# Dashboard-GS PWA — Windows QA wrapper
# Usage:  powershell -ExecutionPolicy Bypass -File .\qa.ps1
$ErrorActionPreference = "Stop"
$Pwa = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location -LiteralPath $Pwa

Write-Host "`n== Dashboard-GS PWA :: Windows QA ==" -ForegroundColor Cyan
Write-Host "Project : $Pwa"
Write-Host ("node    : " + (& node -v))
Write-Host ("npm     : " + (& npm -v))
Write-Host ""

Write-Host "-- presence matrix --" -ForegroundColor Cyan
foreach ($f in @("index.html","package.json","vite.config.js","public\sw.js",
                 "src\main.jsx","src\App.jsx","src\test-setup.js",
                 "src\csv.js","src\db.js","src\i18n.js","node_modules","dist")) {
    $ok = Test-Path -LiteralPath (Join-Path $Pwa $f)
    $tag = if ($ok) { "PRESENT" } else { "MISSING" }
    $col = if ($ok) { "Green" } else { "Red" }
    Write-Host ("  {0,-22} {1}" -f $f, $tag) -ForegroundColor $col
}

Write-Host "`n-- data layer checks --" -ForegroundColor Cyan
& node (Join-Path $Pwa "qa\qa.mjs")
$code = $LASTEXITCODE

Write-Host "`n-- build readiness --" -ForegroundColor Cyan
if (Test-Path -LiteralPath (Join-Path $Pwa "node_modules")) {
    Write-Host "  node_modules present -> npm run build is attemptable" -ForegroundColor Yellow
} else {
    Write-Host "  node_modules ABSENT -> npm run build WILL FAIL (deps not installed)" -ForegroundColor Red
}
if (-not (Test-Path -LiteralPath (Join-Path $Pwa "src\main.jsx"))) {
    Write-Host "  src\main.jsx ABSENT -> index.html entry cannot resolve -> build WILL FAIL" -ForegroundColor Red
}

Write-Host "`nQA exit code: $code" -ForegroundColor Cyan
exit $code
