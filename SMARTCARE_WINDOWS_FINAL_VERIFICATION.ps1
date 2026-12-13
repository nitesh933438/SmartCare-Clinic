<#
.SYNOPSIS
    SmartCare Clinic — Phase E Final Windows External Verification Script.

.DESCRIPTION
    Executes the consolidated Windows verification pipeline in a strict, clearly
    separated sequence without modifying or deploying to production Firebase:
      Stage 1: Prerequisite checks (Node.js, npm, Java JDK/javac, Firebase CLI)
      Stage 2: Dependency installation (npm install; package-lock.json absent)
      Stage 3: Configuration & isolation validation (firebase.json, rules, env)
      Stage 4: Unit & mocked-integration tests (Vitest tests/unit)
      Stage 5: TypeScript verification (typecheck + typecheck:firestore)
      Stage 6: Production Vite + PWA build (dist/ + sw.js verification)
      Stage 7: Real isolated Firestore Emulator tests (52 tests on demo-smartcare-clinic)

    Stop-on-failure & zero-skip enforcement:
      - Stops immediately on any non-zero exit code or critical validation error.
      - Parses Vitest JSON reports and FAILS if any test is skipped, pending,
        todo, failed, or if 0 tests executed. Skipped tests NEVER count as passed.
      - Targets ONLY isolated project ID "demo-smartcare-clinic" on 127.0.0.1:8080.
      - NEVER deploys Firestore rules or application bundles to Firebase.

.PARAMETER SkipInstall
    Optional switch to skip Stage 2 (npm install) when node_modules is already
    populated from the same Windows session.

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\SMARTCARE_WINDOWS_FINAL_VERIFICATION.ps1
#>

[CmdletBinding()]
param(
    [switch]$SkipInstall
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$RepoRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location -Path $RepoRoot

$TempUnitReport = Join-Path $RepoRoot '.tmp-phase-e-unit-report.json'
$TempEmulatorReport = Join-Path $RepoRoot '.tmp-phase-e-emulator-report.json'

$MockedFirebaseTestFiles = @(
    'authFirestoreGate.test.ts',
    'phaseARegression.test.ts',
    'phaseBMockPersistenceIntegration.test.ts',
    'stage7_1FirestoreContract.test.ts'
)

$ExpectedEmulatorCounts = [ordered]@{
    'securityRules.test.ts'          = 41
    'concurrency.test.ts'            = 6
    'medicalRecordsSecurity.test.ts' = 3
    'persistenceIntegration.test.ts' = 2
}

$StageResults = New-Object System.Collections.Generic.List[object]

function Write-StageHeader {
    param([string]$Title)
    Write-Host ''
    Write-Host '==============================================================================' -ForegroundColor Cyan
    Write-Host ("  " + $Title) -ForegroundColor Cyan
    Write-Host '==============================================================================' -ForegroundColor Cyan
}

function Add-StageSummary {
    param(
        [string]$Stage,
        [string]$Status,
        [string]$Details
    )
    $StageResults.Add([PSCustomObject]@{
        Stage   = $Stage
        Status  = $Status
        Details = $Details
    })
}

function Invoke-NativeCapture {
    param(
        [string]$CommandName,
        [string[]]$Arguments
    )
    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        $outputLines = & $CommandName @Arguments 2>&1
        $exitCode = $LASTEXITCODE
    }
    finally {
        $ErrorActionPreference = $prevEap
    }
    return [PSCustomObject]@{
        ExitCode = $exitCode
        Output   = ($outputLines | Out-String).Trim()
    }
}

function Invoke-NativeStreaming {
    param(
        [string]$StepLabel,
        [string]$CommandName,
        [string[]]$Arguments
    )
    Write-Host ("-> Executing: {0} {1}" -f $CommandName, ($Arguments -join ' ')) -ForegroundColor DarkGray
    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        & $CommandName @Arguments
        $exitCode = $LASTEXITCODE
    }
    finally {
        $ErrorActionPreference = $prevEap
    }
    if ($exitCode -ne 0) {
        throw "$StepLabel failed with exit code $exitCode."
    }
}

function Assert-CommandExists {
    param(
        [string]$Name,
        [string]$InstallHint
    )
    $cmd = Get-Command $Name -ErrorAction SilentlyContinue
    if (-not $cmd) {
        throw "Required prerequisite '$Name' was not found in PATH. $InstallHint"
    }
    return $cmd
}

