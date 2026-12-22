import {serve} from '../../../server/api.mjs'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export const maxDuration=60
export async function GET(request){return serve(request)}
export const POST=GET
export const PUT=GET
export const PATCH=GET
