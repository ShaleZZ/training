type Pin = { salt: number[]; digest: string }
const attemptsKey = 'iron-log-pin-attempts-v1'
const key = 'iron-log-pin-v1'
export const storedPin = (): Pin | null => {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') } catch { return null }
}
async function digest(pin: string, salt: Uint8Array<ArrayBuffer>) {
  const secret = await crypto.subtle.importKey('raw',new TextEncoder().encode(pin),'PBKDF2',false,['deriveBits'])
  const value = await crypto.subtle.deriveBits({name:'PBKDF2',salt,iterations:310000,hash:'SHA-256'},secret,256)
  return Array.from(new Uint8Array(value),byte => byte.toString(16).padStart(2,'0')).join('')
}
export async function savePin(pin: string) {
  if (!/^\d{4,8}$/.test(pin)) throw new Error('请输入 4–8 位数字 PIN')
  const salt = crypto.getRandomValues(new Uint8Array(16))
  localStorage.setItem(key,JSON.stringify({salt:[...salt],digest:await digest(pin,salt)}))
  localStorage.removeItem(attemptsKey)
}
export async function checkPin(pin: string) {
  const saved = storedPin()
  if (!saved) return true
  const tries = JSON.parse(localStorage.getItem(attemptsKey) ?? '{"count":0,"until":0}') as {count:number;until:number}
  if (tries.until > Date.now()) throw new Error('尝试次数过多，30 秒后重试')
  if (await digest(pin,Uint8Array.from(saved.salt)) === saved.digest) {
    localStorage.removeItem(attemptsKey)
    return true
  }
  const count = tries.until ? 1 : tries.count+1
  localStorage.setItem(attemptsKey,JSON.stringify({count,until:count>=5 ? Date.now()+30000 : 0}))
  return false
}
export function clearPin() { localStorage.removeItem(key); localStorage.removeItem(attemptsKey) }
