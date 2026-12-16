// Run with node and @electric-sql/pglite. No requests to real servers.
const {PGlite} = require('@electric-sql/pglite');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

async function run() {
  const db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated;
    create schema extensions; create schema contingencia_privada;
    create type extensions.http_response as (status integer,content text);
    create table public.mock(id int primary key,status int,content text);
    create function extensions.http_get(url text) returns extensions.http_response language plpgsql as $$
    declare resp extensions.http_response;
    begin
      select status,content into resp from public.mock where id=case
        when url like '%netlify.app/%' then 0 when url like '%reserva2-%' then 2 else 1 end;
      if resp.status=0 then raise exception 'timeout'; end if;
      return resp;
    end $$;
    create table public.contingencia_controle(id boolean primary key,executor text,revisao bigint,
      render_reserva_commit_validado text,render_reserva_validado_em timestamptz,commit_validado text,atualizado_em timestamptz);
    create table public.contingencia_requisicoes(id int);
    create table public.contingencia_trabalhos(nome text,estado text,lease_ate timestamptz,atualizado_em timestamptz);
    create table public.contingencia_automacao(id boolean,ativa boolean);
    create table public.auditoria_seguranca(empresa_id uuid,usuario_id uuid,acao text,recurso text,detalhes jsonb);
    create table contingencia_privada.sonda_netlify(id boolean primary key,revisao bigint,observado_em timestamptz,falhas int,resultado text);
    create function public.avisar_contingencia_automatica(text,text,text) returns void language plpgsql as $$begin return; end$$;
    insert into public.contingencia_controle values(true,'NETLIFY',9,repeat('a',40),now(),repeat('a',40),now());
    insert into public.contingencia_automacao values(true,true);
  `);
  await db.exec(fs.readFileSync(path.join(__dirname,'20261216_monitorar_netlify.sql'),'utf8'));
  const mock = (id,status,body) => db.query('insert into mock values($1,$2,$3) on conflict(id) do update set status=excluded.status,content=excluded.content',[id,status,JSON.stringify(body)]);
  const health = executor => ({environment:'production',status:'online',releaseCommit:'a'.repeat(40),commit:'aaaaaaa',
    contingency:{executor,readyForFailover:true,writes:true,backgroundJobs:true}});
  const tick = async (expected,advance=true) => {
    if (advance) await db.exec("update contingencia_privada.sonda_netlify set observado_em=now()-interval '60 seconds'");
    const {rows} = await db.query('select contingencia_privada.monitorar_netlify() as result');
    assert.equal(rows[0].result,expected);
  };
  const second = health('RENDER_RESERVA_2');
  await mock(0,200,[]); await tick('NETLIFY_ONLINE');
  await mock(0,429,null); await mock(1,0,null); await mock(2,503,null);
  await tick('SEM_EVIDENCIA');
  for (const bad of [{...second,environment:'preview'},{...second,releaseCommit:'aaaaaaa'+'b'.repeat(33)},
    {...second,contingency:{...second.contingency,writes:false}},health('RENDER_RESERVA')]) {
    await mock(2,200,bad); await tick('SEM_EVIDENCIA');
  }
  await mock(2,200,second); await tick('CONFIRMANDO_FALHA');
  await tick('AGUARDANDO_INTERVALO',false);
  await mock(0,200,[]); await tick('NETLIFY_ONLINE');
  await mock(0,503,null); await tick('CONFIRMANDO_FALHA');
  await mock(1,200,health('RENDER_RESERVA')); await tick('CONFIRMANDO_FALHA');
  await tick('RENDER_RESERVA_ATIVADA');
  await db.exec("update contingencia_controle set executor='NETLIFY',revisao=11");
  await mock(0,0,null); await mock(1,503,null); await tick('CONFIRMANDO_FALHA');
  await db.exec('insert into contingencia_requisicoes values(1)');
  await tick('AGUARDANDO_OPERACOES');
  await db.exec("delete from contingencia_requisicoes; insert into contingencia_trabalhos values('PUSH','EXECUTANDO',null,now())");
  await tick('AGUARDANDO_OPERACOES');
  await db.exec("update contingencia_trabalhos set estado='CONCLUIDO'");
  await tick('RENDER_RESERVA_2_ATIVADA'); await tick('MONITOR_INATIVO');
  assert.deepEqual((await db.query('select executor,revisao::int from contingencia_controle')).rows,
    [{executor:'RENDER_RESERVA_2',revisao:12}]);
  assert.equal((await db.query('select * from auditoria_seguranca')).rows.length,2);
  await db.close();
  console.log('OK: prioridade, indisponibilidade simultânea, versão, intervalo e operações em andamento');
}
run().catch(e=>{console.error(e.message,e.where);process.exitCode=1});
