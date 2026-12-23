// Reuse existing GitHub Actions RFQ isolated MariaDB service. The real wire
// protocol is tested only on isolated CI, not against Hostinger or production.
// For local QA a separately provisioned embedded fixture adapter can be supplied.
import mysql from 'mysql2/promise';
export function embeddedPool(){
 if(process.env.GITHUB_ACTIONS!=='true'||process.env.RFQ_ISOLATED_DB!=='1')throw Error('CI isolated MariaDB only');
 return mysql.createPool({host:'127.0.0.1',port:3306,user:'rfq_test',password:'rfq_test_only',database:'rfq_test',connectionLimit:5});
}
