import { Suspense, useEffect, useRef, useState, type ReactNode, type FormEvent } from 'react'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, FileUp, FolderKanban, Link2, Plus, Redo2, Undo2, X } from 'lucide-react'
import { GlassSelect } from './GlassSelect'
import { ObjectMenu } from './ObjectMenu'
import { useVerticalMorph } from './verticalMorph'
import { WorkspaceDialog } from './ProductivityDialogs'
import { RichEditor } from './DocumentEditor'
import { plainRichText } from './richText'
import { CardImage } from './CardMedia'
import { MediaPlayer } from './MediaPlayer'
import { useImage } from './useImage'
import { kinds, uid, type Board, type Card } from './model'
import { detectEmbed } from './embeds'
import { formats, makeProject, newBrief, newScene, platforms, scriptParts, statuses, studioMaterial, type Brief, type Format, type Platform, type Project, type Scene, type ScriptPart, type Status, type StudioData } from './studio'

type Props = { data:StudioData; boards:Map<string,Board>; active:string; go:(route:string)=>void; openMaterial:(boardId:string,cardId:string)=>void;
  commit:(next:StudioData, board?:Board)=>void; undo:()=>void; redo:()=>void; canUndo:boolean; canRedo:boolean }
const all={value:'all',label:'Все'} as const
const labelOf=<T extends string>(options:readonly {value:T;label:string}[], value:T)=>options.find(o=>o.value===value)?.label

function Field({label,value,save,multiline=false,type='text'}:{label:string;value:string;save:(value:string)=>void;multiline?:boolean;type?:string}) {
  const [draft,setDraft]=useState(value)
  useEffect(()=>setDraft(value),[value])
  const change=(value:string)=>setDraft(value)
  const finish=()=>{ if(draft!==value)save(draft) }
  return <label className="field">{label}{multiline ? <textarea aria-label={label} rows={3} value={draft} onChange={e=>change(e.target.value)} onBlur={finish}/>
    : <input aria-label={label} type={type} value={draft} onChange={e=>change(e.target.value)} onBlur={finish} />}</label>
}
function MaterialImage({card}:{card:Card}) {
  const source=useImage(card.image)
  return card.kind==='video' && card.attachment ? <MediaPlayer file={card.attachment} video/>
    : source ? <CardImage source={source} className="studio-scene-image" alt={card.title || 'Кадр'} view={card.imageView} annotations={card.imageAnnotations}/> : null
}

