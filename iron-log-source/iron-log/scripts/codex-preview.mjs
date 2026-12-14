import { readFile, readdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
const destination = process.argv[2]
if (!destination) throw new Error('请提供 Codex 预览 HTML 的输出路径')
const contents = await readdir('dist-codex/assets')
const scriptName = contents.find(f => f.endsWith('.js'))
const styleName = contents.find(f => f.endsWith('.css'))
const [script,style,photo] = await Promise.all([
  readFile('dist-codex/assets/'+scriptName,'utf8'),
  readFile('dist-codex/assets/'+styleName,'utf8'),
  readFile('public/images/training.jpg'),
])
const styles=style.replaceAll('/images/training.jpg','data:image/jpeg;base64,'+photo.toString('base64'))
const previewCss = `
  #iron-log-codex { background:#141515; }
  #iron-log-codex .iron-app { min-height:0; }
  #iron-log-codex .sidebar { height:auto; min-height:680px; position:relative; }
  #iron-log-codex .content { padding-bottom:24px; }
  @media(max-width:900px) {
    #iron-log-codex .iron-app { display:flex; flex-direction:column; }
    #iron-log-codex .bottom-nav { order:-1; position:sticky; top:0; }
    #iron-log-codex .sidebar.open { position:fixed; height:100%; }
  }
`
const fragment='<div id="iron-log-codex"></div>\n<style>'+styles+previewCss+'</style>\n<script type="module">\n'+
  script.replace(/<\/script/gi,'<\\/script')+'\n</script>\n'
if (Buffer.byteLength(fragment) >= 1000000) throw new Error('Codex 预览超过 1 MB')
await writeFile(resolve(destination),fragment,'utf8')
console.log('已生成预览，'+Buffer.byteLength(fragment)+' 字节')
