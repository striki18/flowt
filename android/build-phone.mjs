// From repository root: node android/build-phone.mjs, then assembleDebug.
import {build} from 'vite'
import {execFileSync} from 'node:child_process'
import {cpSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import capacitorConfig from '../capacitor.config.ts'
if (process.argv.includes('--private-worker')) process.env.VITE_FLOWT_PRIVATE_WORKER = 'true'
await build({configFile:resolve('android/vite.phone.mjs')})
execFileSync(process.execPath,[resolve('scripts/build-offline.mjs')],{cwd:'android/build/phone'})
cpSync('android/build/phone/dist','android/app/src/main/assets/public',{recursive:true})

writeFileSync('android/app/src/main/assets/capacitor.config.json',JSON.stringify(capacitorConfig,null,2)+'\n')
execFileSync(process.execPath,[resolve('node_modules/@capacitor/cli/bin/capacitor'),'update','android'],{stdio:'inherit'})
