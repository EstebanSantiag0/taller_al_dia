const {chromium,devices}=require('playwright')
const {execFileSync:run}=require('node:child_process')
const {randomBytes}=require('node:crypto')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const out=path.resolve(process.argv[2] || 'resultado-local')
fs.mkdirSync(out)
process.chdir(path.resolve(__dirname,'../../../app'))
const docker=(...args)=>run('docker',args,{encoding:'utf8'}).trim()
const secret=()=>randomBytes(18).toString('hex')
const pass=secret(), clave=secret()
let db,server,browser,container,active
const results={inicio:new Date(),perfiles:{P1:9,P2:8},pasos:[],errores:[]}
const click=(p,s)=>p.getByText(s,{exact:true}).first().click()
const field=(p,n)=>p.locator('[name="'+n+'"]')
const visible=(p,s)=>p.getByText(s,{exact:true}).first().waitFor()
const snap=(p,name,fullPage=true)=>p.screenshot({path:path.join(out,name+'.png'),fullPage,animations:'disabled',scale:'css'})
async function main(){
  const env={...process.env,POSTGRES_PASSWORD:pass}
  container=run('docker',['run','--rm','-d','-e','POSTGRES_PASSWORD','-p','127.0.0.1::5432','postgres:17-alpine'],{env,encoding:'utf8'}).trim()
  const port=docker('port',container,'5432/tcp').split(':').pop()
  for(let i=0;i<60;i++){
    try{docker('exec',container,'pg_isready','-q','-h','127.0.0.1','-U','postgres');break}
    catch{await new Promise(r=>setTimeout(r,400))}
  }
  process.env.DATABASE_URL='postgres://postgres:'+pass+'@127.0.0.1:'+port+'/postgres'
  for(const script of ['preparar-bd','crear-propietario'])run(process.execPath,['scripts/'+script+'.js'],{stdio:['ignore','ignore','inherit'],env:{...process.env,PROPIETARIO_USUARIO:'propqa',PROPIETARIO_NOMBRE:'Propietario QA',PROPIETARIO_CONTRASENA:clave}})
  db=(await import('../../../app/src/bd.js')).crearPool()
  server=(await import('../../../app/src/servidor.js')).crearServidor(db)
  await new Promise(r=>server.listen(0,'127.0.0.1',r))
  const base='http://127.0.0.1:'+server.address().port
  browser=await chromium.launch()
  results.chromium=browser.version()
  async function login(user,mobile=false){
    const p=await browser.newPage(mobile?devices['Pixel 5']:{viewport:{width:1366,height:900}})
    p.setDefaultTimeout(5000)
    await p.route('**/*',r=>([base,'https://fonts.googleapis.com','https://fonts.gstatic.com'].includes(new URL(r.request().url()).origin))?r.continue():r.abort())
    p.on('requestfailed',q=>results.errores.push([new URL(q.url()).hostname,q.failure().errorText]))
    p.on('pageerror',e=>results.errores.push(e.name))
    p.on('response',r=>{if(r.status()>=400)results.errores.push([r.request().method(),new URL(r.url()).pathname,r.status()])})
    await p.goto(base)
    await field(p,'usuario').fill(user)
    await field(p,'contrasena').fill(clave)
    await click(p,'Entrar')
    await field(p,'usuario').waitFor({state:'detached'})
    return p
  }
  const a=await login('propqa')
  async function seed(route,data){
    const res=await a.request.post(base+'/api/'+route,{data})
    assert.equal(res.status(),201,route)
    return res.json()
  }
  for(const rol of ['MEC','REC'])await seed('usuarios',{usuario:rol.toLowerCase()+'qa',nombre:rol+' Ficticio',rol,contrasena:clave})
  const {variante}=await seed('inventario',{articulo:'Cadena',atributos:{velocidades:'8 vel. QA'},precio:250,existencia:5,minimo:null})
  await seed('servicios',{nombre:'Cambio de cadena QA',precioBase:150,piezas:[{varianteId:variante.id,cantidad:1}]})
  const r=await login('recqa'),m=await login('mecqa',true)
  results.movil=m.viewportSize()
  for(const i of [1,2]){
    const id='P'+i
    let folio
    const detail=async()=> (await (await r.request.get(base+'/api/ordenes/'+folio)).json()).orden
    async function step(p,tarea,fn){
      active=p
      const row={id,tarea}
      results.pasos.push(row)
      const t=performance.now()
      try{await fn();row.estado='verificado'}
      catch(e){row.estado='error';throw e}
      finally{row.ms=Math.round(performance.now()-t);row.folio=folio;console.log(row)}
      await snap(p,id+'-'+tarea)
    }
    await step(r,'registro',async()=>{
      await click(r,i===1?'Recibir una bicicleta':'Recibir otra bicicleta')
      for(const [k,v] of Object.entries({nombre:'Prueba sintética '+id,telefono:'555000010'+i,marca:'Demo',tipo:'Montaña',color:i===1?'Rojo':'Azul',rodada:'26',comoLlega:'Cadena desgastada',trabajo:'Cambio de cadena'}))await field(r,k).fill(v)
      await click(r,'Guardar como Recibida')
      await visible(r,'Hacer presupuesto')
      folio=r.url().match(/ORD-\d+/)[0]
      assert.equal((await detail()).estado,'Recibida')
    })
    await step(r,'presupuesto',async()=>{
      await click(r,'Hacer presupuesto')
      await field(r,'servicio').selectOption({index:1})
      await click(r,'Agregar servicio')
      await click(r,'Guardar presupuesto')
      await click(r,'El cliente acepta')
      await click(r,'Registrar aceptación')
      await visible(r,'En reparación')
      assert.equal((await detail()).presupuestos[0].estado,'aceptado')
    })
    await step(a,'asignacion',async()=>{
      await a.goto(base+'/')
      await a.reload()
      await click(a,folio)
      await click(a,'Asignar mecánico')
      await field(a,'mecanicoId').selectOption({index:1})
      await a.locator('dialog button[type=submit]').click()
      await visible(a,'Cambiar mecánico')
      assert.ok((await detail()).mecanico)
    })
    await step(m,'reparacion',async()=>{
      await m.goto(base+'/')
      await m.reload()
      await click(m,folio)
      await click(m,'Terminar y confirmar piezas')
      assert.ok(await m.locator('dialog input[type=checkbox]').isChecked())
      assert.equal(await field(m,'cantidad-0').inputValue(),'1')
      await snap(m,id+'-pieza',false)
      await click(m,'Confirmar y terminar')
      await m.locator('dialog[open]').waitFor({state:'hidden'})
      assert.equal((await detail()).estado,'Lista para entregar')
      assert.equal((await db.query('select existencia from taller.variante')).rows[0].existencia,5-i)
    })
    await step(r,'cobro',async()=>{
      await r.reload()
      await visible(r,'Lista para entregar')
      await click(r,'Registrar pago')
      await field(r,'monto').fill('400')
      await click(r,'Guardar pago')
      await r.locator('dialog[open]').waitFor({state:'hidden'})
      assert.equal((await detail()).saldo,0)
    })
    await step(r,'entrega',async()=>{
      await click(r,'Entregar bicicleta')
      await click(r,'Registrar entrega')
      await visible(r,'Entregada')
      await r.reload()
      await visible(r,'Entregada')
      assert.equal((await detail()).estado,'Entregada')
    })
  }
  results.registros=(await db.query('select folio, estado, monto, metodo, cantidad from taller.orden o join taller.pago p on p.orden_id=o.id join taller.movimiento m on m.orden_id=o.id order by folio')).rows
  assert.equal(results.registros.length,2)
  for(const x of results.registros){assert.equal(x.cantidad,-1);assert.equal(x.monto,400)}
  for(const table of ['cliente','bicicleta','orden','asignacion','presupuesto','pago','movimiento','bitacora','auditoria'])results[table]=(await db.query('select count(*) from taller.'+table)).rows[0].count
}
main().catch(async e=>{
  console.error(e.message.split('Call log')[0].slice(0,300))
  results.errores.push(e.name)
  process.exitCode=1
  if(active)console.log((await active.locator('body').innerText()).slice(-900))
}).finally(async()=>{
  fs.writeFileSync(path.join(out,'mediciones.json'),JSON.stringify(results,null,2)+'\n')
  await browser?.close()
  server?.close()
  await db?.end()
  if(container)docker('stop','-t','1',container)
})
