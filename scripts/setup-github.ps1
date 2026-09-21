#requires -Version 5.1
<#
.SYNOPSIS
  Creates a private GitHub repo and pushes the cashier-system code.
#>

[CmdletBinding()]
param(
    [string]$RepoName = "cashier-system-backend",
    [string]$Description = "Cashier system for clothing store - Next.js 15 + Supabase",
    [string]$Branch = "main"
)

$ErrorActionPreference = "Stop"

if (-not $env:GH_TOKEN) {
    Write-Host ""
    Write-Host "[!] GH_TOKEN is not set." -ForegroundColor Yellow
    Write-Host ""
    Write-Host "Set it like this (in-memory only):" -ForegroundColor Cyan
    Write-Host '  $env:GH_TOKEN = "ghp_xxxxxxxxxxxxxxxxxxxx"' -ForegroundColor Gray
    Write-Host ""
    exit 1
}

$token = $env:GH_TOKEN
$masked = $token.Substring(0, 7) + "..." + $token.Substring($token.Length - 4)
Write-Host "[*] Using token: $masked" -ForegroundColor DarkGray

$apiHeaders = @{
    "Authorization"        = "token $token"
    "Accept"               = "application/vnd.github+json"
    "X-GitHub-Api-Version" = "2022-11-28"
    "User-Agent"           = "cashier-system-setup"
}

function Invoke-GitHubApi {
    param([string]$Method, [string]$Uri, [object]$Body)
    $params = @{
        Method  = $Method
        Uri     = $Uri
        Headers = $apiHeaders
    }
    if ($Body) {
        $params.Body = ($Body | ConvertTo-Json -Depth 10)
        $params.ContentType = "application/json"
    }
    return Invoke-RestMethod @params
}

Write-Host "[*] Verifying token..." -ForegroundColor Cyan
try {
    $user = Invoke-GitHubApi -Method GET -Uri "https://api.github.com/user"
    $username = $user.login
    Write-Host "[+] Authenticated as: $username" -ForegroundColor Green
}
catch {
    Write-Host "[!] Token invalid or API error: $_" -ForegroundColor Red
    exit 1
}

Write-Host "[*] Checking if repo '$RepoName' exists..." -ForegroundColor Cyan
$existing = $null
try {
    $existing = Invoke-GitHubApi -Method GET -Uri "https://api.github.com/repos/$username/$RepoName"
}
catch {
    $existing = $null
}

if ($existing -and $existing.id) {
    Write-Host "[!] Repo already exists: https://github.com/$username/$RepoName" -ForegroundColor Yellow
    $overwrite = Read-Host "  Use existing? [y/N]"
    if ($overwrite -ne "y") { exit 1 }
    $created = $existing
}
else {
    Write-Host "[*] Creating private repo '$RepoName'..." -ForegroundColor Cyan
    try {
        $created = Invoke-GitHubApi -Method POST -Uri "https://api.github.com/user/repos" -Body @{
            name        = $RepoName
            description = $Description
            private     = $true
            auto_init   = $false
        }
        Write-Host "[+] Repo created: https://github.com/$username/$RepoName" -ForegroundColor Green
    }
    catch {
        $err = $_.Exception.Response
        if ($err) {
            $stream = $err.GetResponseStream()
            $reader = New-Object System.IO.StreamReader($stream)
            $bodyText = $reader.ReadToEnd()
            Write-Host "[!] Failed: $bodyText" -ForegroundColor Red
        }
        else {
            Write-Host "[!] Failed: $_" -ForegroundColor Red
        }
        exit 1
    }
}

$projectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $projectRoot

if (-not (Test-Path ".git")) {
    Write-Host "[*] Initializing git..." -ForegroundColor Cyan
    git init -b $Branch | Out-Null
}

$gitUserName  = git config user.name  2>$null
$gitUserEmail = git config user.email 2>$null
if (-not $gitUserName)  { git config user.name  $username }
if (-not $gitUserEmail) { git config user.email "$username@users.noreply.github.com" }

$status = git status --porcelain
if ($status) {
    Write-Host "[*] Staging files..." -ForegroundColor Cyan
    git add -A
    Write-Host "[*] Creating initial commit..." -ForegroundColor Cyan
    git commit -m "Initial commit - cashier system" | Out-Null
}

$authUrl = "https://${token}@github.com/$username/$RepoName.git"

git remote remove origin 2>$null

Write-Host "[*] Pushing to GitHub..." -ForegroundColor Cyan
git push -u $authUrl $Branch 2>&1 | ForEach-Object { Write-Host "  $_" }

if ($LASTEXITCODE -eq 0) {
    Write-Host ""
    Write-Host "[+] SUCCESS" -ForegroundColor Green
    Write-Host "    Repo:    https://github.com/$username/$RepoName" -ForegroundColor Green
    Write-Host "    Clone:   git clone https://github.com/$username/$RepoName.git" -ForegroundColor Green
    Write-Host ""
    Write-Host "[!] IMPORTANT - revoke this token NOW:" -ForegroundColor Yellow
    Write-Host "    https://github.com/settings/tokens" -ForegroundColor Yellow
    Write-Host ""
    Write-Host "[*] For future pushes use GitHub CLI or SSH key." -ForegroundColor Cyan
}
else {
    Write-Host "[!] Push failed." -ForegroundColor Red
    exit 1
}
