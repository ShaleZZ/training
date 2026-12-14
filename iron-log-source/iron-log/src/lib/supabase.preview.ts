export const cloud = null
export async function sync() {}
export const cloudMessage = (error: unknown) => error instanceof Error ? error.message : '本地操作失败，请重试。'
