import {connect,failure} from './connection.mjs'
import {staticFiles} from './backup.mjs'
try{
  const count=Object.keys(await staticFiles()).length
  console.log('Bundled files verified:',count)
  const {counts}=await connect()
  console.log(counts.julz_store||counts.julz_reviews?'This destination contains data. Verify it before continuing.':'Ready for a first import. No changes made.')
}catch(e){failure(e)}