export default function Studio({data,boards,active,go,openMaterial,commit,undo,redo,canUndo,canRedo}:Props) {
  const [view,setView]=useState<'projects'|'ideas'|'kanban'|'calendar'>('projects')
  const [selected,setSelected]=useState<string[]>([])
  const [deleteIds,setDeleteIds]=useState<string[]>()
  const [context,setContext]=useState<{ id?: string; x: number; y: number; status?: boolean; create?: 'project' | 'idea' }>()
  const [box,setBox]=useState<{x:number;y:number;endX:number;endY:number}>()
  const boxStart=useRef<{x:number;y:number}|null>(null)
  const [query,setQuery]=useState('')
  const [quickIdea,setQuickIdea]=useState('')
  const [platform,setPlatform]=useState<Platform|'all'>('all')
  const [status,setStatus]=useState<Status|'all'>('all')
  const [category,setCategory]=useState('all')
  const [create,setCreate]=useState<'project'|'idea'>()
  const [ideaId,setIdea]=useState<string>()
  const [tab,setTab]=useState<'script'|'scenes'|'materials'|'tasks'>('script')
  const [month,setMonth]=useState(()=>{const d=new Date();return new Date(d.getFullYear(),d.getMonth(),1)})
  const project=data.projects.find(p=>active==='studio:'+p.id)
  const idea=active==='studio'&&view==='ideas'?data.ideas.find(i=>i.id===ideaId):undefined
  const item=project||idea
  const board=item&&boards.get(item.boardId)
  const categories=[...new Set([...data.projects,...data.ideas].map(i=>i.category.trim()).filter(Boolean))].sort()
  const match=(item:Brief)=> (platform==='all'||platform===item.platform) && (category==='all'||category===item.category.trim()) &&
    (item.title+' '+item.description+' '+item.tags+' '+item.category).toLocaleLowerCase('ru').includes(query.trim().toLocaleLowerCase('ru'))
  const projects=data.projects.filter(p=>match(p)&&(status==='all'||status===p.status))
  const updateProject=(id:string,patch:Partial<Project>, nextBoard?:Board)=> commit({...data,projects:data.projects.map(p=>p.id===id?{...p,...patch}:p)},nextBoard)
  const updateBrief=(patch:Partial<Brief>)=>project?updateProject(project.id,patch):idea&&commit({...data,ideas:data.ideas.map(i=>i.id===idea.id?{...i,...patch}:i)})
  const select=(p:Project)=>{setTab('script');go('studio:'+p.id)}
  function changeStatus(id:string,status:Status) {
    if(data.projects.some(p=>p.id===id&&p.status!==status))updateProject(id,{status})
  }
  function addMaterial(value:File|string, scene?:Scene) {
    if(!board)return false
    const card=studioMaterial(board,value)
    if(!card)return false
    const next={...board,updated:Date.now(),cards:[...board.cards,card]}
    if(scene&&project)updateProject(project.id,{scenes:project.scenes.map(s=>s.id===scene.id?{...s,mediaId:card.id}:s)},next)
    else commit(data,next)
    return true
  }
  function updateScene(id:string,patch:Partial<Scene>) {
    if(project)updateProject(project.id,{scenes:project.scenes.map(s=>s.id===id?{...s,...patch}:s)})
  }
  function moveScene(id:string,at:number) {
    if(!project)return
    const scenes=[...project.scenes]
    const from=scenes.findIndex(s=>s.id===id)
    if(from<0||at<0||at>=scenes.length||from===at)return
    scenes.splice(at,0,...scenes.splice(from,1))
    updateProject(project.id,{scenes})
  }
  const picked=context&&(data.projects.find(p=>p.id===context.id)||data.ideas.find(i=>i.id===context.id))
  const contextProject=picked&&data.projects.find(p=>p.id===picked.id)
  function duplicate(source:Brief) {
    const original=boards.get(source.boardId), boardId=uid()
    const board:Board=original?{...original,id:boardId,name:original.name+' · копия',updated:Date.now()}:{id:boardId,name:source.title+' · Референсы',color:'#888888',updated:Date.now(),cards:[],connections:[]}
    const id=uid(), title=source.title+' · копия'
    const project=data.projects.find(p=>p.id===source.id)
    if(project)commit({...data,projects:[...data.projects,{...project,id,title,boardId,scenes:project.scenes.map(s=>({...s,id:uid()})),tasks:project.tasks.map(t=>({...t,id:uid()}))}]},board)
    else commit({...data,ideas:[...data.ideas,{...source,id,title,boardId}]},board)
  }
  const dayKey=(d:number)=>[month.getFullYear(),String(month.getMonth()+1).padStart(2,'0'),String(d).padStart(2,'0')].join('-')
  const today=new Date()
  const todayKey=[today.getFullYear(),String(today.getMonth()+1).padStart(2,'0'),String(today.getDate()).padStart(2,'0')].join('-')
  const upcoming=projects.filter(p=>p.date>=todayKey&&p.status!=='published').sort((a,b)=>a.date.localeCompare(b.date))
  function card(entry:Brief) {
    const p=data.projects.find(project=>project.id===entry.id)
    const cover=boards.get(entry.boardId)?.cards.find(c=>c.kind==='image'&&c.image)
    return <StudioCard key={entry.id} entry={entry} project={p} cover={cover} selected={selected.includes(entry.id)}
      choose={multi=>setSelected(old=>multi?(old.includes(entry.id)?old.filter(id=>id!==entry.id):[...old,entry.id]):[entry.id])}
      open={()=>p?select(p):setIdea(entry.id)} context={(x,y)=>{if(!selected.includes(entry.id))setSelected([entry.id]);setContext({id:entry.id,x,y})}}/>
  }
  return <div className="studio" onContextMenu={event => {
    if (event.defaultPrevented || item || (view !== 'projects' && view !== 'ideas') ||
      !(event.target instanceof Element) || event.target.closest('button, input, textarea, [contenteditable], [data-overlay], form')) return
    event.preventDefault()
    setSelected([])
    setContext({ x: event.clientX, y: event.clientY, create: view === 'ideas' ? 'idea' : 'project' })
  }} onPointerDown={e=>{if(e.button!==0 || e.pointerType!=='mouse' || !(e.target as HTMLElement).matches('.studio-card-grid'))return;e.preventDefault();boxStart.current={x:e.clientX,y:e.clientY};e.currentTarget.setPointerCapture(e.pointerId)}} onPointerMove={e=>{if(boxStart.current)setBox({...boxStart.current,endX:e.clientX,endY:e.clientY})}} onPointerUp={e=>{if(!boxStart.current)return;const start=boxStart.current;boxStart.current=null;if(Math.abs(start.x-e.clientX)+Math.abs(start.y-e.clientY)>8){const left=Math.min(start.x,e.clientX),right=Math.max(start.x,e.clientX),top=Math.min(start.y,e.clientY),bottom=Math.max(start.y,e.clientY);setSelected([...e.currentTarget.querySelectorAll<HTMLElement>('[data-studio-card]')].filter(el=>{const r=el.getBoundingClientRect();return r.right>=left&&r.left<=right&&r.bottom>=top&&r.top<=bottom}).map(el=>el.dataset.studioCard!))}setBox(undefined)}} onKeyDown={e=>{
    if((e.ctrlKey||e.metaKey)&&e.code==='KeyZ'&&!(e.target as Element).closest('input,textarea,[contenteditable],dialog,[role=listbox]')) {
      e.preventDefault();if(e.shiftKey)redo();else undo()
    }
  }}>
    <header className="studio-head">
      <div>{item&&<button className="icon-button" aria-label="К списку" onClick={()=>{setIdea(undefined);go('studio')}}><ArrowLeft size={19}/></button>}
      <h1>{item?.title || 'Контент-студия'}</h1></div>
      <div className="studio-actions"><button className="icon-button" aria-label="Отменить изменение студии" disabled={!canUndo} onClick={undo}><Undo2 size={17}/></button>
      <button className="icon-button" aria-label="Повторить изменение студии" disabled={!canRedo} onClick={redo}><Redo2 size={17}/></button>
      {!item&&<button className="button primary" onClick={()=>{if(view==='ideas') setCreate('idea'); else {const {board,brief}=newBrief('Новый проект','tiktok'); const p=makeProject(brief,'short'); commit({...data,projects:[...data.projects,p]},board); select(p)}}}><Plus size={17}/>{view==='ideas'?'Новая идея':'Новый проект'}</button>}</div>
    </header>
    {!item ? <>
      <StudioTabs label="Разделы студии" active={view}>{([{id:'projects',name:'Проекты'},{id:'ideas',name:'Банк идей'},{id:'kanban',name:'Производство'},{id:'calendar',name:'Календарь'}] as const).map(v=>
        <button key={v.id} className="button" aria-pressed={view===v.id} onClick={()=>{setView(v.id);setQuery('');setStatus('all')}}>{v.name}</button>)}</StudioTabs>
      <div className="studio-filters">
        <input aria-label="Поиск в студии" placeholder="Поиск в студии" value={query} onChange={e=>setQuery(e.target.value)}/>
        <GlassSelect label="Фильтр платформы" value={platform} options={[{...all,label:'Все платформы'},...platforms]} change={setPlatform}/>
        <GlassSelect label="Фильтр тематики" value={category} options={[{...all,label:'Все тематики'},...categories.map(value=>({value,label:value}))]} change={setCategory}/>
        {view!=='ideas'&&<GlassSelect label="Фильтр статуса" value={status} options={[{...all,label:'Все статусы'},...statuses]} change={setStatus}/>}
      </div>
      {view==='projects'&&<form className="studio-inline studio-quick-idea" onSubmit={e=>{e.preventDefault();if(!quickIdea.trim())return;const {board,brief}=newBrief(quickIdea.trim(),'tiktok');commit({...data,ideas:[...data.ideas,brief]},board);setQuickIdea('')}}>
        <input aria-label="Быстрая идея" placeholder="Записать идею…" value={quickIdea} onChange={e=>setQuickIdea(e.target.value)}/><button className="button" type="submit"><Plus size={16}/> Добавить идею</button>
      </form>}
      {view==='projects'&&<div className="studio-overview"><section><h2>Активные проекты</h2>
        <div className="studio-card-grid">{projects.filter(p=>p.status!=='published').map(p=>card(p))}</div>
        {!projects.some(p=>p.status!=='published')&&<p className="studio-empty">Активных проектов нет.</p>}
        {projects.some(p=>p.status==='published')&&<><h2>Опубликованные</h2><div className="studio-card-grid">{projects.filter(p=>p.status==='published').map(p=>card(p))}</div></>}
      </section><section><h2>Ближайшие публикации</h2>
        {upcoming.slice(0,6).map(p=><ProjectRow key={p.id} project={p} open={()=>select(p)}/>)}
        {!upcoming.length&&<p className="studio-empty">Публикации ещё не запланированы.</p>}
        <h2>Последние материалы</h2>
        {(() => { const recent=projects.map(p=>boards.get(p.boardId)).filter((b): b is Board=>Boolean(b)).sort((a,b)=>b.updated-a.updated).flatMap(b=>[...b.cards].reverse().map(card=>({b,card}))).slice(0,6)
          return recent.length?recent.map(({b,card})=><button className="studio-row" key={b.id+card.id} onClick={()=>openMaterial(b.id,card.id)}><strong>{materialName(card)}</strong><span>{b.name}</span></button>):<p className="studio-empty">Материалы проекта появятся здесь.</p> })()}
      </section></div>}
      {view==='ideas'&&<section className="studio-card-grid">{data.ideas.filter(match).map(i=>card(i))}
        {!data.ideas.some(match)&&<p className="studio-empty">Нет идей по выбранным условиям.</p>}</section>}
      {view==='kanban'&&<div className="studio-kanban">{statuses.map(column=><section key={column.value} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();changeStatus(e.dataTransfer.getData('text/plain'),column.value)}}>
        <h2>{column.label}</h2>{projects.filter(p=>p.status===column.value).map(p=><ProjectRow key={p.id} project={p} open={()=>select(p)} draggable/>)}
      </section>)}</div>}
      {view==='calendar'&&<section className="studio-calendar"><header><button className="icon-button" aria-label="Предыдущий месяц" onClick={()=>setMonth(new Date(month.getFullYear(),month.getMonth()-1,1))}><ArrowLeft size={16}/></button>
        <h2>{month.toLocaleDateString('ru-RU',{month:'long',year:'numeric'})}</h2><button className="icon-button" aria-label="Следующий месяц" onClick={()=>setMonth(new Date(month.getFullYear(),month.getMonth()+1,1))}><ArrowRight size={16}/></button></header>
        <div className="studio-dates">{['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map(d=><strong key={d}>{d}</strong>)}
          {Array.from({length:(month.getDay()+6)%7},(_,i)=><div key={'gap'+i}/>)}
          {Array.from({length:new Date(month.getFullYear(),month.getMonth()+1,0).getDate()},(_,i)=><div key={i} className="studio-day"><time dateTime={dayKey(i+1)}>{i+1}</time>
            {projects.filter(p=>p.date===dayKey(i+1)).map(p=><button key={p.id} onClick={()=>select(p)}>{p.title}</button>)}</div>)}</div>
      </section>}
    </> : <>
      <details className="studio-about" key={item.id}><summary>О проекте</summary><div className="studio-fields">
        <Field label="Название" value={item.title} save={title=>{if(title.trim())updateBrief({title:title.trim()})}}/>
        <div className="field">Платформа<GlassSelect label="Платформа" value={item.platform} options={platforms} change={platform=>updateBrief({platform})}/></div>
        <Field label="Тематика" value={item.category} save={category=>updateBrief({category})}/>
        <Field label="Теги" value={item.tags} save={tags=>updateBrief({tags})}/>
        {project&&<><div className="field">Формат<GlassSelect label="Формат" value={project.format} options={formats} change={format=>updateProject(project.id,{format})}/></div>
        <div className="field">Статус<GlassSelect label="Статус" value={project.status} options={statuses} change={status=>changeStatus(project.id,status)}/></div>
        <Field label="Дата публикации" type="date" value={project.date} save={date=>updateProject(project.id,{date})}/></>}
        <Field label="Описание" multiline value={item.description} save={description=>updateBrief({description})}/>
      </div></details>
      {idea&&<button className="button primary" onClick={()=>{const p=makeProject(idea,idea.platform==='tiktok'?'short':'long');commit({ideas:data.ideas.filter(i=>i.id!==idea.id),projects:[...data.projects,p]});setIdea(undefined);select(p)}}>Преобразовать в проект</button>}
      {project&&<StudioTabs label="Разделы проекта" active={tab}>{([{id:'script',name:'Сценарий'},{id:'scenes',name:'Раскадровка'},{id:'materials',name:'Материалы'},{id:'tasks',name:'Задачи'}] as const).map(t=>
        <button className="button" key={t.id} aria-pressed={tab===t.id} onClick={()=>setTab(t.id)}>{t.name}</button>)}</StudioTabs>}
      {project&&tab==='script'&&<div className="studio-list">{scriptParts.map(s=><InlineScript key={project.id+':'+s.value+':'+JSON.stringify(project.script[s.value]??null)} label={s.label} value={project.script[s.value]} save={value=>updateProject(project.id,{script:{...project.script,[s.value]:value}})}/>)}</div>}
      {project&&tab==='scenes'&&<section className="studio-storyboard">
        <button className="button" onClick={()=>updateProject(project.id,{scenes:[...project.scenes,newScene()]})}><Plus size={16}/> Добавить сцену</button>
        {project.scenes.map((s,i)=><section className="studio-scene" key={s.id} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();moveScene(e.dataTransfer.getData('text/plain'),i)}}>
          <header><strong draggable onDragStart={e=>e.dataTransfer.setData('text/plain',s.id)}>Сцена {i+1}</strong>
            <button className="icon-button" aria-label="Поднять сцену" disabled={!i} onClick={()=>moveScene(s.id,i-1)}><ArrowUp size={15}/></button>
            <button className="icon-button" aria-label="Опустить сцену" disabled={i===project.scenes.length-1} onClick={()=>moveScene(s.id,i+1)}><ArrowDown size={15}/></button>
            <button className="icon-button" aria-label="Удалить сцену" onClick={()=>updateProject(project.id,{scenes:project.scenes.filter(x=>x.id!==s.id)})}><X size={15}/></button></header>
          <div className="studio-frame">{board?.cards.some(c=>c.id===s.mediaId) ? board.cards.filter(c=>c.id===s.mediaId).map(card=><MaterialImage key={card.id} card={card}/>) : <span>Добавьте изображение или видео кадра</span>}</div>
          <div className="studio-fields">
            <Field label="Название сцены" value={s.title} save={title=>updateScene(s.id,{title})}/>
            <Field label="Длительность, сек." type="number" value={String(s.duration)} save={value=>updateScene(s.id,{duration:Math.max(0,Number(value)||0)})}/>
            <Field label="Описание кадра" multiline value={s.frame} save={frame=>updateScene(s.id,{frame})}/>
            <Field label="Текст озвучки" multiline value={s.voice} save={voice=>updateScene(s.id,{voice})}/>
          </div>
          <div className="studio-actions"><GlassSelect label="Материал сцены" value={board?.cards.some(c=>c.id===s.mediaId)?s.mediaId!:''}
            options={[{value:'',label:'Без медиа'},...(board?.cards.filter(c=>c.kind==='image'||c.kind==='video').map(c=>({value:c.id,label:materialName(c)}))??[])]}
            change={mediaId=>updateScene(s.id,{mediaId:mediaId||undefined})}/>
          {board&&<FileInput label="Загрузить кадр" accept="image/*,video/*" add={file=>addMaterial(file,s)}/>}</div>
        </section>)}
      </section>}
      {(idea||project&&tab==='materials')&&<section className="studio-list">
        <div className="studio-actions">{!board&&<button className="button" onClick={()=>{const created=newBrief(item.title,item.platform).board;commit(project?{...data,projects:data.projects.map(p=>p.id===project.id?{...p,boardId:created.id}:p)}:{...data,ideas:data.ideas.map(i=>i.id===item.id?{...i,boardId:created.id}:i)},created)}}>Создать доску референсов</button>}<button className="button" disabled={!board} onClick={()=>go(item.boardId)}><FolderKanban size={16}/> Доска референсов</button>
          {board&&<FileInput label="Прикрепить файл" add={file=>addMaterial(file)}/>}</div>
        {board&&<LinkInput add={value=>addMaterial(value)}/>}
        {board?.cards.map(c=><button className="studio-row" key={c.id} onClick={()=>openMaterial(board.id,c.id)}><strong>{materialName(c)}</strong><span>{kinds[c.kind]}</span></button>)}
      </section>}
      {project&&tab==='tasks'&&<section className="studio-list"><TaskInput add={text=>updateProject(project.id,{tasks:[...project.tasks,{id:uid(),text,done:false}]})}/>
        {project.tasks.map(task=><div className="studio-task" key={task.id}><label><input type="checkbox" checked={task.done} onChange={()=>updateProject(project.id,{tasks:project.tasks.map(t=>t.id===task.id?{...t,done:!t.done}:t)})}/>{task.text}</label>
          <button className="icon-button" aria-label={'Удалить задачу '+task.text} onClick={()=>updateProject(project.id,{tasks:project.tasks.filter(t=>t.id!==task.id)})}><X size={15}/></button></div>)}</section>}
    </>}
    {box&&<div className="selection-box" style={{left:Math.min(box.x,box.endX),top:Math.min(box.y,box.endY),width:Math.abs(box.endX-box.x),height:Math.abs(box.endY-box.y)}}/>}
    <ObjectMenu position={context} close={()=>setContext(undefined)} actions={context?.create ? [{
      title: context.create === 'idea' ? 'Создать идею' : 'Создать проект',
      icon: <Plus size={16} />,
      action: () => setCreate(context.create),
    }] : !picked ? [] :context?.status&&contextProject?statuses.map(option=>({title:option.label,action:()=>commit({...data,projects:data.projects.map(p=>selected.includes(p.id)?{...p,status:option.value}:p)})})):[
      {title:'Открыть',action:()=>contextProject?select(contextProject):setIdea(picked.id)},
      {title:'Переименовать',action:()=>{const title=window.prompt('Название',picked.title)?.trim();if(title)commit({...data,projects:data.projects.map(p=>p.id===picked.id?{...p,title}:p),ideas:data.ideas.map(i=>i.id===picked.id?{...i,title}:i)})}},
      {title:'Дублировать',action:()=>duplicate(picked)},
      ...(contextProject?[{title:'Изменить статус',action:()=>setContext({...context!,status:true})}]:[]),
      {title:'Удалить',danger:true,action:()=>setDeleteIds([...selected])},
    ]}/>
    {deleteIds&&<DeleteStudioDialog close={()=>setDeleteIds(undefined)} remove={()=>{commit({...data,projects:data.projects.filter(p=>!deleteIds.includes(p.id)),ideas:data.ideas.filter(i=>!deleteIds.includes(i.id))});setSelected([]);setDeleteIds(undefined)}}/>}
    {create&&<CreateDialog kind={create} close={()=>setCreate(undefined)} create={(title,platform,format)=>{
      const {board,brief}=newBrief(title,platform)
      if(create==='idea'){commit({...data,ideas:[...data.ideas,brief]},board);setIdea(brief.id)}
      else {const p=makeProject(brief,format);commit({...data,projects:[...data.projects,p]},board);select(p)}
      setCreate(undefined)
    }}/>}

  </div>
}

