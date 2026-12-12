import test from 'node:test';
import assert from 'node:assert/strict';
import {requestLogin} from '../../src/academy/auth.mjs';

test('production OTP mismatch is fail-closed and logs only bounded categories',async t=>{
 const warn=t.mock.method(console,'warn',()=>{});
 const clock=t.mock.method(Date,'now',()=>1800000000000);
 const env={ACADEMY_AUTH_ENABLED:'true',ACADEMY_AUTH_SECRET:'s'.repeat(50),
  DANINI_DB:{},SITE_ORIGIN:'https://daninihub.com',DANINI_TURNSTILE_SITEKEY:'test',
  DANINI_TURNSTILE_SECRET:'test',BREVO_API_KEY:'test',DANINI_BREVO_SENDER:'sender@example.invalid',
  ACADEMY_INVITE_ONLY:'true',MAIL_TEST_RECIPIENTS:'invited@example.invalid'};
 const deny=(email,language)=>assert.rejects(requestLogin({},env,{email,language}),
  {status:403,message:'test_recipient_only'});
 await deny('other@example.invalid','sr');
 await deny('other@example.invalid','de');
 assert.equal(warn.mock.callCount(),1);
 clock.mock.mockImplementation(()=>1800000060001);
 await deny('other\u200b@example.invalid','de');
 clock.mock.mockImplementation(()=>1800000120002);
 env.MAIL_TEST_RECIPIENTS='"invited@example.invalid"';
 await deny('invited@example.invalid','sr');
 assert.deepEqual(warn.mock.calls.map(c=>c.arguments),['address_mismatch','input_format','configuration_format']
  .map(reason=>['[academy] test_recipient_only',reason]));
});
