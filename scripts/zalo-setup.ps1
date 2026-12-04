Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$secret = Read-Host 'Bot Token (nhập ẩn)' -AsSecureString
$pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secret)
try {
    $botToken = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
    if ($botToken -notmatch '^[\w:-]+$') { throw 'Token có định dạng không hợp lệ.' }

    $nonce = [Guid]::NewGuid().ToString('N').Substring(0, 12)
    $phrase = "NOA $nonce"
    Write-Host "Nhắn đúng nội dung sau trong cuộc trò chuyện riêng giữa tài khoản nhận báo cáo và bot: $phrase"
    Write-Host 'Đang chờ tin nhắn (tối đa 3 phút)...'
    $deadline = [DateTime]::UtcNow.AddMinutes(3)
    while ([DateTime]::UtcNow -lt $deadline) {
        try {
            $update = Invoke-RestMethod -Method Post -Uri "https://bot-api.zaloplatforms.com/bot$botToken/getUpdates" `
                -ContentType 'application/json' -Body '{"timeout":20}' -TimeoutSec 25 -ErrorAction Stop
        } catch {
            throw 'Không gọi được getUpdates. Kiểm tra token và dùng bot mới chưa cấu hình webhook.'
        }
        $result = if ($update.PSObject.Properties['result']) { $update.result } else { $null }
        $message = if ($result -and $result.PSObject.Properties['message']) { $result.message } else { $null }
        if ($message -and $message.PSObject.Properties['text'] -and $message.text -ceq $phrase -and $message.chat.chat_type -eq 'PRIVATE') {
            Write-Host ('ZALO_CHAT_ID = ' + $message.chat.id)
            return
        }
        Start-Sleep -Seconds 1
    }
    throw 'Chưa nhận được đúng tin nhắn ghép nối. Chạy lại để lấy mã mới.'
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
    $botToken = $null
    $secret.Dispose()
}
