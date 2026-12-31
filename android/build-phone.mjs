// From repository root: node android/build-phone.mjs, then assembleDebug.
import {build} from 'vite'
import {execFileSync} from 'node:child_process'
import {cpSync} from 'node:fs'
import {resolve} from 'node:path'
await build({configFile:resolve('android/vite.phone.mjs')})
execFileSync(process.execPath,[resolve('scripts/build-offline.mjs')],{cwd:'android/build/phone'})
cpSync('android/build/phone/dist','android/app/src/main/assets/public',{recursive:true})

