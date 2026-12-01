import {randomUUID} from 'node:crypto';
import {createUser} from '../../server/database.mjs';
import {adminAccess} from '../../server/admin-access.mjs';
import {syntheticPassword} from './fixture.mjs';

export async function authorizeFixtureFinance(db,user){
 const access=await adminAccess(db,user);
 if(!access)throw Error('Expected a synthetic staff identity for finance');
 await db.prepare('INSERT INTO system_settings(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value')
  .run('finance_access:'+user.id,JSON.stringify({state:'ACTIVE',userId:user.id,email:user.email,adminFingerprint:access.fingerprint}));
}

export async function addFixtureFinance(f){
 const user=await createUser(f.db,'finance-'+randomUUID()+'@synthetic.invalid',syntheticPassword,'SYNTHETIC Finance','admin');
 await authorizeFixtureFinance(f.db,user);
 const login=await f.request('/auth/admin-login',{email:user.email,password:syntheticPassword});
 if(login.status!==200)throw Error('Finance login failed in isolated fixture');
 f.users.finance=user;
 f.sessions.finance={cookie:login.cookie,csrf:login.body.csrf,role:'admin'};
 f.settle=async(order,status='succeeded')=>f.expect('/phase2/sandbox',{orderId:order.id,status},f.sessions.finance);
}
