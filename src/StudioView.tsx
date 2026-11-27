import { readLanguage, t } from './language'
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
import { kindLabel, uid, type Board, type Card } from './model'
import { detectEmbed } from './embeds'
import { formats, makeProject, newBrief, newScene, studioPlatforms, scriptParts, statuses, studioMaterial, type Brief, type Format, type Platform, type Project, type Scene, type ScriptPart, type Status, type StudioData } from './studio'

type Props = { data:StudioData; boards:Map<string,Board>; active:string; go:(route:string)=>void; openMaterial:(boardId:string,cardId:string)=>void;
  commit:(next:StudioData, board?:Board)=>void; undo:()=>void; redo:()=>void; canUndo:boolean; canRedo:boolean }
const all={value:'all'} as const
const labelOf=<T extends string>(options:readonly {value:T;label:string}[], value:T)=>options.find(o=>o.value===value)?.label

function Field({label,value,save,multiline=false,type='text',suggestions}:{label:string;value:string;save:(value:string)=>void;multiline?:boolean;type?:string;suggestions?:string[]}) {
  const [draft,setDraft]=useState(value)
  useEffect(()=>setDraft(value),[value])
  const change=(value:string)=>setDraft(value)
  const finish=()=>{ if(draft!==value)save(draft) }
  return <label className="field">{label}{multiline ? <textarea aria-label={label} rows={3} value={draft} onChange={e=>change(e.target.value)} onBlur={finish}/>
    : <input aria-label={label} type={type} list={suggestions ? `suggest-${label}` : undefined} value={draft} onChange={e=>change(e.target.value)} onBlur={finish} />}{suggestions&&<datalist id={`suggest-${label}`}>{suggestions.map(value=><option key={value} value={value}/>)}</datalist>}</label>
}
function MaterialImage({card}:{card:Card}) {
  const source=useImage(card.image)
  return card.kind==='video' && card.attachment ? <MediaPlayer file={card.attachment} video/>
    : source ? <CardImage source={source} className="studio-scene-image" alt={card.title || t('shot')} view={card.imageView} annotations={card.imageAnnotations}/> : null
}