function StudioCard({entry,project,cover,selected,choose,open,context}:{entry:Brief;project?:Project;cover?:Card;selected:boolean;choose:(multi:boolean)=>void;open:()=>void;context:(x:number,y:number)=>void}) {
 const src=useImage(cover?.image)
 const done=project?.tasks.filter(t=>t.done).length??0, total=project?.tasks.length??0
 return <button type="button" data-studio-card={entry.id} className="studio-card" aria-pressed={selected} onClick={e=>{if(e.ctrlKey||e.metaKey||e.shiftKey)choose(true);else if(e.detail===0)open();else choose(false)}} onDoubleClick={open} onContextMenu={e=>{e.preventDefault();context(e.clientX,e.clientY)}}>
  <div className="studio-card-cover">{src&&cover?<CardImage className="studio-cover-image" source={src} alt="" view={cover.imageView} annotations={cover.imageAnnotations}/>:<FolderKanban size={28}/>}</div>
  <div className="studio-card-body"><strong>{entry.title}</strong><span>{project?labelOf(statuses,project.status):'Идея'}</span>{project&&<><progress value={done} max={total||1}/><small>Задачи: {done} / {total}</small></>}</div>
 </button>
}

function DeleteStudioDialog({close,remove}:{close:()=>void;remove:()=>void}) {
 const [closing,setClosing]=useState(false)
 const finish=useRef<()=>void>(close)
 const dismiss=(action:()=>void)=>{if(closing)return;finish.current=action;setClosing(true)}
 useEffect(()=>{if(!closing)return;const timer=window.setTimeout(()=>finish.current(),180);return ()=>window.clearTimeout(timer)},[closing])
 return <WorkspaceDialog title="Удалить проекты и идеи?" className={`studio-delete-dialog${closing?' is-closing':''}`} close={()=>dismiss(close)}>
  <div className="settings-content"><p>Выбранные проекты и идеи будут удалены. Доски материалов сохранятся.</p>
   <footer className="backup-actions"><button type="button" className="button" data-initial-focus onClick={()=>dismiss(close)}>Отмена</button><button type="button" className="button danger" onClick={()=>dismiss(remove)}>Удалить</button></footer>
  </div>
 </WorkspaceDialog>
}

