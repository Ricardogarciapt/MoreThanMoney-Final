import { juntarCookies } from '@/lib/skool/cliente'
import assert from 'node:assert'
// Renovar só a firewall mantém o auth_token guardado.
const r = juntarCookies('auth_token=A; client_id=C1; aws-waf-token=W1', 'aws-waf-token=W2; client_id=C2')
assert.strictEqual(r, 'auth_token=A; client_id=C2; aws-waf-token=W2'); console.log('ok', r)
