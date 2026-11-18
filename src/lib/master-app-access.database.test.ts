import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, afterAll, expect, it } from "vitest";
let db: PGlite;
const master="00000000-0000-4000-8000-000000000002";
beforeAll(async()=>{
 db=new PGlite();
 await db.exec(`CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role; CREATE SCHEMA auth;
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT '${master}'::uuid $$;
 CREATE TABLE auth.users(id uuid PRIMARY KEY,raw_user_meta_data jsonb);
 CREATE TABLE profiles(id uuid,email text); CREATE FUNCTION is_uplist_owner() RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
 CREATE TABLE devices(id uuid DEFAULT gen_random_uuid(),reseller_id uuid,legacy_id text);
 CREATE TABLE user_store(user_id uuid,key text,value jsonb);`);
 await db.exec(readFileSync('drizzle/migrations/0029_reseller_module_structure.sql','utf8'));
 await db.exec(readFileSync('drizzle/migrations/0039_master_app_access_and_contacts.sql','utf8'));
 await db.exec(readFileSync('drizzle/migrations/0040_master_demo_300_devices.sql','utf8'));
 await db.query('INSERT INTO auth.users VALUES($1,$2)',[master,{display_name:'Parceiro',phone:'8592173306'}]);
 await db.query('INSERT INTO reseller_masters(user_id) VALUES($1)',[master]);
},30000);
afterAll(async()=>{await db.close();});
it('stores Master name and phone from registration',async()=>{
 expect((await db.query('SELECT display_name,contact_phone FROM reseller_masters')).rows).toEqual([{display_name:'Parceiro',contact_phone:'8592173306'}]);
});
it('active zero-credit Master has app access without becoming Owner',async()=>{
 expect((await db.query<{ l: unknown }>('SELECT uplist_commercial_license() AS l')).rows[0]?.l).toMatchObject({model:'commercial_master',scope:'app',valid:true,device_limit:300,plan:'pro'});
 expect((await db.query('SELECT uplist_commercial_app_allowed() AS ok')).rows).toEqual([{ok:true}]);
 expect((await db.query('SELECT balance FROM reseller_credit_wallets')).rows).toEqual([{balance:0}]);
});
it('limits Master devices to 300 while allowing edits',async()=>{
 await db.query("INSERT INTO devices(reseller_id,legacy_id) SELECT $1,'sample-'||n FROM generate_series(1,300)n",[master]);
 await expect(db.query("INSERT INTO devices(reseller_id,legacy_id) VALUES($1,'extra')",[master])).rejects.toThrow('300 aparelhos');
 await db.query('UPDATE devices SET legacy_id=legacy_id WHERE reseller_id=$1',[master]);
 expect((await db.query('SELECT count(*)::int AS total FROM devices')).rows).toEqual([{total:300}]);
});
it('legacy mirror cannot bypass Master cap',async()=>{
 await expect(db.query("INSERT INTO user_store VALUES($1,'toolpro.clients',$2)",[master,JSON.stringify(Array.from({length:301},(_,i)=>({id:`new-${i}`})))])).rejects.toThrow('300 aparelhos');
});
it('suspended Master retains commercial identity but not app access',async()=>{
 await db.exec("UPDATE reseller_masters SET status='suspended'");
 expect((await db.query<{ l: unknown }>('SELECT uplist_commercial_license() AS l')).rows[0]?.l).toMatchObject({model:'commercial_master',scope:'management',valid:false});
 expect((await db.query('SELECT uplist_commercial_app_allowed() AS ok')).rows).toEqual([{ok:false}]);
});
it('invited Master signup rejects missing or incomplete contact information',async()=>{
 await expect(db.query('INSERT INTO auth.users VALUES($1,$2)',[crypto.randomUUID(),{master_invite_token:'a'.repeat(64),display_name:'Novo',phone:'119'}])).rejects.toThrow('nome e telefone');
});