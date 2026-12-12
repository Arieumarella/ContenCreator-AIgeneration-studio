// End-to-end auth + per-user isolation smoke test.
// Usage: node scripts/test-auth-isolation.mjs
import { randomUUID } from 'crypto'

const BASE = process.env.BASE_URL || 'http://localhost:3001'
let failures = 0

function check(label, cond, extra = '') {
  if (cond) {
    console.log(`  ok   ${label}`)
  } else {
    failures++
    console.error(`  FAIL ${label}${extra ? ` -> ${extra}` : ''}`)
  }
}

class Client {
  constructor() {
    this.cookie = ''
  }

  async req(method, path, body) {
    const headers = { 'Content-Type': 'application/json' }
    if (this.cookie) headers.Cookie = this.cookie
    const res = await fetch(`${BASE}/api${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    const setCookie = res.headers.getSetCookie?.() || []
    for (const c of setCookie) {
      const pair = c.split(';')[0]
      if (pair.startsWith('cliper_session=')) this.cookie = pair
    }
    let data = null
    try { data = await res.json() } catch {}
    return { status: res.status, data }
  }

  get(path) { return this.req('GET', path) }
  post(path, body) { return this.req('POST', path, body) }
  put(path, body) { return this.req('PUT', path, body) }
  patch(path, body) { return this.req('PATCH', path, body) }
  delete(path) { return this.req('DELETE', path) }
}

async function main() {
  console.log(`Auth isolation test against ${BASE}`)
  const admin = new Client()
  const suffix = randomUUID().slice(0, 8)
  const adminEmail = `admin-${suffix}@test.local`
  const userEmail = `user-${suffix}@test.local`
  const password = 'TestPassw0rd!'

  // unauthenticated access must fail
  const anon = new Client()
  const anonBrands = await anon.get('/brands')
  check('unauthenticated /brands -> 401', anonBrands.status === 401, String(anonBrands.status))

  const boot = await admin.get('/session/bootstrap')
  check('bootstrap reachable', boot.status === 200)

  if (boot.data?.needsSetup) {
    const setup = await admin.post('/session/setup', { email: adminEmail, password, name: 'Test Admin' })
    check('setup creates admin', setup.status === 200, JSON.stringify(setup.data))
  } else {
    console.log('  skip setup (users already exist); cannot create admin without credentials')
    const login = await admin.post('/session/login', { email: process.env.TEST_ADMIN_EMAIL, password: process.env.TEST_ADMIN_PASSWORD })
    check('admin login', login.status === 200, JSON.stringify(login.data))
  }

  const me = await admin.get('/session/me')
  check('admin /session/me returns user', me.status === 200 && me.data?.user?.role === 'admin', JSON.stringify(me.data))

  const brandName = `Test Brand ${suffix}`
  const createdBrand = await admin.post('/brands', { name: brandName, brandType: 'content' })
  check('admin can create brand', createdBrand.status === 201, JSON.stringify(createdBrand.data))
  const brandId = createdBrand.data?.brand?.id
  check('brand id returned', Boolean(brandId))

  const createdUser = await admin.post('/users', { email: userEmail, password, name: 'Test User', role: 'user' })
  check('admin can create user', createdUser.status === 201, JSON.stringify(createdUser.data))
  const userId = createdUser.data?.user?.id

  const user = new Client()
  const userLogin = await user.post('/session/login', { email: userEmail, password })
  check('second user can login', userLogin.status === 200, JSON.stringify(userLogin.data))

  const userMe = await user.get('/session/me')
  check('second user /session/me', userMe.status === 200 && userMe.data?.user?.id === userId)

  const userBrands = await user.get('/brands')
  check('second user sees no admin brands', userBrands.status === 200 && (userBrands.data?.brands || []).every((b) => b.id !== brandId))

  const crossGet = await user.get(`/brands/${brandId}`)
  check('second user cannot read admin brand (404)', crossGet.status === 404, String(crossGet.status))

  const crossUpdate = await user.put(`/brands/${brandId}`, { name: 'Hijacked' })
  check('second user cannot update admin brand', crossUpdate.status === 404, String(crossUpdate.status))

  const crossDelete = await user.delete(`/brands/${brandId}`)
  check('second user cannot delete admin brand', crossDelete.status === 404, String(crossDelete.status))

  const adminJobs = await admin.get('/jobs')
  check('admin can list own jobs', adminJobs.status === 200)

  const crossUsers = await user.get('/users')
  check('non-admin cannot access user management (403)', crossUsers.status === 403, String(crossUsers.status))

  const crossUsersCreate = await user.post('/users', { email: `x-${suffix}@test.local`, password, name: 'X' })
  check('non-admin cannot create users', crossUsersCreate.status === 403, String(crossUsersCreate.status))

  // cleanup
  if (brandId) await admin.delete(`/brands/${brandId}`)
  if (userId) await admin.delete(`/users/${userId}`)
  await user.post('/session/logout')
  await admin.post('/session/logout')

  console.log(failures === 0 ? '\nAll isolation checks passed.' : `\n${failures} check(s) failed.`)
  process.exit(failures === 0 ? 0 : 1)
}

main().catch((err) => {
  console.error('Test crashed:', err)
  process.exit(1)
})
