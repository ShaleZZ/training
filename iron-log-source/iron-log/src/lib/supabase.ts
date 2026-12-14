import { createClient } from '@supabase/supabase-js'
import { tables, type Base, type Rows, type TableName } from '../types'
import { LogDB, wins } from './db'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
export const cloud = import.meta.env.MODE !== 'codex' && url && key ? createClient(url, key) : null

function normalizeStamps<T extends Base>(row: T): T {
  return { ...row, created_at:new Date(row.created_at).toISOString(), updated_at:new Date(row.updated_at).toISOString(),
    deleted_at:row.deleted_at ? new Date(row.deleted_at).toISOString() : null }
}

export async function sync(db: LogDB) {
  if (!cloud) return
  const client = cloud
  const chunkSize = 200
  for (const name of tables) {
    const remote = new Map<string, Base>()
    let cursor: string | undefined
    while (true) {
      const query = client.from(name).select('*').eq('user_id',db.userId).order('id').limit(chunkSize)
      const { data, error } = await (cursor ? query.gt('id',cursor) : query)
      if (error) throw error
      for (const row of data) remote.set(row.id, normalizeStamps(row))
      if (data.length < chunkSize) break
      cursor = data[data.length-1].id
    }
    const table = db.rows(name)
    const push = await table.toArray().then(rows => rows.filter(row => wins(row, remote.get(row.id))))
    for (let index=0; index<push.length; index+=chunkSize) {
      const items = push.slice(index,index+chunkSize)
      const { data, error } = await client.rpc('merge_log_rows', { relation: name, payload: items })
      if (error) throw error
      for (const row of data as Base[]) remote.set(row.id, normalizeStamps(row))
    }
    await db.transaction('rw', table, async () => {
      const local = new Map((await table.toArray()).map(row => [row.id, row]))
      const incoming = [...remote.values()].filter(row => wins(row, local.get(row.id)))
      if (incoming.length) await table.bulkPut(incoming as Rows[TableName][])
    })
  }
}
export const cloudMessage = (error: unknown) => {
  if (error && typeof error === 'object' && 'message' in error) return String(error.message)
  return '请求失败，请检查连接后重试。'
}
export type CloudTable = TableName
