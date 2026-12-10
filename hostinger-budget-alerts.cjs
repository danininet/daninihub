'use strict';
// Durable notification intent only. No outbound mail or implicit retry.
// A unique period/threshold pair prevents duplicate events under concurrency.
async function initializeBudgetAlerts(pool){
 await pool.execute(`CREATE TABLE IF NOT EXISTS danini_ai_budget_alerts (
 period_key VARCHAR(96) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 threshold SMALLINT UNSIGNED NOT NULL, reserved_micro_eur INT UNSIGNED NOT NULL,
 limit_micro_eur INT UNSIGNED NOT NULL, state VARCHAR(24) NOT NULL DEFAULT 'authorization_hold',
 created_at BIGINT NOT NULL, PRIMARY KEY(period_key,threshold)
 ) ENGINE=InnoDB`);
}
async function recordBudgetThresholds(conn,key,used,limit,now=new Date()){
 if(!/^finance:eur:(day:\d{4}-\d{2}-\d{2}|month:\d{4}-\d{2})$/.test(key)||!Number.isSafeInteger(used)||used<0||!Number.isSafeInteger(limit)||limit<=0)throw Error('invalid_budget_alert');
 for(const threshold of [80,100]){
  if(used*100<threshold*limit)continue;
  await conn.execute("INSERT INTO danini_ai_budget_alerts (period_key,threshold,reserved_micro_eur,limit_micro_eur,state,created_at) VALUES (?,?,?,?,'authorization_hold',?) ON DUPLICATE KEY UPDATE period_key=VALUES(period_key)",[key,threshold,used,limit,Math.floor(now.getTime()/1000)]);
 }
}
// Prepared payload for the existing Brevo outbox. Not dispatched; approval and
// an owner-only recipient must be verified before wiring the existing mail adapter.
function budgetAlertMessage(alert,recipient){
 if(typeof recipient!=='string'||!/^\S+@[^\s@]+\.[^\s@]+$/.test(recipient)||!['80','100'].includes(String(alert.threshold)))throw Error('invalid_alert_message');
 const eur=n=>(n/1000000).toFixed(6);
 return {to:[{email:recipient}],subject:'DANINI AI Budget '+alert.threshold+'%',textContent:'Period: '+alert.period+'\nReserved maximum: '+eur(alert.reservedMicroEur)+' EUR\nLimit: '+eur(alert.limitMicroEur)+' EUR\nNot actual provider invoice.'};
}
module.exports={initializeBudgetAlerts,recordBudgetThresholds,budgetAlertMessage};
