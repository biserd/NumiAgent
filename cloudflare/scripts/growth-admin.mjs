import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {z} from 'zod'

const [stage,operation]=process.argv.slice(2)
const config=JSON.parse(readFileSync('wrangler.deploy.json','utf8'))
if(!['staging','production'].includes(stage)||config.name!=='numisgraph-'+stage||config.vars.APP_MODE!==stage)
  throw Error('Verify deployment target')
if(!['grant','revoke'].includes(operation))throw Error('Choose grant or revoke')
const email=z.email().safeParse(readFileSync(0,'utf8').trim().toLowerCase())
if(!email.success)throw Error('Supply one authorized sign-in address through stdin')
const hash=createHash('sha256').update(email.data).digest('hex')
const sql=operation==='grant'?"INSERT OR IGNORE INTO engine_admin VALUES('"+hash+"')":"DELETE FROM engine_admin WHERE email_hash='"+hash+"'"
const result=JSON.parse(execFileSync(process.execPath,['node_modules/wrangler/bin/wrangler.js','d1','execute','DB',
  '--config','wrangler.deploy.json','--remote','--json','--command',sql],{encoding:'utf8'}))
if(!result[0]?.success)throw Error('Admin change failed')
console.log('Admin '+operation+' applied to '+stage)
