import {serve} from '../../../server/api.mjs'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export async function GET(request){return serve(request)}
export const HEAD=GET
