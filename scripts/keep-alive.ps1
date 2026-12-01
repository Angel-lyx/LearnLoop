# LearnLoop 守护脚本：计划任务每 3 分钟跑一次
#
# 职责：
#   1. 8000 端口没人监听 → 重新拉起后端
#   2. cloudflared 隧道进程不在了 → 重新开隧道，并把新地址写回桌面「当前分享链接.txt」
#   3. 隧道进程还在但链接打不开（连续失败）→ 重开隧道
#
# 这个脚本不弹窗、不打开浏览器，只写日志：%TEMP%\learnloop-keepalive.log

$ErrorActionPreference = "Continue"

$root = Split-Path -Parent $PSScriptRoot
$backend = Join-Path $root "backend"
$python = Join-Path $backend ".venv\Scripts\python.exe"
$cloudflared = Join-Path $env:LOCALAPPDATA "LearnLoop\cloudflared.exe"
$port = 8000
$urlFile = Join-Path ([Environment]::GetFolderPath("Desktop")) "当前分享链接.txt"
$logFile = Join-Path $env:TEMP "learnloop-keepalive.log"
$tunnelLog = Join-Path $env:TEMP "learnloop-tunnel.log"
$pidFile = Join-Path $env:TEMP "learnloop-tunnel.pid"

# 防重入：两次检查间隔太近就直接退出，避免同时拉起两个隧道互相踩
$lockFile = Join-Path $env:TEMP "learnloop-keepalive.lock"
if (Test-Path $lockFile) {
    $age = (Get-Date) - (Get-Item $lockFile).LastWriteTime
    if ($age.TotalSeconds -lt 90) { return }
}
Set-Content -Path $lockFile -Value (Get-Date -Format "o") -Encoding UTF8

function Write-Log {
    param([string]$Message)
    $line = "[{0}] {1}" -f (Get-Date -Format "yyyy-MM-dd HH:mm:ss"), $Message
    Add-Content -Path $logFile -Value $line -Encoding UTF8
}

function Test-Port {
    param([int]$Port)
    return [bool](Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction SilentlyContinue)
}

function Start-Server {
    $env:DATA_DIR = Join-Path $backend "data"
    $env:SESSION_COOKIE_SECURE = "false"
    $srvArgs = @("-m", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "$port", "--workers", "1")
    Start-Process -FilePath $python -ArgumentList $srvArgs -WorkingDirectory $backend -WindowStyle Hidden
    Write-Log "已重新启动后端 uvicorn"
}

function Start-Tunnel {
    if (Test-Path $pidFile) {
        $oldPid = Get-Content $pidFile -ErrorAction SilentlyContinue | Select-Object -First 1
        if ($oldPid) { Stop-Process -Id $oldPid -Force -ErrorAction SilentlyContinue }
    }
    Remove-Item $tunnelLog, "$tunnelLog.out" -ErrorAction SilentlyContinue

    for ($attempt = 1; $attempt -le 5; $attempt++) {
        # 先清掉所有残留的 cloudflared，避免多开互相抢同一个出口被 429
        Get-Process -Name cloudflared -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
        Start-Sleep -Seconds 2
        $cfArgs = @("tunnel", "--url", "http://127.0.0.1:$port", "--no-autoupdate")
        $proc = Start-Process -FilePath $cloudflared -ArgumentList $cfArgs `
            -RedirectStandardOutput "$tunnelLog.out" -RedirectStandardError $tunnelLog `
            -WindowStyle Hidden -PassThru
        Set-Content -Path $pidFile -Value $proc.Id

        $url = $null
        $deadline = (Get-Date).AddSeconds(25)
        while ((Get-Date) -lt $deadline -and -not $url) {
            Start-Sleep -Seconds 2
            if (Test-Path $tunnelLog) {
                $m = Select-String -Path $tunnelLog -Pattern "https://[a-z0-9\-]+\.trycloudflare\.com" -AllMatches | Select-Object -First 1
                if ($m) { $url = $m.Matches[0].Value }
            }
        }

        if ($url) {
            # 光有地址不算数，要真的能打开才写进桌面
            $reachable = $false
            $probe = (Get-Date).AddSeconds(25)
            while ((Get-Date) -lt $probe -and -not $reachable) {
                try {
                    $r = Invoke-WebRequest -Uri $url -TimeoutSec 8 -UseBasicParsing
                    $reachable = ($r.StatusCode -eq 200)
                } catch {
                    $reachable = $false
                }
                if (-not $reachable) { Start-Sleep -Seconds 3 }
            }
            if ($reachable) {
                Set-Content -Path $urlFile -Value $url -Encoding UTF8
                Write-Log "隧道已重建并通过验证，新链接：$url"
                return $url
            }
            Write-Log "隧道拿到地址但打不开：$url，重试"
        }

        Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
        Start-Sleep -Seconds 5
    }

    Write-Log "隧道重建失败（连续 5 次），下次再试"
    return $null
}

# 1) 后端
if (-not (Test-Port -Port $port)) {
    Start-Server
    Start-Sleep -Seconds 6
}

# 2) 隧道进程
$tunnelAlive = $false
if (Test-Path $pidFile) {
    $pidValue = Get-Content $pidFile -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($pidValue -and (Get-Process -Id $pidValue -ErrorAction SilentlyContinue)) { $tunnelAlive = $true }
}
if (-not $tunnelAlive) {
    Start-Tunnel
    return
}

# 3) 链接是否真的能打开
if (Test-Path $urlFile) {
    $url = (Get-Content $urlFile -ErrorAction SilentlyContinue | Select-Object -First 1)
    if ($url) {
        $ok = $false
        try {
            $r = Invoke-WebRequest -Uri $url -TimeoutSec 12 -UseBasicParsing
            $ok = ($r.StatusCode -eq 200)
        } catch {
            $ok = $false
        }
        if (-not $ok) {
            Write-Log "链接 $url 打不开，重建隧道"
            Start-Tunnel
        }
    }
}