function Assert-VitestJsonReport {
    param(
        [string]$ReportPath,
        [string]$SuiteLabel,
        [int]$MinimumTotalTests
    )
    if (-not (Test-Path -LiteralPath $ReportPath)) {
        throw "$SuiteLabel did not generate expected Vitest JSON report at '$ReportPath'."
    }

    $raw = Get-Content -LiteralPath $ReportPath -Raw -Encoding UTF8
    $report = $raw | ConvertFrom-Json

    if (-not $report.success) {
        throw "$SuiteLabel reported success=false."
    }
    if ([int]$report.numTotalTests -le 0) {
        throw "$SuiteLabel executed 0 tests. Zero-test runs cannot be counted as passed."
    }
    if ([int]$report.numTotalTests -lt $MinimumTotalTests) {
        throw "$SuiteLabel executed $($report.numTotalTests) tests, expected at least $MinimumTotalTests."
    }
    if ([int]$report.numFailedTests -gt 0 -or [int]$report.numFailedTestSuites -gt 0) {
        throw "$SuiteLabel recorded failed tests ($($report.numFailedTests) failed test(s))."
    }
    if ([int]$report.numPendingTests -gt 0 -or [int]$report.numPendingTestSuites -gt 0 -or [int]$report.numTodoTests -gt 0) {
        throw "$SuiteLabel contains skipped/pending/todo tests (pending=$($report.numPendingTests), todo=$($report.numTodoTests)). Skipped tests never count as passed."
    }
    if ([int]$report.numPassedTests -ne [int]$report.numTotalTests) {
        throw "$SuiteLabel passed count ($($report.numPassedTests)) does not equal total count ($($report.numTotalTests))."
    }

    foreach ($fileResult in $report.testResults) {
        if ($fileResult.status -ne 'passed') {
            throw "$SuiteLabel file '$($fileResult.name)' finished with status '$($fileResult.status)'."
        }
        foreach ($assertion in $fileResult.assertionResults) {
            if ($assertion.status -ne 'passed') {
                throw "$SuiteLabel assertion '$($assertion.fullName)' in '$($fileResult.name)' has status '$($assertion.status)'. Zero skipped assertions allowed."
            }
        }
    }

    return $report
}

