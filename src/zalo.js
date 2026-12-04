export async function zalo(token, method, payload) {
  if (!/^[\w:-]+$/.test(token ?? '')) throw new Error('Zalo Bot chưa có token hợp lệ.');
  try {
    const response = await fetch(`https://bot-api.zaloplatforms.com/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(method === 'getUpdates' ? 35000 : 12000),
    });
    const data = await response.json();
    if (response.ok && data.ok) return data.result;
    const code = Number(data.error_code) || response.status;
    throw new Error(`Zalo Bot API từ chối yêu cầu (mã ${code}).`);
  } catch (error) {
    if (error.message.startsWith('Zalo Bot API từ chối')) throw error;
    throw new Error('Không nhận được phản hồi từ Zalo Bot API.');
  }
}
