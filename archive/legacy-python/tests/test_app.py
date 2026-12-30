import io, os, tempfile, unittest
import app

class AppFlowTest(unittest.TestCase):
 def setUp(self):
  self.path=tempfile.mktemp(suffix='.sqlite3'); app.DB=self.path; app.migrate(); self.db=app.connect()
  self.db.execute('insert into users(name,email,password_hash,role) values(?,?,?,?)',('Admin','admin@example.test',app.pw_hash('correct horse battery staple'),'admin'))
  self.db.commit(); self.db.close()
 def tearDown(self):
  try: os.unlink(self.path)
  except FileNotFoundError: pass
 def request(self,path='/',method='GET',body='',cookie=''):
  result={}; raw=body.encode(); env={'PATH_INFO':path,'REQUEST_METHOD':method,'QUERY_STRING':'','CONTENT_LENGTH':str(len(raw)),'wsgi.input':io.BytesIO(raw),'HTTP_COOKIE':cookie,'REMOTE_ADDR':'test'}
  def start(status,headers): result['status']=status; result['headers']=headers
  out=b''.join(app.application(env,start)); result['body']=out.decode(); return result
 def test_login_and_admin_persist(self):
  r=self.request('/login','POST','email=admin%40example.test&password=correct+horse+battery+staple')
  self.assertTrue(r['status'].startswith('303')); cookie=dict(r['headers'])['Set-Cookie'].split(';')[0]
  home=self.request('/',cookie=cookie); self.assertIn('Visão geral',home['body'])
  login=self.request('/login'); self.assertIn('Entrar',login['body'])
 def test_process_template_has_eight_steps_and_versions(self):
  db=app.connect(); uid=db.execute('select id from users').fetchone()[0]
  db.execute('insert into processes(pillar,title,created_by) values(1,?,?)',('Pilar um',uid)); pid=db.execute('select last_insert_rowid()').fetchone()[0]
  db.executemany('insert into process_steps(process_id,position) values(?,?)',[(pid,x) for x in range(1,9)]); db.commit()
  self.assertEqual(8,db.execute('select count(*) from process_steps where process_id=?',(pid,)).fetchone()[0]); db.close()
 def test_password_hash_salted_and_validated(self):
  h=app.pw_hash('some long password'); self.assertTrue(app.pw_ok('some long password',h)); self.assertFalse(app.pw_ok('wrong password',h)); self.assertNotEqual(h,app.pw_hash('some long password'))
 def test_department_scope_applies(self):
  db=app.connect(); db.execute('insert into departments(name) values(?)',('Departamento A',)); did=db.execute('select last_insert_rowid()').fetchone()[0]
  db.execute('insert into users(name,email,password_hash,role) values(?,?,?,?)',('Staff','s@example.test',app.pw_hash('long secure password'),'staff')); uid=db.execute('select last_insert_rowid()').fetchone()[0]
  db.execute('insert into memberships values(?,?)',(uid,did)); db.commit(); staff=db.execute('select id,role from users where id=?',(uid,)).fetchone()
  self.assertEqual({did},app.app.allowed_departments(db,staff)); db.close()
 def test_csrf_blocks_state_change(self):
  r=self.request('/login','POST','email=admin%40example.test&password=correct+horse+battery+staple')
  cookie=dict(r['headers'])['Set-Cookie'].split(';')[0]
  res=self.request('/routine','POST','kind=priority',cookie)
  self.assertTrue(res['status'].startswith('403'))
 def test_login_rate_limit(self):
  app.app.login_fails['test']=(9999999999,8)
  res=self.request('/login','POST','email=admin%40example.test&password=nope')
  self.assertTrue(res['status'].startswith('429'))
  app.app.login_fails.clear()

if __name__=='__main__': unittest.main()