try {
    Write-Host ''
    Write-Host 'SmartCare Clinic — Phase E Consolidated Windows Verification' -ForegroundColor White -BackgroundColor DarkBlue
    Write-Host ("Workspace : {0}" -f $RepoRoot)
    Write-Host ("Timestamp : {0}" -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss zzz'))
    Write-Host 'Safety    : Emulator tests strictly target isolated "demo-smartcare-clinic" (no production deploys or mutations).'

    # ==========================================================================
    # STAGE 1: PREREQUISITE CHECKS
    # ==========================================================================
    Write-StageHeader 'STAGE 1: Workstation Prerequisite Checks'

    $null = Assert-CommandExists -Name 'node' -InstallHint 'Install Node.js 20 LTS or 22 LTS from https://nodejs.org/'
    $null = Assert-CommandExists -Name 'npm' -InstallHint 'Install Node.js (includes npm v10+).'
    $null = Assert-CommandExists -Name 'java' -InstallHint 'Install OpenJDK 17 LTS or OpenJDK 21 LTS (e.g. Eclipse Temurin) and configure JAVA_HOME + PATH.'
    $null = Assert-CommandExists -Name 'javac' -InstallHint 'Install full OpenJDK 17 LTS or 21 LTS JDK (not JRE-only) and verify JAVA_HOME + PATH.'
    $null = Assert-CommandExists -Name 'firebase' -InstallHint 'Install Firebase CLI globally via: npm install -g firebase-tools'

    $nodeRes = Invoke-NativeCapture -CommandName 'node' -Arguments @('-v')
    if ($nodeRes.ExitCode -ne 0) { throw "Failed to execute 'node -v': $($nodeRes.Output)" }
    if ($nodeRes.Output -notmatch '^v?(\d+)\.') {
        throw "Could not parse Node.js version from '$($nodeRes.Output)'."
    }
    $nodeMajor = [int]$Matches[1]
    if ($nodeMajor -lt 20) {
        throw "Node.js $($nodeRes.Output) is unsupported. Install Node.js 20 LTS or 22 LTS."
    }
    Write-Host ("[OK] Node.js        : {0}" -f $nodeRes.Output) -ForegroundColor Green

    $npmRes = Invoke-NativeCapture -CommandName 'npm' -Arguments @('-v')
    if ($npmRes.ExitCode -ne 0) { throw "Failed to execute 'npm -v': $($npmRes.Output)" }
    Write-Host ("[OK] npm            : v{0}" -f $npmRes.Output) -ForegroundColor Green

    $javaRes = Invoke-NativeCapture -CommandName 'java' -Arguments @('-version')
    if ($javaRes.ExitCode -ne 0) { throw "Failed to execute 'java -version': $($javaRes.Output)" }
    $javaFirstLine = ($javaRes.Output -split "`r?`n")[0]
    $javaMajor = $null
    if ($javaRes.Output -match 'version\s+"(?:1\.)?(\d+)') {
        $javaMajor = [int]$Matches[1]
    }
    if ($null -eq $javaMajor -or $javaMajor -lt 17) {
        throw "Java runtime '$javaFirstLine' is below JDK 17. Install OpenJDK 17 LTS or OpenJDK 21 LTS for Firebase Firestore Emulator."
    }
    if ($javaMajor -gt 21) {
        Write-Warning "Detected Java major version $javaMajor ('$javaFirstLine'). Firebase Emulator officially recommends OpenJDK 17 LTS or 21 LTS; non-LTS JDK 22+ may hit runtime incompatibilities."
    }
    Write-Host ("[OK] Java Runtime   : {0}" -f $javaFirstLine) -ForegroundColor Green

    $javacRes = Invoke-NativeCapture -CommandName 'javac' -Arguments @('-version')
    if ($javacRes.ExitCode -ne 0) { throw "Failed to execute 'javac -version': $($javacRes.Output)" }
    Write-Host ("[OK] Java Compiler  : {0}" -f (($javacRes.Output -split "`r?`n")[0])) -ForegroundColor Green

    $fbRes = Invoke-NativeCapture -CommandName 'firebase' -Arguments @('--version')
    if ($fbRes.ExitCode -ne 0) { throw "Failed to execute 'firebase --version': $($fbRes.Output)" }
    Write-Host ("[OK] Firebase CLI   : {0}" -f $fbRes.Output) -ForegroundColor Green

    Add-StageSummary -Stage '1. Prerequisites' -Status 'PASS' -Details ("Node {0}, npm {1}, {2}, Firebase CLI {3}" -f $nodeRes.Output, $npmRes.Output, $javaFirstLine, $fbRes.Output)

    # ==========================================================================
    # STAGE 2: DEPENDENCY INSTALLATION
    # ==========================================================================
    Write-StageHeader 'STAGE 2: Dependency Installation'

    if (-not (Test-Path -LiteralPath (Join-Path $RepoRoot 'package.json'))) {
        throw 'package.json not found in current repository root.'
    }

    $hasLockFile = Test-Path -LiteralPath (Join-Path $RepoRoot 'package-lock.json')
    if (-not $hasLockFile) {
        Write-Host '[INFO] package-lock.json is absent in workspace root; using "npm install" instead of "npm ci".' -ForegroundColor Yellow
    }

    if ($SkipInstall) {
        if (-not (Test-Path -LiteralPath (Join-Path $RepoRoot 'node_modules\vitest\vitest.mjs'))) {
            throw '-SkipInstall was specified, but node_modules/vitest/vitest.mjs is missing. Re-run without -SkipInstall.'
        }
        Write-Host '[OK] Skipping npm install (-SkipInstall set; node_modules present).' -ForegroundColor Yellow
        Add-StageSummary -Stage '2. Dependencies' -Status 'PASS' -Details 'Verified existing node_modules (-SkipInstall)'
    }
    else {
        Invoke-NativeStreaming -StepLabel 'npm install' -CommandName 'npm' -Arguments @('install')
        if (-not (Test-Path -LiteralPath (Join-Path $RepoRoot 'node_modules\vitest\vitest.mjs'))) {
            throw 'npm install completed, but node_modules/vitest/vitest.mjs is still missing.'
        }
        Write-Host '[OK] npm install completed cleanly.' -ForegroundColor Green
        Add-StageSummary -Stage '2. Dependencies' -Status 'PASS' -Details 'npm install succeeded'
    }

    # ==========================================================================
    # STAGE 3: CONFIGURATION & EMULATOR ISOLATION VALIDATION
    # ==========================================================================
    Write-StageHeader 'STAGE 3: Configuration & Emulator Isolation Validation'

    $requiredFiles = @(
        'package.json',
        'firebase.json',
        'firestore.rules',
        'firestore.indexes.json',
        'firebase-applet-config.json',
        'vitest.config.ts',
        '.env.example',
        'tests\firestore\emulatorHelpers.ts'
    )
    foreach ($relPath in $requiredFiles) {
        $fullPath = Join-Path $RepoRoot $relPath
        if (-not (Test-Path -LiteralPath $fullPath)) {
            throw "Missing required project file: $relPath"
        }
    }

    $pkgJson = Get-Content -LiteralPath (Join-Path $RepoRoot 'package.json') -Raw -Encoding UTF8 | ConvertFrom-Json
    $fbJson = Get-Content -LiteralPath (Join-Path $RepoRoot 'firebase.json') -Raw -Encoding UTF8 | ConvertFrom-Json
    $null = Get-Content -LiteralPath (Join-Path $RepoRoot 'firestore.indexes.json') -Raw -Encoding UTF8 | ConvertFrom-Json
    $appletCfg = Get-Content -LiteralPath (Join-Path $RepoRoot 'firebase-applet-config.json') -Raw -Encoding UTF8 | ConvertFrom-Json

    if ($fbJson.firestore.rules -ne 'firestore.rules' -or $fbJson.firestore.indexes -ne 'firestore.indexes.json') {
        throw 'firebase.json firestore.rules / firestore.indexes paths do not match expected repository files.'
    }
    if ($fbJson.emulators.firestore.host -ne '127.0.0.1' -or [int]$fbJson.emulators.firestore.port -ne 8080) {
        throw "firebase.json Firestore emulator host/port must be 127.0.0.1:8080, found $($fbJson.emulators.firestore.host):$($fbJson.emulators.firestore.port)."
    }
    if (-not $fbJson.emulators.singleProjectMode) {
        throw 'firebase.json emulators.singleProjectMode must be true.'
    }

    $emulatorScript = [string]$pkgJson.scripts.'test:emulator'
    if ($emulatorScript -notmatch '--project\s+demo-smartcare-clinic') {
        throw "package.json test:emulator script must pass '--project demo-smartcare-clinic' for strict isolation."
    }

    $helperContent = Get-Content -LiteralPath (Join-Path $RepoRoot 'tests\firestore\emulatorHelpers.ts') -Raw -Encoding UTF8
    if ($helperContent -notmatch "TEST_PROJECT_ID\s*=\s*'demo-smartcare-clinic'") {
        throw "tests/firestore/emulatorHelpers.ts must pin TEST_PROJECT_ID = 'demo-smartcare-clinic'."
    }
    if ($helperContent -match [regex]::Escape([string]$appletCfg.projectId)) {
        throw "Security violation: tests/firestore/emulatorHelpers.ts references production projectId '$($appletCfg.projectId)'!"
    }

    if (Test-Path -LiteralPath (Join-Path $RepoRoot '.firebaserc')) {
        Write-Warning '.firebaserc is present locally; this script explicitly passes --project demo-smartcare-clinic and never runs firebase deploy.'
    }

    # Check port 8080 availability before starting Emulator later
    $port8080InUse = $false
    try {
        $tcpClient = New-Object System.Net.Sockets.TcpClient
        $asyncResult = $tcpClient.BeginConnect('127.0.0.1', 8080, $null, $null)
        if ($asyncResult.AsyncWaitHandle.WaitOne(250, $false)) {
            $tcpClient.EndConnect($asyncResult)
            $port8080InUse = $true
        }
        $tcpClient.Close()
    }
    catch {
        $port8080InUse = $false
    }
    if ($port8080InUse) {
        throw 'TCP port 127.0.0.1:8080 is already in use. Stop any existing Firestore Emulator or listener on port 8080 so firebase emulators:exec can start a clean isolated instance.'
    }

    # Inspect optional .env.local for secret leaks & runtime profile disclosure
    $envModeSummary = 'No .env.local present (defaults: development / metadata-only R2 mode)'
    $envLocalPath = Join-Path $RepoRoot '.env.local'
    if (Test-Path -LiteralPath $envLocalPath) {
        $envLines = Get-Content -LiteralPath $envLocalPath -Encoding UTF8
        $parsedEnv = @{}
        foreach ($line in $envLines) {
            $trimmed = $line.Trim()
            if (-not $trimmed -or $trimmed.StartsWith('#')) { continue }
            $eqIdx = $trimmed.IndexOf('=')
            if ($eqIdx -gt 0) {
                $k = $trimmed.Substring(0, $eqIdx).Trim()
                $v = $trimmed.Substring($eqIdx + 1).Trim().Trim('"').Trim("'")
                $parsedEnv[$k] = $v
                if ($k -match '^VITE_.*(SECRET|PRIVATE_KEY|ACCESS_KEY|TOKEN|PASSWORD)') {
                    throw "Security violation in .env.local: secret-like variable '$k' must NEVER use the VITE_ client prefix."
                }
            }
        }
        $appEnv = if ($parsedEnv.ContainsKey('VITE_APP_ENV')) { $parsedEnv['VITE_APP_ENV'] } else { 'unset' }
        $disableDemo = if ($parsedEnv.ContainsKey('VITE_DISABLE_DEMO_SANDBOX')) { $parsedEnv['VITE_DISABLE_DEMO_SANDBOX'] } else { 'unset' }
        $r2Endpoint = if ($parsedEnv.ContainsKey('VITE_R2_PRESIGN_ENDPOINT')) { $parsedEnv['VITE_R2_PRESIGN_ENDPOINT'] } else { '' }
        if (($appEnv -eq 'pilot' -or $appEnv -eq 'production') -and $disableDemo -ne 'true') {
            throw "Invalid .env.local configuration: VITE_DISABLE_DEMO_SANDBOX must be 'true' when VITE_APP_ENV=$appEnv."
        }
        if ($r2Endpoint -and $r2Endpoint -notmatch '^https://') {
            throw "Invalid .env.local VITE_R2_PRESIGN_ENDPOINT ('$r2Endpoint'): must be an HTTPS Worker endpoint or empty."
        }
        $r2State = if ($r2Endpoint) { "Configured ($r2Endpoint)" } else { 'Empty (fail-closed metadata-only mode)' }
        $envModeSummary = ".env.local validated (VITE_APP_ENV=$appEnv, VITE_DISABLE_DEMO_SANDBOX=$disableDemo, R2=$r2State)"
    }

    Write-Host '[OK] firebase.json, firestore.rules, firestore.indexes.json, vitest.config.ts validated.' -ForegroundColor Green
    Write-Host ("[OK] Emulator isolation verified : demo-smartcare-clinic @ 127.0.0.1:8080 (prod={0} untouched)" -f $appletCfg.projectId) -ForegroundColor Green
    Write-Host ("[OK] Environment config          : {0}" -f $envModeSummary) -ForegroundColor Green
    Add-StageSummary -Stage '3. Config & Isolation' -Status 'PASS' -Details $envModeSummary

    # ==========================================================================
    # STAGE 4: UNIT & MOCKED-INTEGRATION TESTS (Vitest tests/unit)
    # ==========================================================================
    Write-StageHeader 'STAGE 4: Unit & Mocked-Integration Tests (tests/unit)'

    if (Test-Path -LiteralPath $TempUnitReport) { Remove-Item -LiteralPath $TempUnitReport -Force }

    Invoke-NativeStreaming -StepLabel 'Vitest unit suite' -CommandName 'node' -Arguments @(
        '.\node_modules\vitest\vitest.mjs',
        'run',
        'tests/unit',
        '--reporter=default',
        '--reporter=json',
        "--outputFile=$TempUnitReport"
    )

    $unitReport = Assert-VitestJsonReport -ReportPath $TempUnitReport -SuiteLabel 'Vitest tests/unit' -MinimumTotalTests 700

    $pureFiles = 0
    $pureTests = 0
    $mockedFiles = 0
    $mockedTests = 0
    foreach ($res in $unitReport.testResults) {
        $baseName = [System.IO.Path]::GetFileName([string]$res.name)
        $count = @($res.assertionResults).Count
        if ($MockedFirebaseTestFiles -contains $baseName) {
            $mockedFiles++
            $mockedTests += $count
        }
        else {
            $pureFiles++
            $pureTests += $count
        }
    }

    Write-Host ("[OK] Total tests/unit  : {0} files, {1} passed, 0 failed, 0 skipped" -f $unitReport.testResults.Count, $unitReport.numPassedTests) -ForegroundColor Green
    Write-Host ("     - Pure Unit       : {0} files, {1} tests" -f $pureFiles, $pureTests) -ForegroundColor Gray
    Write-Host ("     - Mocked-Firebase : {0} files, {1} tests (not substituted for real Emulator)" -f $mockedFiles, $mockedTests) -ForegroundColor Gray

    Add-StageSummary -Stage '4. Unit & Mocked Tests' -Status 'PASS' -Details ("{0} files / {1} tests passed ({2} pure + {3} mocked, 0 skipped)" -f $unitReport.testResults.Count, $unitReport.numPassedTests, $pureTests, $mockedTests)

    # ==========================================================================
    # STAGE 5: TYPESCRIPT CHECKS
    # ==========================================================================
    Write-StageHeader 'STAGE 5: TypeScript Type Checking'

    Invoke-NativeStreaming -StepLabel 'npm run typecheck' -CommandName 'npm' -Arguments @('run', 'typecheck')
    Invoke-NativeStreaming -StepLabel 'npm run typecheck:firestore' -CommandName 'npm' -Arguments @('run', 'typecheck:firestore')

    Write-Host '[OK] npm run typecheck & npm run typecheck:firestore passed (note: ESLint is not configured in package.json).' -ForegroundColor Green
    Add-StageSummary -Stage '5. TypeScript Checks' -Status 'PASS' -Details 'typecheck + typecheck:firestore passed (exit 0)'

    # ==========================================================================
    # STAGE 6: PRODUCTION BUILD (Vite + PWA)
    # ==========================================================================
    Write-StageHeader 'STAGE 6: Production Build (Vite + PWA)'

    Invoke-NativeStreaming -StepLabel 'npm run build' -CommandName 'npm' -Arguments @('run', 'build')

    $distIndex = Join-Path $RepoRoot 'dist\index.html'
    $distSw = Join-Path $RepoRoot 'dist\sw.js'
    $distManifest = Join-Path $RepoRoot 'dist\manifest.webmanifest'
    if (-not (Test-Path -LiteralPath $distIndex)) { throw 'dist/index.html missing after npm run build.' }
    if (-not (Test-Path -LiteralPath $distSw)) { throw 'dist/sw.js missing after npm run build (PWA service worker).' }
    if (-not (Test-Path -LiteralPath $distManifest)) { throw 'dist/manifest.webmanifest missing after npm run build.' }

    Write-Host '[OK] Production Vite + PWA bundle built (dist/index.html, dist/sw.js, dist/manifest.webmanifest verified).' -ForegroundColor Green
    Add-StageSummary -Stage '6. Production Build' -Status 'PASS' -Details 'Vite + PWA build succeeded (dist/sw.js verified)'

    # ==========================================================================
    # STAGE 7: REAL ISOLATED FIRESTORE EMULATOR TESTS (52 TESTS)
    # ==========================================================================
    Write-StageHeader 'STAGE 7: Real Isolated Firestore Emulator Tests (demo-smartcare-clinic)'

    if (Test-Path -LiteralPath $TempEmulatorReport) { Remove-Item -LiteralPath $TempEmulatorReport -Force }

    Write-Host 'Target Project : demo-smartcare-clinic (127.0.0.1:8080 — isolated demo project)' -ForegroundColor Yellow
    Write-Host 'Expected Suite : 4 files, 52 real Firestore Emulator tests (0 skipped)' -ForegroundColor Yellow

    $innerVitestCmd = 'node ./node_modules/vitest/vitest.mjs run tests/firestore --reporter=default --reporter=json --outputFile=.tmp-phase-e-emulator-report.json'

    Invoke-NativeStreaming -StepLabel 'Firebase Firestore Emulator Suite (52 tests)' -CommandName 'firebase' -Arguments @(
        'emulators:exec',
        '--only', 'firestore',
        '--project', 'demo-smartcare-clinic',
        $innerVitestCmd
    )

    $emuReport = Assert-VitestJsonReport -ReportPath $TempEmulatorReport -SuiteLabel 'Firestore Emulator tests/firestore' -MinimumTotalTests 52

    $actualEmulatorMap = @{}
    foreach ($res in $emuReport.testResults) {
        $baseName = [System.IO.Path]::GetFileName([string]$res.name)
        $actualEmulatorMap[$baseName] = @($res.assertionResults).Count
    }

    foreach ($expectedFile in $ExpectedEmulatorCounts.Keys) {
        $expectedCount = $ExpectedEmulatorCounts[$expectedFile]
        if (-not $actualEmulatorMap.ContainsKey($expectedFile)) {
            throw "Expected Firestore Emulator file '$expectedFile' did not execute."
        }
        $actualCount = [int]$actualEmulatorMap[$expectedFile]
        if ($actualCount -ne $expectedCount) {
            throw "Emulator file '$expectedFile' executed $actualCount tests, expected exactly $expectedCount."
        }
        Write-Host ("     - {0,-34} : {1} / {2} passed" -f $expectedFile, $actualCount, $expectedCount) -ForegroundColor Green
    }

    Write-Host ("[OK] Real Firestore Emulator Suite PASSED: {0} files, {1} / 52 tests passed, 0 skipped." -f $emuReport.testResults.Count, $emuReport.numPassedTests) -ForegroundColor Green
    Add-StageSummary -Stage '7. Firestore Emulator' -Status 'PASS' -Details ("{0} files / {1} / 52 tests passed against demo-smartcare-clinic" -f $emuReport.testResults.Count, $emuReport.numPassedTests)

    # ==========================================================================
    # FINAL SUMMARY
    # ==========================================================================
    Write-StageHeader 'AUTOMATED WINDOWS VERIFICATION COMPLETE'
    $StageResults | Format-Table -AutoSize

    Write-Host ''
    Write-Host 'AUTOMATED CHECKS STATUS: PASSED (ALL 7 STAGES VERIFIED WITH ZERO SKIPPED TESTS)' -ForegroundColor Green
    Write-Host ''
    Write-Host 'REMAINING EXTERNAL / HUMAN GATES (NOT AUTOMATED BY THIS SCRIPT):' -ForegroundColor Yellow
    Write-Host '  1. [ISS-003 Conditional] If binary attachments are enabled, verify Cloudflare R2 Worker presign + cross-branch denial.'
    Write-Host '  2. [ISS-004 Required]    Execute live fictional Backup Export -> Checksum -> Staged Restore drill (Settings > Backup & Recovery).'
    Write-Host '  3. [ISS-006 Required]    Complete 11-scenario fictional browser walkthrough + 5-role sign-off in SMARTCARE_FINAL_APPROVAL_RECORD.md & PilotApprovalPage.'
    Write-Host '  4. [Admin Gate]          Only after steps 1-3 pass and Admin inspects firestore.rules diff, deploy rules via: firebase deploy --only firestore:rules'
    Write-Host ''
}
catch {
    Write-Host ''
    Write-Host '==============================================================================' -ForegroundColor Red
    Write-Host '  VERIFICATION FAILED — STOPPED ON CRITICAL ERROR' -ForegroundColor Red
    Write-Host '==============================================================================' -ForegroundColor Red
    Write-Host ("Error: {0}" -f $_.Exception.Message) -ForegroundColor Red
    if ($StageResults.Count -gt 0) {
        Write-Host ''
        Write-Host 'Completed stages before failure:' -ForegroundColor Yellow
        $StageResults | Format-Table -AutoSize
    }
    exit 1
}
finally {
    if (Test-Path -LiteralPath $TempUnitReport) {
        Remove-Item -LiteralPath $TempUnitReport -Force -ErrorAction SilentlyContinue
    }
    if (Test-Path -LiteralPath $TempEmulatorReport) {
        Remove-Item -LiteralPath $TempEmulatorReport -Force -ErrorAction SilentlyContinue
    }
}
