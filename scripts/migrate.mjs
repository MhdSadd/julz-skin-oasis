import {ensure,readBackup} from './backup.mjs'
import {connect,failure} from './connection.mjs'
import {move} from './restore.mjs'
try{
  const [, ,mode,path,...rest]=process.argv
  ensure(['check','apply','verify'].includes(mode)&&path&&!rest.length,'Include the path to your downloaded julz-backup.ndjson file.')
  const backup=await readBackup(path)
  const c=backup.record.content
  console.log('Verified backup from',backup.pausedAt,'| revision',backup.record.revision)
  console.log(c.products.length,'products,',c.categories.length,'categories,',c.services.length,'services,',c.banners.length,'banners')
  console.log('Reviews:',...['pending','published','hidden'].map(state=>state+' '+backup.reviews.filter(r=>r.status===state).length))
  console.log(backup.staticCount,'bundled files,',backup.files.length,'uploads')
  if(mode==='check')console.log('BACKUP OK. No network or database changes.')
  else{
    const target=await connect()
    if(mode==='apply')ensure(!target.config.enabled,'Set JULZ_WRITES_ENABLED=false in your local migration environment.')
    await move(mode,path,backup,target)
    console.log('VERIFIED. Catalogue, reviews and uploaded media match the backup.')
  }
}catch(e){failure(e)}