function StudioTabs({label,active,children}:{label:string;active:string;children:ReactNode}) {
 const ref=useRef<HTMLElement>(null)
 useVerticalMorph(ref, 'button', '[aria-pressed="true"]', active, 'horizontal')
 return <nav ref={ref} className="studio-tabs" aria-label={label}><div className="menu-highlight studio-highlight" data-morph-marker aria-hidden="true" hidden/>{children}</nav>
}

function materialName(c:Card) {return c.title||c.embedMetadata?.title||detectEmbed(c.url)?.title||c.url||kinds[c.kind]}
function ProjectRow({project,open,draggable=false}:{project:Project;open:()=>void;draggable?:boolean}) {
 return <button draggable={draggable} onDragStart={e=>e.dataTransfer.setData('text/plain',project.id)} className="studio-row" onClick={open}>
  <strong>{project.title}</strong><span>{labelOf(platforms,project.platform)} · {labelOf(statuses,project.status)}{project.date&&' · '+project.date}</span></button>
}
function FileInput({label,accept,add}:{label:string;accept?:string;add:(file:File)=>void}) {
 return <label className="button studio-file"><FileUp size={16}/>{label}<input type="file" aria-label={label} accept={accept} onChange={e=>{const file=e.target.files?.[0];if(file)add(file);e.target.value=''}}/></label>
}
function LinkInput({add}:{add:(value:string)=>boolean}) {
 const [value,setValue]=useState(''),[error,setError]=useState(false)
 return <form className="studio-inline" onSubmit={e=>{e.preventDefault();if(add(value)){setValue('');setError(false)}else setError(true)}}>
  <input aria-label="Ссылка на материал" value={value} onChange={e=>setValue(e.target.value)} placeholder="Адрес ссылки"/>
  <button className="button"><Link2 size={15}/> Добавить ссылку</button>{error&&<span role="alert">Укажите корректный адрес.</span>}
 </form>
}
function TaskInput({add}:{add:(value:string)=>void}) {
 const [value,setValue]=useState('')
 return <form className="studio-inline" onSubmit={e=>{e.preventDefault();if(value.trim()){add(value.trim());setValue('')}}}>
  <input aria-label="Новая задача" value={value} onChange={e=>setValue(e.target.value)} placeholder="Новая задача"/><button className="button"><Plus size={15}/> Добавить</button>
 </form>
}
function CreateDialog({kind,close,create}:{kind:'idea'|'project';close:()=>void;create:(title:string,platform:Platform,format:Format)=>void}) {
 const [title,setTitle]=useState(''),[platform,setPlatform]=useState<Platform>('tiktok'),[format,setFormat]=useState<Format>('short')
 return <WorkspaceDialog title={kind==='idea'?'Новая идея':'Новый проект'} close={close}><form onSubmit={(e:FormEvent)=>{e.preventDefault();if(title.trim())create(title.trim(),platform,format)}}>
  <label className="field">Название<input data-initial-focus required value={title} onChange={e=>setTitle(e.target.value)}/></label>
  <GlassSelect label="Платформа" value={platform} options={platforms} change={setPlatform}/>
  {kind==='project'&&<GlassSelect label="Шаблон проекта" value={format} options={formats} change={value=>{setFormat(value);if(value==='long')setPlatform('youtube')}}/>}
  <footer className="backup-actions"><button type="button" className="button" onClick={close}>Отмена</button><button className="button primary">Создать</button></footer>
 </form></WorkspaceDialog>
}
function InlineScript({label,value,save}:{label:string;value:Project['script'][ScriptPart];save:(value:NonNullable<Project['script'][ScriptPart]>)=>void}) {
 const initial=useRef(value?.richText??plainRichText(value?.body??''))
 const draft=useRef(value??{body:''})
 const dirty=useRef(false)
 const latest=useRef(save);latest.current=save
 const flush=()=>{if(dirty.current){dirty.current=false;latest.current(draft.current)}}
 return <section className="studio-script" onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget))flush()}}><h2>{label}</h2>
  <Suspense fallback={<p role="status">Загружаем редактор…</p>}><RichEditor value={initial.current} onChange={(richText,body)=>{draft.current={richText,body};dirty.current=true}}/></Suspense>
 </section>
}
