import { workerControl } from './control.ts'

Deno.serve(workerControl(name => Deno.env.get(name) || ''))