export default function Studio({data,boards,active,go,openMaterial,commit,undo,redo,canUndo,canRedo}:Props) {
  const platforms=studioPlatforms(data)
  const [managePlatforms,setManagePlatforms]=useState(false)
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
    const board:Board=original?{...original,id:boardId,name:original.name+t('copySuffix'),updated:Date.now()}:{id:boardId,name:source.title+t('referenceBoardSuffix'),color:'#888888',updated:Date.now(),cards:[],connections:[]}
    const id=uid(), title=source.title+t('copySuffix')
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
      <div>{item&&<button className="icon-button" aria-label={t('backToList')} onClick={()=>{setIdea(undefined);go('studio')}}><ArrowLeft size={19}/></button>}
      <h1>{item?.title || t('contentStudio')}</h1></div>
      <div className="studio-actions"><button className="button" onClick={()=>setManagePlatforms(true)}>{t('managePlatforms')}</button><button className="icon-button" aria-label={t('undoStudioChange')} disabled={!canUndo} onClick={undo}><Undo2 size={17}/></button>
      <button className="icon-button" aria-label={t('redoStudioChange')} disabled={!canRedo} onClick={redo}><Redo2 size={17}/></button>
      {!item&&<button className="button primary" onClick={()=>{setCreate(view==='ideas'?'idea':'project')}}><Plus size={17}/>{view==='ideas'?t('newIdea'):t('newProject')}</button>}</div>
    </header>
    {!item ? <>
      <StudioTabs label={t('studioSections')} active={view}>{([{id:'projects',name:t('projects')},{id:'ideas',name:t('ideaBank')},{id:'kanban',name:t('production')},{id:'calendar',name:t('calendar')}] as const).map(v=>
        <button key={v.id} className="button" aria-pressed={view===v.id} onClick={()=>{setView(v.id);setQuery('');setStatus('all')}}>{v.name}</button>)}</StudioTabs>
      <div className="studio-filters">
        <input aria-label={t('searchStudio')} placeholder={t('searchStudio')} value={query} onChange={e=>setQuery(e.target.value)}/>
        <GlassSelect label={t('filterByPlatform')} value={platform} options={[{...all,label:t('allPlatforms')},...platforms]} change={setPlatform}/>
        <GlassSelect label={t('filterByCategory')} value={category} options={[{...all,label:t('allCategories')},...categories.map(value=>({value,label:value}))]} change={setCategory}/>
        {view!=='ideas'&&<GlassSelect label={t('filterByStatus')} value={status} options={[{...all,label:t('allStatuses')},...statuses()]} change={setStatus}/>}
      </div>
      {view==='projects'&&<form className="studio-inline studio-quick-idea" onSubmit={e=>{e.preventDefault();if(!quickIdea.trim())return;const {board,brief}=newBrief(quickIdea.trim(),'tiktok');commit({...data,ideas:[...data.ideas,brief]},board);setQuickIdea('')}}>
        <input aria-label={t('quickIdea')} placeholder={t('jotDownAnIdea')} value={quickIdea} onChange={e=>setQuickIdea(e.target.value)}/><button className="button" type="submit"><Plus size={16}/> {t('addIdea')}</button>
      </form>}
      {view==='projects'&&<div className="studio-overview"><section><h2>{t('activeProjects')}</h2>
        <div className="studio-card-grid">{projects.filter(p=>p.status!=='published').map(p=>card(p))}</div>
        {!projects.some(p=>p.status!=='published')&&<p className="studio-empty">{t('noActiveProjects')}</p>}
        {projects.some(p=>p.status==='published')&&<><h2>{t('publishedProjects')}</h2><div className="studio-card-grid">{projects.filter(p=>p.status==='published').map(p=>card(p))}</div></>}
      </section><section><h2>{t('upcomingPublications')}</h2>
        {upcoming.slice(0,6).map(p=><ProjectRow key={p.id} project={p} platforms={platforms} open={()=>select(p)}/>)}
        {!upcoming.length&&<p className="studio-empty">{t('noPublicationsScheduledYet')}</p>}
        <h2>{t('recentMaterials')}</h2>
        {(() => { const recent=projects.map(p=>boards.get(p.boardId)).filter((b): b is Board=>Boolean(b)).sort((a,b)=>b.updated-a.updated).flatMap(b=>[...b.cards].reverse().map(card=>({b,card}))).slice(0,6)
          return recent.length?recent.map(({b,card})=><button className="studio-row" key={b.id+card.id} onClick={()=>openMaterial(b.id,card.id)}><strong>{materialName(card)}</strong><span>{b.name}</span></button>):<p className="studio-empty">{t('projectMaterialsWillAppearHere')}</p> })()}
      </section></div>}
      {view==='ideas'&&<section className="studio-card-grid">{data.ideas.filter(match).map(i=>card(i))}
        {!data.ideas.some(match)&&<p className="studio-empty">{t('noIdeasMatchTheCurrentFilters')}</p>}</section>}
      {view==='kanban'&&<div className="studio-kanban">{statuses().map(column=><section key={column.value} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();changeStatus(e.dataTransfer.getData('text/plain'),column.value)}}>
        <h2>{column.label}</h2>{projects.filter(p=>p.status===column.value).map(p=><ProjectRow key={p.id} project={p} platforms={platforms} open={()=>select(p)} draggable/>)}
      </section>)}</div>}
      {view==='calendar'&&<section className="studio-calendar"><header><button className="icon-button" aria-label={t('previousMonth')} onClick={()=>setMonth(new Date(month.getFullYear(),month.getMonth()-1,1))}><ArrowLeft size={16}/></button>
        <h2>{month.toLocaleDateString(readLanguage(),{month:'long',year:'numeric'})}</h2><button className="icon-button" aria-label={t('nextMonth')} onClick={()=>setMonth(new Date(month.getFullYear(),month.getMonth()+1,1))}><ArrowRight size={16}/></button></header>
        <div className="studio-dates">{[t('monday'),t('tuesday'),t('wednesday'),t('thursday'),t('friday'),t('saturday'),t('sunday')].map(d=><strong key={d}>{d}</strong>)}
          {Array.from({length:(month.getDay()+6)%7},(_,i)=><div key={'gap'+i}/>)}
          {Array.from({length:new Date(month.getFullYear(),month.getMonth()+1,0).getDate()},(_,i)=><div key={i} className="studio-day"><time dateTime={dayKey(i+1)}>{i+1}</time>
            {projects.filter(p=>p.date===dayKey(i+1)).map(p=><button key={p.id} onClick={()=>select(p)}>{p.title}</button>)}</div>)}</div>
      </section>}
    </> : <>
      <details className="studio-about" key={item.id}><summary>{t('aboutTheProject')}</summary><div className="studio-fields">
        <Field label={t('name')} value={item.title} save={title=>{if(title.trim())updateBrief({title:title.trim()})}}/>
        <div className="field">{t('platform')}<GlassSelect label={t('platform')} value={item.platform} options={platforms.filter(p=>!p.deleted||p.value===item.platform)} change={platform=>updateBrief({platform})}/></div>
        <Field label={t('category')} value={item.category} suggestions={categories} save={category=>updateBrief({category})}/>
        <Field label={t('tags')} value={item.tags} save={tags=>updateBrief({tags})}/>
        {project&&<><div className="field">{t('format')}<GlassSelect label={t('format')} value={project.format} options={formats()} change={format=>updateProject(project.id,{format})}/></div>
        <div className="field">{t('status')}<GlassSelect label={t('status')} value={project.status} options={statuses()} change={status=>changeStatus(project.id,status)}/></div>
        <Field label={t('publicationDate')} type="date" value={project.date} save={date=>updateProject(project.id,{date})}/></>}
        <Field label={t('description')} multiline value={item.description} save={description=>updateBrief({description})}/>
      </div></details>
      {idea&&<button className="button primary" onClick={()=>{const p=makeProject(idea,'short');commit({...data,ideas:data.ideas.filter(i=>i.id!==idea.id),projects:[...data.projects,p]});setIdea(undefined);select(p)}}>{t('convertToProject')}</button>}
      {project&&<StudioTabs label={t('projectSections')} active={tab}>{([{id:'script',name:t('script')},{id:'scenes',name:t('storyboard')},{id:'materials',name:t('materials')},{id:'tasks',name:t('tasks')}] as const).map(t=>
        <button className="button" key={t.id} aria-pressed={tab===t.id} onClick={()=>setTab(t.id)}>{t.name}</button>)}</StudioTabs>}
      {project&&tab==='script'&&<div className="studio-list">{scriptParts().map(s=><InlineScript key={project.id+':'+s.value+':'+JSON.stringify(project.script[s.value]??null)} label={s.label} value={project.script[s.value]} save={value=>updateProject(project.id,{script:{...project.script,[s.value]:value}})}/>)}</div>}
      {project&&tab==='scenes'&&<section className="studio-storyboard">
        <button className="button" onClick={()=>updateProject(project.id,{scenes:[...project.scenes,newScene()]})}><Plus size={16}/> {t('addScene')}</button>
        {project.scenes.map((s,i)=><section className="studio-scene" key={s.id} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();moveScene(e.dataTransfer.getData('text/plain'),i)}}>
          <header><strong draggable onDragStart={e=>e.dataTransfer.setData('text/plain',s.id)}>{t('scene')} {i+1}</strong>
            <button className="icon-button" aria-label={t('moveSceneUp')} disabled={!i} onClick={()=>moveScene(s.id,i-1)}><ArrowUp size={15}/></button>
            <button className="icon-button" aria-label={t('moveSceneDown')} disabled={i===project.scenes.length-1} onClick={()=>moveScene(s.id,i+1)}><ArrowDown size={15}/></button>
            <button className="icon-button" aria-label={t('deleteScene')} onClick={()=>updateProject(project.id,{scenes:project.scenes.filter(x=>x.id!==s.id)})}><X size={15}/></button></header>
          <div className="studio-frame">{board?.cards.some(c=>c.id===s.mediaId) ? board.cards.filter(c=>c.id===s.mediaId).map(card=><MaterialImage key={card.id} card={card}/>) : <span>{t('addAnImageOrVideoForThisScene')}</span>}</div>
          <div className="studio-fields">
            <Field label={t('sceneTitle')} value={s.title} save={title=>updateScene(s.id,{title})}/>
            <Field label={t('durationSec')} type="number" value={String(s.duration)} save={value=>updateScene(s.id,{duration:Math.max(0,Number(value)||0)})}/>
            <Field label={t('shotDescription')} multiline value={s.frame} save={frame=>updateScene(s.id,{frame})}/>
            <Field label={t('voiceOverText')} multiline value={s.voice} save={voice=>updateScene(s.id,{voice})}/>
          </div>
          <div className="studio-actions"><GlassSelect label={t('sceneMedia')} value={board?.cards.some(c=>c.id===s.mediaId)?s.mediaId!:''}
            options={[{value:'',label:t('noMedia')},...(board?.cards.filter(c=>c.kind==='image'||c.kind==='video').map(c=>({value:c.id,label:materialName(c)}))??[])]}
            change={mediaId=>updateScene(s.id,{mediaId:mediaId||undefined})}/>
          {board&&<FileInput label={t('uploadShot')} accept="image/*,video/*" add={file=>addMaterial(file,s)}/>}</div>
        </section>)}
      </section>}
      {(idea||project&&tab==='materials')&&<section className="studio-list">
        <div className="studio-actions">{!board&&<button className="button" onClick={()=>{const created=newBrief(item.title,item.platform).board;commit(project?{...data,projects:data.projects.map(p=>p.id===project.id?{...p,boardId:created.id}:p)}:{...data,ideas:data.ideas.map(i=>i.id===item.id?{...i,boardId:created.id}:i)},created)}}>{t('createReferenceBoard')}</button>}<button className="button" disabled={!board} onClick={()=>go(item.boardId)}><FolderKanban size={16}/> {t('referenceBoard')}</button>
          {board&&<FileInput label={t('attachFile')} add={file=>addMaterial(file)}/>}</div>
        {board&&<LinkInput add={value=>addMaterial(value)}/>}
        {board?.cards.map(c=><button className="studio-row" key={c.id} onClick={()=>openMaterial(board.id,c.id)}><strong>{materialName(c)}</strong><span>{kindLabel(c.kind)}</span></button>)}
      </section>}
      {project&&tab==='tasks'&&<section className="studio-list"><TaskInput add={text=>updateProject(project.id,{tasks:[...project.tasks,{id:uid(),text,done:false}]})}/>
        {project.tasks.map(task=><div className="studio-task" key={task.id}><label><input type="checkbox" checked={task.done} onChange={()=>updateProject(project.id,{tasks:project.tasks.map(t=>t.id===task.id?{...t,done:!t.done}:t)})}/>{task.text}</label>
          <button className="icon-button" aria-label={t('deleteTask', task.text)} onClick={()=>updateProject(project.id,{tasks:project.tasks.filter(t=>t.id!==task.id)})}><X size={15}/></button></div>)}</section>}
    </>}
    {box&&<div className="selection-box" style={{left:Math.min(box.x,box.endX),top:Math.min(box.y,box.endY),width:Math.abs(box.endX-box.x),height:Math.abs(box.endY-box.y)}}/>}
    <ObjectMenu position={context} close={()=>setContext(undefined)} actions={context?.create ? [{
      title: context.create === 'idea' ? t('createIdea') : t('createProject'),
      icon: <Plus size={16} />,
      action: () => setCreate(context.create),
    }] : !picked ? [] :context?.status&&contextProject?statuses().map(option=>({title:option.label,action:()=>commit({...data,projects:data.projects.map(p=>selected.includes(p.id)?{...p,status:option.value}:p)})})):[
      {title:t('open'),action:()=>contextProject?select(contextProject):setIdea(picked.id)},
      {title:t('rename'),action:()=>{const title=window.prompt(t('name'),picked.title)?.trim();if(title)commit({...data,projects:data.projects.map(p=>p.id===picked.id?{...p,title}:p),ideas:data.ideas.map(i=>i.id===picked.id?{...i,title}:i)})}},
      {title:t('duplicate'),action:()=>duplicate(picked)},
      ...(contextProject?[{title:t('changeStatus'),action:()=>setContext({...context!,status:true})}]:[]),
      {title:t('delete'),danger:true,action:()=>setDeleteIds([...selected])},
    ]}/>
    {deleteIds&&<DeleteStudioDialog close={()=>setDeleteIds(undefined)} remove={()=>{commit({...data,projects:data.projects.filter(p=>!deleteIds.includes(p.id)),ideas:data.ideas.filter(i=>!deleteIds.includes(i.id))});setSelected([]);setDeleteIds(undefined)}}/>}
    {managePlatforms&&<PlatformDialog data={data} commit={commit} close={()=>setManagePlatforms(false)}/>}
    {create&&<CreateDialog platforms={platforms.filter(p=>!p.deleted)} kind={create} close={()=>setCreate(undefined)} create={(title,platform,format)=>{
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
  <div className="studio-card-body"><strong>{entry.title}</strong><span>{project?labelOf(statuses(),project.status):t('idea')}</span>{project&&<><progress value={done} max={total||1}/><small>{t('taskCountLabel')} {done} / {total}</small></>}</div>
 </button>
}

function DeleteStudioDialog({close,remove}:{close:()=>void;remove:()=>void}) {
 const [closing,setClosing]=useState(false)
 const finish=useRef<()=>void>(close)
 const dismiss=(action:()=>void)=>{if(closing)return;finish.current=action;setClosing(true)}
 useEffect(()=>{if(!closing)return;const timer=window.setTimeout(()=>finish.current(),180);return ()=>window.clearTimeout(timer)},[closing])
 return <WorkspaceDialog title={t('deleteProjectsAndIdeas')} className={`studio-delete-dialog${closing?' is-closing':''}`} close={()=>dismiss(close)}>
  <div className="settings-content"><p>{t('confirmStudioDelete')}</p>
   <footer className="backup-actions"><button type="button" className="button" data-initial-focus onClick={()=>dismiss(close)}>{t('cancel')}</button><button type="button" className="button danger" onClick={()=>dismiss(remove)}>{t('delete')}</button></footer>
  </div>
 </WorkspaceDialog>
}

function StudioTabs({label,active,children}:{label:string;active:string;children:ReactNode}) {
 const ref=useRef<HTMLElement>(null)
 useVerticalMorph(ref, 'button', '[aria-pressed="true"]', active, 'horizontal')
 return <nav ref={ref} className="studio-tabs" aria-label={label}><div className="menu-highlight studio-highlight" data-morph-marker aria-hidden="true" hidden/>{children}</nav>
}

function materialName(c:Card) {return c.title||c.embedMetadata?.title||detectEmbed(c.url)?.title||c.url||kindLabel(c.kind)}
function ProjectRow({project,open,draggable=false,platforms}:{platforms:{value:string;label:string}[];project:Project;open:()=>void;draggable?:boolean}) {
 return <button draggable={draggable} onDragStart={e=>e.dataTransfer.setData('text/plain',project.id)} className="studio-row" onClick={open}>
  <strong>{project.title}</strong><span>{labelOf(platforms,project.platform)} · {labelOf(statuses(),project.status)}{project.date&&' · '+project.date}</span></button>
}
function FileInput({label,accept,add}:{label:string;accept?:string;add:(file:File)=>void}) {
 return <label className="button studio-file"><FileUp size={16}/>{label}<input type="file" aria-label={label} accept={accept} onChange={e=>{const file=e.target.files?.[0];if(file)add(file);e.target.value=''}}/></label>
}
function LinkInput({add}:{add:(value:string)=>boolean}) {
 const [value,setValue]=useState(''),[error,setError]=useState(false)
 return <form className="studio-inline" onSubmit={e=>{e.preventDefault();if(add(value)){setValue('');setError(false)}else setError(true)}}>
  <input aria-label={t('materialLink')} value={value} onChange={e=>setValue(e.target.value)} placeholder={t('linkAddress')}/>
  <button className="button"><Link2 size={15}/> {t('addLink')}</button>{error&&<span role="alert">{t('enterAValidAddress')}</span>}
 </form>
}
function TaskInput({add}:{add:(value:string)=>void}) {
 const [value,setValue]=useState('')
 return <form className="studio-inline" onSubmit={e=>{e.preventDefault();if(value.trim()){add(value.trim());setValue('')}}}>
  <input aria-label={t('newTask')} value={value} onChange={e=>setValue(e.target.value)} placeholder={t('newTask')}/><button className="button"><Plus size={15}/> {t('add')}</button>
 </form>
}
function CreateDialog({kind,close,create,platforms}:{platforms:{value:string;label:string}[];kind:'idea'|'project';close:()=>void;create:(title:string,platform:Platform,format:Format)=>void}) {
 const [title,setTitle]=useState(''),[platform,setPlatform]=useState<Platform>('tiktok'),[format,setFormat]=useState<Format>('short')
 return <WorkspaceDialog title={kind==='idea'?t('newIdea'):t('newProject')} close={close}><form onSubmit={(e:FormEvent)=>{e.preventDefault();if(title.trim())create(title.trim(),platform,format)}}>
  <label className="field">{t('name')}<input data-initial-focus required value={title} onChange={e=>setTitle(e.target.value)}/></label>
  <GlassSelect label={t('platform')} value={platform} options={platforms} change={setPlatform}/>
  {kind==='project'&&<GlassSelect label={t('projectTemplate')} value={format} options={formats()} change={setFormat}/>}
  <footer className="backup-actions"><button type="button" className="button" onClick={close}>{t('cancel')}</button><button className="button primary">{t('create')}</button></footer>
 </form></WorkspaceDialog>
}
function InlineScript({label,value,save}:{label:string;value:Project['script'][ScriptPart];save:(value:NonNullable<Project['script'][ScriptPart]>)=>void}) {
 const initial=useRef(value?.richText??plainRichText(value?.body??''))
 const draft=useRef(value??{body:''})
 const dirty=useRef(false)
 const latest=useRef(save);latest.current=save
 const flush=()=>{if(dirty.current){dirty.current=false;latest.current(draft.current)}}
 return <section className="studio-script" onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget))flush()}}><h2>{label}</h2>
  <Suspense fallback={<p role="status">{t('loadingEditor')}</p>}><RichEditor value={initial.current} onChange={(richText,body)=>{draft.current={richText,body};dirty.current=true}}/></Suspense>
 </section>
}

function PlatformDialog({data,commit,close}:{data:StudioData;commit:(data:StudioData)=>void;close:()=>void}) {
 const [name,setName]=useState('')
 return <WorkspaceDialog title={t('managePlatforms')} close={close}>
  <form className="studio-inline" onSubmit={e=>{e.preventDefault();if(!name.trim())return;commit({...data,platforms:[...data.platforms??[],{value:'custom:'+uid(),label:name.trim()}]});setName('')}}>
   <input aria-label={t('platformName')} required maxLength={100} value={name} onChange={e=>setName(e.target.value)}/><button className="button">{t('add')}</button>
  </form>
  {(data.platforms??[]).filter(p=>!p.deleted).map(p=><div className="studio-inline" key={p.value}>
   <Field label={t('platformName')} value={p.label} save={label=>{if(label.trim())commit({...data,platforms:data.platforms?.map(item=>item.value===p.value?{...item,label:label.trim()}:item)})}}/>
   <button className="button danger" onClick={()=>commit({...data,platforms:data.platforms?.map(item=>item.value===p.value?{...item,deleted:true}:item)})}>{t('delete')}</button>
  </div>)}<p className="studio-empty">{t('platformRemovalHint')}</p>
 </WorkspaceDialog>
}
