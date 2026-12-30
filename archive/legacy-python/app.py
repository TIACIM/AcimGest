#!/usr/bin/env python3
"""Small dependency-free WSGI application for ACIM's four-pillar process."""
from __future__ import annotations
import argparse, hashlib, hmac, html, json, os, secrets, sqlite3, sys, time
from datetime import date, datetime, timedelta, timezone
from http import cookies
from urllib.parse import parse_qs
from wsgiref.simple_server import make_server

ROOT = os.path.dirname(os.path.abspath(__file__))
DB = os.environ.get('ACIM_DB', os.path.join(ROOT, 'acim.sqlite3'))
SECRET = os.environ.get('ACIM_SECRET', 'local-development-secret-change-before-deploy').encode()
ROLES = {'admin':'Administrador/TI','people':'Gestão de Pessoas','manager':'Gestora','staff':'Colaborador','superintendent':'Superintendência','president':'Presidência'}
PILLARS = {1:'Objetivos e divulgação',2:'Plano de atividades',3:'Rotina diária',4:'Acompanhamento'}

def connect():
    db=sqlite3.connect(DB); db.row_factory=sqlite3.Row; db.execute('PRAGMA foreign_keys=ON'); return db

def migrate():
    db=connect()
    with open(os.path.join(ROOT,'schema.sql'),encoding='utf-8') as f: db.executescript(f.read())
    db.execute('PRAGMA user_version=1'); db.commit(); db.close()

def pw_hash(password, salt=None):
    salt=salt or secrets.token_bytes(16)
    return salt.hex()+':'+hashlib.pbkdf2_hmac('sha256',password.encode(),salt,310000).hex()
def pw_ok(password, stored):
    try:
        s,v=stored.split(':'); return hmac.compare_digest(hashlib.pbkdf2_hmac('sha256',password.encode(),bytes.fromhex(s),310000).hex(),v)
    except Exception: return False
def esc(v): return html.escape('' if v is None else str(v),quote=True)

def create_admin():
    migrate(); db=connect()
    if db.execute('select count(*) from users').fetchone()[0]:
        print('Já existe usuário cadastrado.'); return
    name=input('Nome do primeiro administrador: ').strip(); email=input('E-mail: ').strip().lower()
    import getpass
    while True:
        p=getpass.getpass('Senha (mínimo 12 caracteres): ')
        if len(p)>=12 and p==getpass.getpass('Repita a senha: '): break
        print('As senhas devem coincidir e ter ao menos 12 caracteres.')
    db.execute('insert into users(name,email,password_hash,role) values(?,?,?,?)',(name,email,pw_hash(p),'admin')); db.commit(); print('Administrador criado.')

FIELDS={
 'departments':('Departamentos',[('name','Nome','text',1),('description','Descrição','textarea',0),('active','Ativo (1/0)','number',0)]),
 'cycles':('Ciclos anuais',[('year','Ano','number',1),('status','Situação: open/closed/archived','text',1)]),
 'objectives':('Objetivos',[('department_id','Departamento (ID)','number',1),('cycle_id','Ciclo (ID)','number',1),('title','Objetivo','text',1),('description','Descrição','textarea',0),('result','Resultado esperado','textarea',0),('change_needed','O que vai mudar','textarea',0),('target','Quanto / critério','text',0),('deadline','Prazo (AAAA-MM-DD)','date',0),('why','Por que importa','textarea',0),('acim_alignment','Contribuição para ACIM','textarea',0),('member_impact','Impacto para associado','textarea',0),('owner_id','Responsável (ID)','number',0),('status','Situação','select:draft|building|validation|approved|active|done|paused|archived',1)]),
 'goals':('Metas',[('objective_id','Objetivo (ID)','number',1),('parent_id','Meta-pai (ID)','number',0),('title','Meta','text',1),('description','Descrição','textarea',0),('period','Período: quarter/month/other','text',1),('expected','Resultado esperado','text',1),('unit','Unidade','text',0),('owner_id','Responsável (ID)','number',1),('starts_on','Início','date',0),('due_on','Prazo','date',1),('completion_criteria','Critério de conclusão','textarea',0),('status','Situação','text',1)]),
 'activities':('Atividades',[('goal_id','Meta (ID)','number',1),('title','Atividade','text',1),('description','Descrição','textarea',0),('owner_id','Responsável (ID)','number',1),('starts_on','Início','date',0),('due_on','Prazo','date',1),('priority','Prioridade: low/normal/high','text',0),('method','Como será feita','textarea',0),('resources','Recursos','textarea',0),('completion_criteria','Evidência de conclusão','textarea',0),('status','Situação: not_started/in_progress/done/late/blocked/cancelled','text',1),('important','Importante (1/0)','number',0),('urgent','Urgente (1/0)','number',0),('evidence','Observações/evidências','textarea',0)]),
 'indicators':('Indicadores',[('department_id','Departamento (ID)','number',1),('objective_id','Objetivo (ID)','number',0),('goal_id','Meta (ID)','number',0),('name','Nome','text',1),('definition','Definição','textarea',0),('method','Método/fórmula validada','textarea',1),('unit','Unidade','text',1),('periodicity','Periodicidade','text',1),('owner_id','Responsável (ID)','number',0),('source','Fonte dos dados','text',1),('direction','Direção: higher/lower/range','text',1)]),
 'actions':('Planos de ação',[('department_id','Departamento (ID)','number',1),('goal_id','Meta (ID)','number',0),('title','Problema/desvio','text',1),('context','Contexto','textarea',0),('factors','Fatores contribuintes','textarea',0),('different_action','O que será feito diferente','textarea',1),('owner_id','Responsável (ID)','number',1),('due_on','Prazo','date',1),('resources','Recursos','textarea',0),('status','Situação','text',1),('outcome','Resultado da ação','textarea',0)]),
 'meetings':('Reuniões e alinhamentos',[('department_id','Departamento (ID)','number',1),('kind','Tipo','text',1),('held_on','Data','date',1),('title','Título','text',1),('participants','Participantes','textarea',0),('notes','Pauta / análise','textarea',0),('decisions','Decisões','textarea',0),('next_steps','Encaminhamentos, responsáveis e prazos','textarea',0)]),
 'processes':('Nosso processo',[('pillar','Pilar (1 a 4)','number',1),('department_id','Departamento (ID; vazio para geral)','number',0),('title','Título do processo','text',1),('status','Situação: draft/review/approved/published/archived','text',1)]),
 'feedback':('Feedback S-C-I (restrito)',[('department_id','Departamento (ID)','number',1),('recipient_id','Pessoa (ID)','number',0),('held_on','Data','date',1),('situation','Situação','textarea',1),('behavior','Comportamento observado','textarea',1),('impact','Impacto','textarea',1),('agreement','Combinado','textarea',0)]),
 'recognitions':('Reconhecimentos',[('department_id','Departamento (ID)','number',1),('recipient_id','Pessoa (ID)','number',0),('contribution','Contribuição reconhecida','textarea',1),('criteria','Critério definido pela ACIM','textarea',0)]),
 'dependencies':('Dependências entre departamentos',[('requester_department_id','Departamento solicitante (ID)','number',1),('owner_department_id','Departamento responsável (ID)','number',1),('requester_id','Solicitante (ID)','number',0),('owner_id','Contato responsável (ID)','number',0),('description','Descrição do combinado','textarea',1),('due_on','Prazo','date',1),('status','Situação','select:pending|late|done',1)]),
 'recurring_tasks':('Tarefas recorrentes e procedimentos',[('department_id','Departamento (ID)','number',1),('title','Tarefa recorrente','text',1),('frequency','Frequência','text',1),('owner_id','Responsável (ID)','number',1),('substitute_id','Substituto (ID)','number',0),('checklist','Checklist','textarea',0),('steps','Passo a passo','textarea',1),('minutes','Duração estimada (min)','number',0),('support_docs','Documentos de apoio','textarea',0)]),
 'weekly_reviews':('Checklist semanal',[('department_id','Departamento (ID)','number',1),('week','Semana (AAAA-SNN)','text',1),('activities_done','Concluídas','textarea',0),('ongoing','Em andamento','textarea',0),('late','Atrasadas','textarea',0),('blocked','Bloqueadas','textarea',0),('analysis','Análise','textarea',0),('next_steps','Próximos passos','textarea',0)]),
 'quarterly_reviews':('Revisões trimestrais',[('department_id','Departamento (ID)','number',1),('cycle_id','Ciclo (ID)','number',1),('quarter','Trimestre (1 a 4)','number',1),('held_on','Data','date',1),('participants','Participantes','textarea',0),('results','Resultados','textarea',0),('difficulties','Dificuldades','textarea',0),('changes','Mudanças aprovadas','textarea',0),('rationale','Justificativas','textarea',0),('next_steps','Próximos passos','textarea',0)]),
 'understandings':('Confirmação de entendimento',[('objective_id','Objetivo (ID)','number',1),('understanding','O que entendi do objetivo','textarea',1),('contribution','Minha contribuição','textarea',1)]),
}
LABELS={'objectives':'title,department_id,cycle_id,status','goals':'title,objective_id,period,expected,due_on,status','activities':'title,goal_id,owner_id,due_on,status,priority','indicators':'name,department_id,unit,periodicity,direction','actions':'title,department_id,owner_id,due_on,status','meetings':'title,department_id,kind,held_on','processes':'title,pillar,status','feedback':'held_on,recipient_id,situation','recognitions':'created_at,recipient_id,contribution','dependencies':'requester_department_id,owner_department_id,description,due_on,status','recurring_tasks':'title,department_id,owner_id,frequency','weekly_reviews':'department_id,week,late,blocked','quarterly_reviews':'department_id,cycle_id,quarter,held_on','understandings':'objective_id,user_id,created_at,understanding'}

