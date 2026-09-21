Add-Type -AssemblyName System.Security

# --- Random string helper ---
function New-RandomString([int]$Length) {
    $bytes = New-Object byte[] $Length
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    $rng.GetBytes($bytes)
    return [Convert]::ToBase64String($bytes).TrimEnd('=')
}

# --- URL-safe base64 helper ---
function To-UrlSafeBase64([byte[]]$bytes) {
    $b64 = [Convert]::ToBase64String($bytes)
    return $b64.TrimEnd('=').Replace('+', '-').Replace('/', '_')
}

# --- Generate VAPID keys (ECDSA P-256, standard web-push format) ---
$cng = New-Object System.Security.Cryptography.ECDsaCng 256
$params = $cng.ExportParameters($true)
if (-not $params.D) {
    Write-Host "[!] Failed to export EC parameters." -ForegroundColor Red
    exit 1
}
$pubBytes = New-Object byte[] 65
$pubBytes[0] = 4
$params.Q.X.CopyTo($pubBytes, 1)
$params.Q.Y.CopyTo($pubBytes, 33)
$privBytes = $params.D
$cng.Dispose()

$vapidPublic = To-UrlSafeBase64 $pubBytes
$vapidPrivate = To-UrlSafeBase64 $privBytes

# --- Generate other secrets ---
$sessionSecret = New-RandomString 48
$webhookSecret = "tw_" + (New-RandomString 32)

Write-Host "================================================" -ForegroundColor Cyan
Write-Host " COPY THESE INTO VERCEL ENVIRONMENT VARIABLES" -ForegroundColor Cyan
Write-Host "================================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "TELEGRAM_WEBHOOK_SECRET=$webhookSecret"
Write-Host ""
Write-Host "NEXT_PUBLIC_APP_URL=https://cashier-system-backend.vercel.app"
Write-Host ""
Write-Host "SESSION_SECRET=$sessionSecret"
Write-Host ""
Write-Host "NEXT_PUBLIC_ENABLE_SW=true"
Write-Host ""
Write-Host "VAPID_PUBLIC_KEY=$vapidPublic"
Write-Host ""
Write-Host "VAPID_PRIVATE_KEY=$vapidPrivate"
Write-Host ""
Write-Host "VAPID_SUBJECT=mailto:admin@example.com"
Write-Host ""
Write-Host "================================================" -ForegroundColor Cyan
Write-Host " Replace VAPID_SUBJECT email with your real email" -ForegroundColor Yellow
Write-Host "================================================" -ForegroundColor Cyan