class App:
 def __init__(self): self.login_fails={}
 def response(self,start,status='200 OK',body='',headers=None):
  b=body.encode(); start(status,[('Content-Type','text/html; charset=utf-8'),('Content-Length',str(len(b))),('X-Content-Type-Options','nosniff'),('X-Frame-Options','DENY'),('Referrer-Policy','same-origin'),('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; frame-ancestors 'none'")]+(headers or [])); return [b]
 def page(self,title,content,user=None,csrf=''):
  if not user: return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>'+esc(title)+'</title><link rel="stylesheet" href="/static/app.css"></head><body>'+content+'</body></html>'
  nav=[('Visão geral','/'),('Objetivos','/objectives'),('Metas','/goals'),('Atividades','/activities'),('Dependências','/dependencies'),('Indicadores','/indicators'),('Ações','/actions'),('Rotina','/routine'),('Tarefas recorrentes','/recurring_tasks'),('Checklist semanal','/weekly_reviews'),('Revisão trimestral','/quarterly_reviews'),('Processos','/processes'),('Relatórios','/reports'),('Administração','/admin')]
  items=''.join(f'<a href="{u}">{esc(n)}</a>' for n,u in nav if n!='Administração' or user['role']=='admin')
  return f'''<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>{esc(title)} · ACIM</title><link rel="stylesheet" href="/static/app.css"></head><body><aside class="sidebar"><a class="brand" href="/">ACIM <small>4 PILARES</small></a><nav>{items}</nav><div class="account"><b>{esc(user['name'])}</b><small>{esc(ROLES.get(user['role'],user['role']))}</small><form method="post" action="/logout"><input type="hidden" name="csrf" value="{esc(csrf)}"><button class="link">Sair</button></form></div></aside><main><header><span>Gestão da execução</span><span>{date.today().strftime('%d/%m/%Y')}</span></header>{content}</main></body></html>'''
 def handle(self,environ,start):
  path=environ.get('PATH_INFO','/'); method=environ.get('REQUEST_METHOD','GET'); q=parse_qs(environ.get('QUERY_STRING','')); data={}
  if method=='POST':
   try: n=int(environ.get('CONTENT_LENGTH') or 0); data={k:v[-1] for k,v in parse_qs(environ['wsgi.input'].read(n).decode(),keep_blank_values=True).items()}
   except Exception: data={}
  if path.startswith('/static/'):
   try:
    base=os.path.realpath(os.path.join(ROOT,'static')); target=os.path.realpath(os.path.join(ROOT,path.lstrip('/')))
    if not target.startswith(base+os.sep): raise OSError('invalid path')
    raw=open(target,'rb').read(); start('200 OK',[('Content-Type','text/css; charset=utf-8')]); return [raw]
   except OSError: return self.response(start,'404 Not Found','not found')
  db=connect(); cookie=cookies.SimpleCookie(environ.get('HTTP_COOKIE','')); token=cookie.get('acim_session').value if cookie.get('acim_session') else ''
  session=db.execute('select s.*,u.id,u.name,u.email,u.role from sessions s join users u on u.id=s.user_id where s.token=? and s.expires_at>? and u.active=1',(token,datetime.now(timezone.utc).replace(tzinfo=None).isoformat())).fetchone(); user=session; csrf=session['csrf'] if session else ''
  try:
   if path=='/login' and method=='GET': return self.response(start,body=self.page('Entrar','<div class="login"><h1>ACIM | 4 Pilares</h1><p>Entre para continuar.</p><form method="post"><label>E-mail<input name="email" type="email" required autocomplete="username"></label><label>Senha<input name="password" type="password" required autocomplete="current-password"></label><button>Entrar</button></form></div>'))
   if path=='/login' and method=='POST':
    ip=environ.get('REMOTE_ADDR','unknown'); now=time.time(); self.login_fails={k:v for k,v in self.login_fails.items() if v[0]>now-900}
    if self.login_fails.get(ip,(0,0))[1]>=8: return self.response(start,'429 Too Many Requests','Muitas tentativas. Aguarde 15 minutos.')
    row=db.execute('select * from users where email=? collate nocase',(data.get('email',''),)).fetchone()
    if not row or not row['active'] or not pw_ok(data.get('password',''),row['password_hash']):
     count=self.login_fails.get(ip,(now,0))[1]+1; self.login_fails[ip]=(now,count); return self.response(start,'401 Unauthorized',self.page('Entrar','<div class="login"><h1>Não foi possível entrar</h1><p>Confira o e-mail e a senha.</p><a href="/login">Tentar novamente</a></div>'))
    t=secrets.token_urlsafe(32); c=secrets.token_urlsafe(24); exp=(datetime.now(timezone.utc).replace(tzinfo=None)+timedelta(hours=10)).isoformat(); db.execute('insert into sessions values(?,?,?,?)',(t,row['id'],c,exp)); db.commit(); secure='; Secure' if environ.get('wsgi.url_scheme')=='https' else ''; return self.response(start,'303 See Other','',[('Location','/'),('Set-Cookie',f'acim_session={t}; HttpOnly; SameSite=Lax; Path=/; Max-Age=36000{secure}')])
   if path=='/logout' and method=='POST' and user:
    if not hmac.compare_digest(data.get('csrf',''),csrf): return self.response(start,'403 Forbidden','Token CSRF inválido')
    db.execute('delete from sessions where token=?',(token,)); db.commit(); return self.response(start,'303 See Other','',[('Location','/login'),('Set-Cookie','acim_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0')])
   if not user: return self.response(start,'303 See Other','',[('Location','/login')])
   if method=='POST' and not hmac.compare_digest(data.get('csrf',''),csrf): return self.response(start,'403 Forbidden','Token CSRF inválido')
   allowed=self.allowed_departments(db,user)
   if path=='/' and method=='GET': return self.response(start,body=self.page('Visão geral',self.dashboard(db,user,allowed),user,csrf))
   if path=='/admin':
    if user['role']!='admin': return self.forbidden(start,user,csrf)
    if method=='POST':
     try:
      if data.get('action')=='user':
       if len(data.get('password',''))<12: raise ValueError('A senha inicial deve ter ao menos 12 caracteres.')
       db.execute('insert into users(name,email,password_hash,role) values(?,?,?,?)',(data['name'],data['email'],pw_hash(data['password']),data['role'])); db.commit(); self.audit(db,user,'create','user',db.execute('select last_insert_rowid()').fetchone()[0],data['email'])
      elif data.get('action')=='department':
       db.execute('insert into departments(name,description) values(?,?)',(data['name'],data.get('description',''))); db.commit(); self.audit(db,user,'create','department',db.execute('select last_insert_rowid()').fetchone()[0])
      elif data.get('action')=='cycle':
       db.execute('insert into cycles(year) values(?)',(int(data['year']),)); db.commit(); self.audit(db,user,'create','cycle',db.execute('select last_insert_rowid()').fetchone()[0])
      elif data.get('action')=='membership':
       db.execute('insert into memberships(user_id,department_id) values(?,?)',(int(data['user_id']),int(data['department_id']))); db.commit(); self.audit(db,user,'assign','membership',int(data['user_id']),data['department_id'])
     except Exception as e: return self.response(start,'400 Bad Request',self.page('Administração',f'<h1>Administração</h1><p class="error">{esc(e)}</p>'+self.admin_view(db,csrf),user,csrf))
    return self.response(start,body=self.page('Administração',self.admin_view(db,csrf),user,csrf))
   if path in ('/routine','/reports') and method=='GET': return self.response(start,body=self.page('Rotina' if path=='/routine' else 'Relatórios',self.routine(db,user,allowed,csrf) if path=='/routine' else self.reports(db,user,allowed),user,csrf))
   if path=='/routine' and method=='POST':
    if data.get('kind')=='priority':
     try: db.execute('insert into daily_priorities(user_id,activity_id,day,position,note,status) values(?,?,?,?,?,?)',(user['id'],int(data['activity_id']) if data.get('activity_id') else None,data.get('day') or str(date.today()),int(data['position']),data.get('note',''),'open')); db.commit()
     except Exception as e: return self.response(start,'400 Bad Request',self.page('Rotina',f'<p class="error">{esc(e)}</p>'+self.routine(db,user,allowed,csrf),user,csrf))
    return self.response(start,'303 See Other','',[('Location','/routine')])
   if path=='/indicator-value' and method=='POST':
    row=db.execute('select department_id from indicators where id=?',(data.get('indicator_id'),)).fetchone()
    if not row or (allowed is not None and row[0] not in allowed): return self.forbidden(start,user,csrf)
    try: db.execute('insert into indicator_values(indicator_id,period,expected,actual,analysis,created_by) values(?,?,?,?,?,?)',(int(data['indicator_id']),data['period'],data.get('expected',''),data.get('actual',''),data.get('analysis',''),user['id'])); db.commit(); self.audit(db,user,'record','indicator_value',db.execute('select last_insert_rowid()').fetchone()[0])
    except sqlite3.Error as e: return self.response(start,'400 Bad Request',self.page('Indicadores',f'<p class="error">{esc(e)}</p>'+self.entity_view(db,user,'indicators',allowed,csrf),user,csrf))
    return self.response(start,'303 See Other','',[('Location','/indicators')])
   if path=='/objective-check' and method=='POST':
    if user['role'] not in ('admin','people','manager'): return self.forbidden(start,user,csrf)
    oid=data.get('objective_id'); row=db.execute('select department_id from objectives where id=?',(oid,)).fetchone()
    if not row or (allowed is not None and row[0] not in allowed): return self.forbidden(start,user,csrf)
    db.execute('update objectives set smart=?,updated_at=CURRENT_TIMESTAMP where id=?',(json.dumps({k:data.get(k)=='on' for k in ['specific','measurable','attainable','relevant','temporal']}),oid)); db.commit(); self.audit(db,user,'update','objective_smart',int(oid)); return self.response(start,'303 See Other','',[('Location','/objectives')])
   if path=='/activity-status' and method=='POST':
    aid=int(data.get('activity_id','0')); dept=self.department_of(db,'activities',aid)
    row=db.execute('select owner_id from activities where id=?',(aid,)).fetchone()
    if not row or data.get('status') not in ('not_started','in_progress','done','late','blocked','cancelled') or (allowed is not None and dept not in allowed) or (user['role']=='staff' and row['owner_id']!=user['id']): return self.forbidden(start,user,csrf)
    db.execute('update activities set status=?,evidence=?,updated_at=CURRENT_TIMESTAMP where id=?',(data.get('status','in_progress'),data.get('evidence',''),aid)); db.commit(); self.audit(db,user,'update','activity',aid,data.get('status',''))
    return self.response(start,'303 See Other','',[('Location','/activities')])
   if path=='/dependency-confirm' and method=='POST':
    did=int(data.get('dependency_id','0')); r=db.execute('select owner_department_id from dependencies where id=?',(did,)).fetchone()
    if not r or (allowed is not None and r['owner_department_id'] not in allowed): return self.forbidden(start,user,csrf)
    db.execute('update dependencies set status="confirmed",confirmed_at=? where id=?',(datetime.now(timezone.utc).isoformat(),did)); db.commit(); self.audit(db,user,'confirm','dependency',did)
    return self.response(start,'303 See Other','',[('Location','/dependencies')])
   if path=='/processes' and method=='POST': return self.process_post(db,user,data,start,csrf)
   if path=='/processes' and method=='GET': return self.response(start,body=self.page('Processos',self.process_view(db,user,allowed,csrf),user,csrf))
   if path.startswith('/processes/'):
    return self.process_detail(db,user,path,method,data,start,csrf)
   entity=path.strip('/')
   if entity in FIELDS:
    if method=='POST': return self.save_entity(db,user,entity,data,start,allowed,csrf)
    return self.response(start,body=self.page(FIELDS[entity][0],self.entity_view(db,user,entity,allowed,csrf),user,csrf))
   return self.response(start,'404 Not Found',self.page('Não encontrado','<h1>Página não encontrada</h1><a href="/">Voltar</a>',user,csrf))
  finally: db.close()

 def allowed_departments(self,db,u):
  if u['role'] in ('admin','people','superintendent','president'): return None
  return {r[0] for r in db.execute('select department_id from memberships where user_id=?',(u['id'],))}
 def forbidden(self,start,u,c): return self.response(start,'403 Forbidden',self.page('Acesso restrito','<h1>Acesso não autorizado</h1><p>Seu perfil não pode realizar esta operação.</p>',u,c))
 def audit(self,db,u,action,entity,eid,details=''):
  db.execute('insert into audit_log(user_id,action,entity,entity_id,details) values(?,?,?,?,?)',(u['id'],action,entity,eid,str(details)[:500])); db.commit()
 def department_of(self,db,entity,rid):
  if entity=='departments': return rid
  if entity in ('objectives','indicators','actions','meetings','feedback','recognitions'): 
   row=db.execute(f'select department_id from {entity} where id=?',(rid,)).fetchone(); return row[0] if row else None
  if entity=='goals':
   row=db.execute('select o.department_id from goals g join objectives o on o.id=g.objective_id where g.id=?',(rid,)).fetchone()
  elif entity=='activities': row=db.execute('select o.department_id from activities a join goals g on g.id=a.goal_id join objectives o on o.id=g.objective_id where a.id=?',(rid,)).fetchone()
  elif entity=='dependencies': row=db.execute('select requester_department_id from dependencies where id=?',(rid,)).fetchone()
  elif entity in ('recurring_tasks','weekly_reviews','quarterly_reviews'): row=db.execute(f'select department_id from {entity} where id=?',(rid,)).fetchone()
  elif entity=='understandings': row=db.execute('select o.department_id from understandings x join objectives o on o.id=x.objective_id where x.id=?',(rid,)).fetchone()
  else: return None
  return row[0] if row else None
 def entity_rows(self,db,entity,allowed):
  sql=f'select * from {entity} order by id desc'
  rows=db.execute(sql).fetchall()
  if allowed is None: return rows
  if entity=='dependencies': return [r for r in rows if r['requester_department_id'] in allowed or r['owner_department_id'] in allowed]
  if entity=='understandings' and len(allowed)>=0:
   return [r for r in rows if self.department_of(db,entity,r['id']) in allowed]
  return [r for r in rows if self.department_of(db,entity,r['id']) in allowed]
 def field_input(self,name,label,kind,required,value=''):
  req=' required' if required else ''; value=esc(value)
  if kind=='textarea': control=f'<textarea name="{name}"{req}>{value}</textarea>'
  elif kind.startswith('select:'):
   opts=kind[7:].split('|'); control=f'<select name="{name}"{req}>'+''.join(f'<option value="{esc(x)}" {"selected" if value==x else ""}>{esc(x)}</option>' for x in opts)+'</select>'
  else: control=f'<input name="{name}" type="{kind}" value="{value}"{req}>'
  return f'<label>{esc(label)}{control}</label>'
 def entity_view(self,db,u,entity,allowed,csrf):
  if entity=='feedback' and u['role'] not in ('admin','people','manager'): return '<h1>Acesso restrito</h1><p>Feedback individual requer perfil autorizado.</p>'
  title,fields=FIELDS[entity]; rows=self.entity_rows(db,entity,allowed)
  names=LABELS.get(entity,'id').split(','); table='<table><thead><tr>'+''.join(f'<th>{esc(n.replace("_"," ").title())}</th>' for n in names)+'</tr></thead><tbody>'
  for r in rows:
   if entity=='feedback' and u['role']=='manager' and self.department_of(db,entity,r['id']) not in (allowed or set()): continue
   table+='<tr>'+''.join(f'<td>{esc(r[n])}</td>' for n in names)+'</tr>'
  table+='</tbody></table>' if rows else '<div class="empty">Sem informação registrada. Cadastre o primeiro item quando a equipe validar os dados.</div>'
  form='<form method="post" class="formgrid"><input type="hidden" name="csrf" value="'+esc(csrf)+'">'
  for name,label,kind,required in fields: form+=self.field_input(name,label,kind,required,'')
  form+='<button>Salvar registro</button></form>'
  extras=''
  if entity=='objectives':
   smart=[]
   for r in rows:
    v=json.loads(r['smart'] or '{}'); smart.append(f'<form class="mini" method="post" action="/objective-check"><input type="hidden" name="csrf" value="{esc(csrf)}"><input type="hidden" name="objective_id" value="{r["id"]}"><b>{esc(r["title"])}</b><div class="smart">'+''.join(f'<label><input type="checkbox" name="{k}" {"checked" if v.get(k) else ""}> {label}</label>' for k,label in [('specific','Específico'),('measurable','Mensurável'),('attainable','Atingível'),('relevant','Relevante'),('temporal','Temporal')])+'</div><button>Salvar revisão SMART</button></form>')
   extras='<p class="hint">O pilar 1 orienta de 1 a 3 objetivos ativos por departamento/ciclo. SMART apoia a revisão humana e não aprova automaticamente.</p><section class="card"><h2>Revisão SMART</h2>'+(''.join(smart) or '<p>Cadastre um objetivo para iniciar a revisão.</p>')+'</section>'
  if entity=='indicators': extras='<p class="hint">Manual: 2 a 4 indicadores principais por departamento. Defina e valide a fórmula antes de registrar resultados.</p>'+self.indicator_form(db,allowed,csrf)
  if entity=='activities':
   opts=''.join(f'<option value="{r["id"]}">{esc(r["title"])} · {esc(r["status"])}</option>' for r in rows)
   extras+='<p class="hint">Prioridade qualitativa; situação da atividade não representa atingimento de indicador.</p><section class="card"><h2>Atualizar execução</h2><form class="inline" method="post" action="/activity-status"><input type="hidden" name="csrf" value="'+esc(csrf)+'"><label>Atividade<select name="activity_id" required>'+opts+'</select></label><label>Situação<select name="status"><option value="not_started">Não iniciada</option><option value="in_progress">Em andamento</option><option value="done">Concluída</option><option value="late">Atrasada</option><option value="blocked">Bloqueada</option><option value="cancelled">Cancelada</option></select></label><input name="evidence" placeholder="Observação / evidência"><button>Atualizar</button></form></section>'
  if entity=='dependencies':
   pending=[r for r in rows if r['status']=='pending' and (allowed is None or r['owner_department_id'] in allowed)]
   extras='<p class="hint">A solicitação fica pendente até a área responsável confirmar o combinado.</p>'
   if pending:
    opts=''.join(f'<option value="{r["id"]}">{esc(r["description"])} · prazo {esc(r["due_on"])}</option>' for r in pending)
    extras+=f'<form class="inline" method="post" action="/dependency-confirm"><input type="hidden" name="csrf" value="{esc(csrf)}"><label>Confirmar combinado<select name="dependency_id">{opts}</select></label><button>Confirmar como responsável</button></form>'
  return f'<section class="pagehead"><div><p class="eyebrow">PILAR</p><h1>{esc(title)}</h1><p>Cadastros persistentes no ciclo e departamentos selecionados.</p></div></section>{extras}<div class="columns"><section class="card"><h2>Registros</h2>{table}</section><section class="card"><h2>Novo registro</h2>{form}</section></div>'
 def indicator_form(self,db,allowed,csrf):
  indicators=[r for r in db.execute('select * from indicators order by id') if allowed is None or r['department_id'] in allowed]
  bits=[]
  for i in indicators:
   vals=db.execute('select * from indicator_values where indicator_id=? order by period desc',(i['id'],)).fetchall()
   bits.append(f'<article class="mini"><b>{esc(i["name"])}</b><small>{esc(i["unit"])} · {esc(i["direction"])}</small><form method="post" action="/indicator-value"><input type="hidden" name="csrf" value="{esc(csrf)}"><input type="hidden" name="indicator_id" value="{i["id"]}"><input name="period" placeholder="AAAA-MM" required><input name="expected" placeholder="Previsto"><input name="actual" placeholder="Realizado"><button>Registrar período</button></form>{"<p>"+esc(vals[0]["period"])+": previsto "+esc(vals[0]["expected"])+", realizado "+esc(vals[0]["actual"])+"</p>" if vals else "<p>Sem valores registrados.</p>"}</article>')
  return '<section class="card"><h2>Previsto x realizado</h2>'+(''.join(bits) or '<p>Cadastre um indicador para registrar seus períodos.</p>')+'</section>'
 def save_entity(self,db,u,entity,data,start,allowed,csrf):
  if entity=='feedback' and u['role'] not in ('admin','people','manager'): return self.forbidden(start,u,csrf)
  _,fields=FIELDS[entity]; cols=[f[0] for f in fields]; vals=[]
  try:
   for name,label,kind,required in fields:
    val=data.get(name,'').strip()
    if required and not val: raise ValueError('Preencha os campos obrigatórios.')
    if val and kind=='number': val=int(val)
    if not val and name in ('active','important'): val='1'
    if not val and name=='urgent': val='0'
    vals.append((val if val else ('' if kind in ('text','textarea','date') or kind.startswith('select:') else None)))
   if entity=='objectives':
    if u['role'] not in ('admin','people','manager'): return self.forbidden(start,u,csrf)
    if allowed is not None and int(data['department_id']) not in allowed: return self.forbidden(start,u,csrf)
    if data.get('status') not in ('draft','building','validation'): 
     n=db.execute("select count(*) from objectives where department_id=? and cycle_id=? and status in ('approved','active')",(data['department_id'],data['cycle_id'])).fetchone()[0]
     if n>=3: raise ValueError('Limite orientativo de três objetivos ativos atingido neste ciclo.')
   if entity=='understandings':
    dep=self.department_of(db,'objectives',int(data['objective_id']))
    if allowed is not None and dep not in allowed: return self.forbidden(start,u,csrf)
    if u['role']=='staff' and not db.execute('select 1 from memberships where user_id=? and department_id=?',(u['id'],dep)).fetchone(): return self.forbidden(start,u,csrf)
    cols=['objective_id','understanding','contribution','user_id']; vals=[int(data['objective_id']),data['understanding'],data['contribution'],u['id']]
   if entity=='activities':
    if allowed is not None and self.department_of(db,'goals',int(data['goal_id'])) not in allowed: return self.forbidden(start,u,csrf)
    if not db.execute('select id from users where id=? and active=1',(data['owner_id'],)).fetchone(): raise ValueError('O responsável precisa ser um usuário ativo.')
    dep=self.department_of(db,'goals',int(data['goal_id']))
    if u['role']!='admin' and not db.execute('select 1 from memberships where user_id=? and department_id=?',(data['owner_id'],dep)).fetchone(): raise ValueError('Vincule o responsável ao departamento antes de atribuir a atividade.')
   if entity=='goals':
    dep=self.department_of(db,'objectives',int(data['objective_id']))
    if allowed is not None and dep not in allowed: return self.forbidden(start,u,csrf)
    if u['role']!='admin' and data.get('owner_id') and not db.execute('select 1 from memberships where user_id=? and department_id=?',(data['owner_id'],dep)).fetchone(): raise ValueError('O responsável precisa estar vinculado ao departamento.')
   if entity=='activities' and data.get('status') not in ('not_started','in_progress','done','late','blocked','cancelled'): raise ValueError('Situação de atividade inválida.')
   if entity=='processes' and data.get('status') not in ('draft','review','approved','published','archived'): raise ValueError('Situação de processo inválida.')
   if entity=='dependencies' and data.get('status') not in ('pending','confirmed','late','done'): raise ValueError('Situação de dependência inválida.')
   if entity=='indicators' and (u['role'] not in ('admin','people','manager') or (allowed is not None and int(data['department_id']) not in allowed)): return self.forbidden(start,u,csrf)
   if entity in ('actions','meetings','recognitions','recurring_tasks','weekly_reviews','quarterly_reviews') and allowed is not None and int(data['department_id']) not in allowed: return self.forbidden(start,u,csrf)
   if entity=='dependencies' and allowed is not None and int(data['requester_department_id']) not in allowed and int(data['owner_department_id']) not in allowed: return self.forbidden(start,u,csrf)
   if entity=='dependencies' and data.get('status') not in ('pending','late','done'): raise ValueError('Uma dependência só é confirmada pela outra área usando a ação de confirmação.')
   if entity in ('departments','cycles') and u['role']!='admin': return self.forbidden(start,u,csrf)
   if entity=='processes' and data.get('department_id') and allowed is not None and int(data['department_id']) not in allowed: return self.forbidden(start,u,csrf)
   if entity=='processes': return self.create_process(db,u,data,start,csrf)
   if entity=='feedback':
    if allowed is not None and int(data['department_id']) not in allowed: return self.forbidden(start,u,csrf)
    if u['role']=='manager' and data.get('recipient_id') and not db.execute('select 1 from memberships where user_id=? and department_id=?',(data['recipient_id'],data['department_id'])).fetchone(): return self.forbidden(start,u,csrf)
   if entity=='recognitions': vals.extend([u['id']]) ; cols.append('created_by')
   cur=db.execute(f"insert into {entity}({','.join(cols)}) values({','.join('?' for _ in cols)})",vals); db.commit(); self.audit(db,u,'create',entity,cur.lastrowid)
   return self.response(start,'303 See Other','',[('Location','/'+entity)])
  except (ValueError,sqlite3.Error,KeyError) as ex:
   return self.response(start,'400 Bad Request',self.page(FIELDS[entity][0],f'<p class="error">{esc(ex)}</p>'+self.entity_view(db,u,entity,allowed,csrf),u,csrf))
 def dashboard(self,db,u,allowed):
  counts={}
  for e in ('objectives','goals','activities','indicators','actions'):
   counts[e]=len(self.entity_rows(db,e,allowed))
  by=','.join(str(x) for x in allowed) if allowed is not None else ''
  late=[r for r in self.entity_rows(db,'activities',allowed) if r['due_on'] and r['due_on']<str(date.today()) and r['status'] not in ('done','cancelled')]
  cards=''.join(f'<article class="metric"><small>{esc(label)}</small><strong>{counts[key]}</strong><span>registros</span></article>' for key,label in [('objectives','Objetivos'),('goals','Metas'),('activities','Atividades'),('indicators','Indicadores'),('actions','Planos de ação')])
  deps=db.execute('select * from departments where active=1 order by name').fetchall()
  if allowed is not None: deps=[d for d in deps if d['id'] in allowed]
  return f'<section class="pagehead"><div><p class="eyebrow">CICLO CONTÍNUO · OBJETIVO → PLANO → ROTINA → ACOMPANHAMENTO</p><h1>Visão geral</h1><p>Dados refletem apenas registros existentes; atividades e indicadores são acompanhados separadamente.</p></div><a class="button" href="/reports">Abrir relatórios</a></section><div class="metrics">{cards}</div><div class="columns"><section class="card"><h2>Departamentos</h2>'+(''.join(f'<p class="row"><b>{esc(d["name"])}</b><span>{esc(d["description"] or "Sem descrição cadastrada")}</span></p>' for d in deps) or '<div class="empty">Nenhum departamento cadastrado. A administração pode incluí-los em Administração.</div>')+f'</section><section class="card"><h2>Precisam de atenção</h2>'+(''.join(f'<p>{esc(a["title"])} · prazo {esc(a["due_on"])} · {esc(a["status"])}</p>' for a in late) or '<div class="empty">Nenhuma atividade atrasada registrada.</div>')+'</section></div><section class="callout"><b>Metodologia</b><p>Objetivo é direção; meta é resultado com período, número e responsável; método são ações concretas. O acompanhamento pode ajustar o plano e o objetivo.</p></section>'
 def admin_view(self,db,csrf):
  depts=db.execute('select * from departments order by name').fetchall(); users=db.execute('select id,name,email,role,active from users order by name').fetchall(); cycles=db.execute('select * from cycles order by year desc').fetchall()
  dept_table='<table><tr><th>ID</th><th>Departamento</th><th>Ativo</th></tr>'+''.join(f'<tr><td>{r["id"]}</td><td>{esc(r["name"])}</td><td>{r["active"]}</td></tr>' for r in depts)+'</table>'
  user_table='<table><tr><th>ID</th><th>Pessoa</th><th>E-mail</th><th>Perfil</th></tr>'+''.join(f'<tr><td>{r["id"]}</td><td>{esc(r["name"])}</td><td>{esc(r["email"])}</td><td>{esc(ROLES[r["role"]])}</td></tr>' for r in users)+'</table>'
  f='<form class="formgrid" method="post"><input type="hidden" name="csrf" value="'+esc(csrf)+'"><input type="hidden" name="action" value="user">'+self.field_input('name','Nome','text',True)+self.field_input('email','E-mail','email',True)+self.field_input('password','Senha inicial (12+ caracteres)','password',True)+self.field_input('role','Perfil','select:admin|people|manager|staff|superintendent|president',True)+'<button>Criar usuário</button></form>'
  return f'<section class="pagehead"><div><p class="eyebrow">ADMINISTRAÇÃO</p><h1>Configuração inicial</h1><p>Cadastros institucionais são configuráveis e não vêm preenchidos.</p></div></section><div class="columns"><section class="card"><h2>Departamentos</h2>{dept_table}<form method="post" class="inline"><input type="hidden" name="csrf" value="{esc(csrf)}"><input type="hidden" name="action" value="department"><input name="name" placeholder="Nome do departamento" required><input name="description" placeholder="Descrição"><button>Adicionar</button></form><h2>Ciclos</h2><p>{" · ".join(esc(r["year"])+" ("+esc(r["status"])+")" for r in cycles) or "Nenhum ciclo cadastrado."}</p><form method="post" class="inline"><input type="hidden" name="csrf" value="{esc(csrf)}"><input type="hidden" name="action" value="cycle"><input type="number" name="year" placeholder="Ano" required><button>Adicionar ciclo</button></form></section><section class="card"><h2>Usuários</h2>{user_table}<h3>Novo usuário</h3>{f}<h3>Vínculos de departamento</h3><form class="inline" method="post"><input type="hidden" name="csrf" value="{esc(csrf)}"><input type="hidden" name="action" value="membership"><input type="number" name="user_id" placeholder="ID usuário" required><input type="number" name="department_id" placeholder="ID departamento" required><button>Vincular</button></form></section></div>'
 def routine(self,db,u,allowed,csrf):
  myacts=[r for r in self.entity_rows(db,'activities',allowed) if r['owner_id']==u['id'] or u['role'] in ('manager','admin','people')]
  priorities=db.execute('select p.*,a.title from daily_priorities p left join activities a on a.id=p.activity_id where p.user_id=? and p.day=? order by position',(u['id'],str(date.today()))).fetchall()
  acts=''.join(f'<option value="{r["id"]}">{esc(r["title"])}</option>' for r in myacts)
  return f'<section class="pagehead"><div><p class="eyebrow">PILAR 3</p><h1>Rotina diária</h1><p>Defina até três entregas prioritárias e reserve espaço para operação e imprevistos.</p></div></section><div class="columns"><section class="card"><h2>Prioridades de hoje</h2>'+(''.join(f'<p>{p["position"]}. {esc(p["title"] or p["note"])} · {esc(p["status"])}</p>' for p in priorities) or '<div class="empty">Nenhuma prioridade registrada hoje.</div>')+f'<form class="formgrid" method="post"><input type="hidden" name="csrf" value="{esc(csrf)}"><input type="hidden" name="kind" value="priority"><label>Atividade<select name="activity_id"><option value="">Escolha ou descreva abaixo</option>{acts}</select></label><label>Dia<input type="date" name="day" value="{date.today()}" required></label><label>Posição (1 a 3)<input type="number" name="position" min="1" max="3" required></label><label>Entrega prioritária<input name="note" maxlength="240"></label><button>Salvar prioridade</button></form></section><section class="card"><h2>Importante × urgente</h2><p>Use a classificação como apoio à conversa e ao julgamento da equipe.</p>'+(''.join(f'<p>{"Importante" if a["important"] else "Operacional"} · {"Urgente" if a["urgent"] else "Pode ser planejada"}: {esc(a["title"])}</p>' for a in myacts) or '<p>Sem atividades registradas.</p>')+'</section></div><section class="card"><h2>Atividades da semana</h2>'+(''.join(f'<p class="row"><b>{esc(a["title"])}</b><span>{esc(a["due_on"])} · {esc(a["status"])}</span></p>' for a in myacts) or '<p>Nenhuma atividade cadastrada.</p>')+'</section>'
 def reports(self,db,u,allowed):
  depts=db.execute('select * from departments order by name').fetchall();
  if allowed is not None: depts=[d for d in depts if d['id'] in allowed]
  body=''; week=date.today().isocalendar().week; week_key=f'{date.today().isocalendar().year}-W{week:02d}'; ws=date.fromisocalendar(date.today().isocalendar().year,week,1); we=ws+timedelta(days=6)
  weekly=[]; result_rows=[]
  for d in depts:
   objs=db.execute('select * from objectives where department_id=? and status not in ("archived")',(d['id'],)).fetchall()
   goals=db.execute('select g.* from goals g join objectives o on o.id=g.objective_id where o.department_id=?',(d['id'],)).fetchall()
   acts=db.execute('select a.* from activities a join goals g on g.id=a.goal_id join objectives o on o.id=g.objective_id where o.department_id=?',(d['id'],)).fetchall()
   inds=db.execute('select * from indicators where department_id=? and active=1',(d['id'],)).fetchall()
   weekacts=[a for a in acts if (a['due_on'] and ws.isoformat()<=a['due_on']<=we.isoformat()) or (a['starts_on'] and ws.isoformat()<=a['starts_on']<=we.isoformat())]
   weekly.append((d['name'],weekacts,inds))
   body+=f'<article class="card deptreport"><h2>{esc(d["name"])}</h2><p>Objetivos ativos: {len(objs)} · Metas registradas: {len(goals)} · Atividades: {len(acts)} · Indicadores: {len(inds)}</p>'+(''.join(f'<p><b>{esc(o["title"])}</b> · {esc(o["status"])} · {esc(o["target"] or "Sem informação registrada")}</p>' for o in objs) or '<p>Sem objetivos registrados.</p>')+''.join(f'<p>Indicador: {esc(i["name"])} · {esc(i["unit"])} · fonte: {esc(i["source"] or "não informada")}</p>' for i in inds)+'</article>'
  if not body: body='<div class="empty">Nenhum departamento disponível para este perfil.</div>'
  map_content=''
  for name,acts,inds in weekly:
   map_content+=f'<article class="mapdept"><h3>{esc(name)}</h3><b>Atividades desta semana</b>'+(''.join(f'<p class="{esc(a["status"])}">{esc(a["title"])} · {esc(a["status"])} · prazo {esc(a["due_on"] or "sem prazo")}</p>' for a in acts) or '<p>Sem atividade registrada para esta semana.</p>')+'<b>Indicadores atualizados</b>'+(''.join(self.indicator_summary(db,i) for i in inds) or '<p>Sem indicadores registrados.</p>')+'</article>'
  return f'<section class="pagehead"><div><p class="eyebrow">MAPA SEMANAL · RESUMO EXECUTIVO</p><h1>Relatórios</h1><p>Semana {week_key} · conteúdo baseado nos registros disponíveis. Use a impressão do navegador para salvar em PDF.</p></div><button onclick="window.print()">Imprimir / salvar PDF</button></section><section class="card"><h2>Mapa mental do resultado da semana</h2><div class="mindmap"><div class="root">Semana {week}<small>{esc(week_key)}</small></div><div class="branches"><span>Objetivos<br>Metas e plano</span><span>Atividades<br>Concluídas / abertas</span><span>Indicadores<br>Previsto × realizado</span><span>Riscos<br>Ações e próximos passos</span></div></div>{map_content or "<div class=\"empty\">Sem departamento configurado para o relatório.</div>"}</section><h2>Resumo executivo por departamento</h2>{body}'
 def indicator_summary(self,db,i):
  v=db.execute('select * from indicator_values where indicator_id=? order by period desc limit 1',(i['id'],)).fetchone()
  if not v: return f'<p>{esc(i["name"])} · sem informação registrada.</p>'
  return f'<p>{esc(i["name"])} ({esc(i["unit"])}): previsto {esc(v["expected"] or "sem informação")}, realizado {esc(v["actual"] or "sem informação")} · {esc(v["period"])}</p>'
 def process_view(self,db,u,allowed,csrf):
  rows=db.execute('select * from processes order by pillar,department_id,title').fetchall(); out=''
  for r in rows:
   if allowed is not None and r['department_id'] and r['department_id'] not in allowed: continue
   steps=db.execute('select * from process_steps where process_id=? order by position',(r['id'],)).fetchall()
   out+=f'<article class="card"><h2>Pilar {r["pillar"]}: {esc(r["title"])}</h2><p>{esc(r["status"])} · <a href="/processes/{r["id"]}">Editar etapas / versões</a></p><ol>'+''.join(f'<li>{esc(s["what"] or "Etapa em branco")}</li>' for s in steps)+'</ol></article>'
  return '<section class="pagehead"><div><p class="eyebrow">NOSSO PROCESSO</p><h1>Processos dos quatro pilares</h1><p>Começam com oito etapas vazias, como no manual. Publique depois da construção conjunta.</p></div></section><div class="columns"><section>'+ (out or '<div class="empty">Nenhum processo criado.</div>')+'</section><section class="card"><h2>Criar processo</h2><form method="post" class="formgrid"><input type="hidden" name="csrf" value="'+esc(csrf)+'"><input type="hidden" name="action" value="create">'+self.field_input('pillar','Pilar','select:1|2|3|4',True)+self.field_input('department_id','Departamento (opcional)','number',False)+self.field_input('title','Título','text',True)+self.field_input('status','Situação','select:draft|review|approved|published|archived',True)+'<button>Criar com oito etapas</button></form></section></div>'
 def process_post(self,db,u,data,start,csrf):
  if data.get('action')!='create': return self.response(start,'400 Bad Request','Ação não suportada')
  dep=int(data['department_id']) if data.get('department_id') else None
  if dep and u['role'] not in ('admin','people') and dep not in (self.allowed_departments(db,u) or set()): return self.forbidden(start,u,csrf)
  try:
   cur=db.execute('insert into processes(pillar,department_id,title,status,created_by) values(?,?,?,?,?)',(int(data['pillar']),dep,data['title'],data['status'],u['id'])); pid=cur.lastrowid
   db.executemany('insert into process_steps(process_id,position) values(?,?)',[(pid,n) for n in range(1,9)]); db.commit(); self.audit(db,u,'create','process',pid)
   return self.response(start,'303 See Other','',[('Location',f'/processes/{pid}')])
  except Exception as e: return self.response(start,'400 Bad Request',self.page('Processos',f'<p class="error">{esc(e)}</p>'+self.process_view(db,u,self.allowed_departments(db,u),csrf),u,csrf))
 def create_process(self,db,u,data,start,csrf):
  if u['role'] not in ('admin','people','manager'): return self.forbidden(start,u,csrf)
  data=dict(data); data['action']='create'; return self.process_post(db,u,data,start,csrf)
 def process_detail(self,db,u,path,method,data,start,csrf):
  try: pid=int(path.split('/')[2])
  except Exception: return self.response(start,'404 Not Found','Não encontrado')
  p=db.execute('select * from processes where id=?',(pid,)).fetchone()
  if not p: return self.response(start,'404 Not Found','Não encontrado')
  allowed=self.allowed_departments(db,u)
  if p['department_id'] and allowed is not None and p['department_id'] not in allowed: return self.forbidden(start,u,csrf)
  steps=db.execute('select * from process_steps where process_id=? order by position',(pid,)).fetchall()
  if method=='POST':
   if u['role'] not in ('admin','people','manager'): return self.forbidden(start,u,csrf)
   act=data.get('action')
   if act=='save':
    for s in steps:
     db.execute('update process_steps set what=?,owner=?,when_text=?,tool=? where id=? and process_id=?',(data.get(f'what_{s["id"]}',''),data.get(f'owner_{s["id"]}',''),data.get(f'when_{s["id"]}',''),data.get(f'tool_{s["id"]}',''),s['id'],pid))
    status=data.get('status',p['status']); db.execute('update processes set status=?,updated_at=CURRENT_TIMESTAMP where id=?',(status,pid)); db.commit(); self.snapshot(db,u,pid,'Salvamento de etapas'); self.audit(db,u,'update','process',pid)
   elif act=='add':
    pos=(steps[-1]['position'] if steps else 0)+1; db.execute('insert into process_steps(process_id,position) values(?,?)',(pid,pos)); db.commit(); self.snapshot(db,u,pid,'Inclusão de etapa')
   elif act=='publish':
    db.execute('update processes set status="published",updated_at=CURRENT_TIMESTAMP where id=?',(pid,)); db.commit(); self.snapshot(db,u,pid,data.get('reason','Publicação')); self.audit(db,u,'publish','process',pid,data.get('reason',''))
   return self.response(start,'303 See Other','',[('Location',path)])
  version_rows=db.execute('select v.*,u.name from process_versions v join users u on u.id=v.author_id where process_id=? order by version desc',(pid,)).fetchall()
  form=f'<form method="post" class="processform"><input type="hidden" name="csrf" value="{esc(csrf)}"><input type="hidden" name="action" value="save"><label>Situação<select name="status">'+''.join(f'<option value="{s}" {"selected" if p["status"]==s else ""}>{s}</option>' for s in ['draft','review','approved','published','archived'])+'</select></label><table><tr><th>Etapa</th><th>O que fazer</th><th>Responsável</th><th>Quando</th><th>Modelo ou ferramenta</th></tr>'
  for s in steps:
   form+=f'<tr><td>{s["position"]}</td><td><textarea name="what_{s["id"]}">{esc(s["what"])}</textarea></td><td><input name="owner_{s["id"]}" value="{esc(s["owner"])}"></td><td><input name="when_{s["id"]}" value="{esc(s["when_text"])}"></td><td><input name="tool_{s["id"]}" value="{esc(s["tool"])}"></td></tr>'
  form+='</table><button>Salvar versão</button></form>'
  return self.response(start,body=self.page('Editar processo',f'<section class="pagehead"><div><p class="eyebrow">PILAR {p["pillar"]}</p><h1>{esc(p["title"])}</h1><p>Etapas editáveis · versões preservadas</p></div><button onclick="window.print()">Imprimir / PDF</button></section><section class="card">{form}<form method="post"><input type="hidden" name="csrf" value="{esc(csrf)}"><input type="hidden" name="action" value="add"><button class="secondary">Adicionar etapa</button></form><form method="post" class="inline"><input type="hidden" name="csrf" value="{esc(csrf)}"><input type="hidden" name="action" value="publish"><input name="reason" placeholder="Justificativa da publicação"><button>Publicar e versionar</button></form></section><section class="card"><h2>Histórico de versões</h2>'+(''.join(f'<p>v{v["version"]} · {esc(v["created_at"])} · {esc(v["name"])} · {esc(v["reason"])}</p>' for v in version_rows) or '<p>Sem versões salvas.</p>')+'</section>',u,csrf))
 def snapshot(self,db,u,pid,reason):
  p=db.execute('select * from processes where id=?',(pid,)).fetchone(); steps=db.execute('select position,what,owner,when_text,tool from process_steps where process_id=? order by position',(pid,)).fetchall(); num=db.execute('select coalesce(max(version),0)+1 from process_versions where process_id=?',(pid,)).fetchone()[0]
  db.execute('insert into process_versions(process_id,version,snapshot,author_id,reason) values(?,?,?,?,?)',(pid,num,json.dumps({'process':dict(p),'steps':[dict(s) for s in steps]},ensure_ascii=False),u['id'],reason)); db.commit()

app=App()
def application(environ,start):
 try: return app.handle(environ,start)
 except Exception as exc:
  sys.stderr.write(f'ACIM server error: {type(exc).__name__}: {exc}\n')
  body='<h1>Erro interno</h1><p>Não foi possível concluir a solicitação.</p>'.encode()
  start('500 Internal Server Error',[('Content-Type','text/html; charset=utf-8'),('Content-Length',str(len(body)))]); return [body]
def serve():
 migrate(); host=os.environ.get('ACIM_HOST','127.0.0.1'); port=int(os.environ.get('ACIM_PORT','8000')); print(f'ACIM disponível em http://{host}:{port}'); make_server(host,port,application).serve_forever()
if __name__=='__main__':
 parser=argparse.ArgumentParser(); parser.add_argument('command',choices=['migrate','create-admin','serve']); cmd=parser.parse_args().command
 {'migrate':migrate,'create-admin':create_admin,'serve':serve}[cmd]()
