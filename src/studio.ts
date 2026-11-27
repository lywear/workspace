import { t, type MessageKey } from './language'
import type { JSONContent } from '@tiptap/react'
import { newCard, safeUrl, uid, type Board, type Task } from './model'
import { detectEmbed } from './embeds'
import { fileKind } from './mediaTypes'

export const platforms = [{value:'tiktok',label:'TikTok'},{value:'youtube',label:'YouTube'}, ...['Instagram','Twitch','Telegram','VK'].map(label=>({value:label.toLowerCase(),label}))] as const
export const statuses = () => [
  {value:'idea',label:t('ideas')},{value:'prep',label:t('preparation')},{value:'shoot',label:t('filming')},
  {value:'edit',label:t('editing')},{value:'ready',label:t('readyToPublish')},{value:'published',label:t('published')},
] as const
export const formats = () => [
  {value:'short',label:t('shortVideo')},{value:'long',label:t('longYoutubeVideo')},
  {value:'review',label:t('review')},{value:'experiment',label:t('technicalExperiment')},
] as const
export const scriptParts = () => [{value:'hook',label:t('hook')},{value:'main',label:t('mainSection')},{value:'ending',label:t('ending')}] as const
export type Platform = string
export type CustomPlatform = { value:string; label:string; deleted?:boolean }
export function studioPlatforms(data:StudioData):CustomPlatform[] {
  const list:CustomPlatform[]=[...platforms,...data.platforms??[]]
  for(const item of [...data.ideas,...data.projects]) if(!list.some(p=>p.value===item.platform)) list.push({value:item.platform,label:item.platform})
  return list
}
export type Status = ReturnType<typeof statuses>[number]['value']
export type Format = ReturnType<typeof formats>[number]['value']
export type ScriptPart = ReturnType<typeof scriptParts>[number]['value']
export type Brief = { id:string; title:string; description:string; category:string; tags:string; platform:Platform; boardId:string }
export type Scene = { id:string; title:string; frame:string; voice:string; duration:number; mediaId?:string }
export type Project = Brief & { format:Format; status:Status; date:string; script:Partial<Record<ScriptPart,{body:string; richText?:JSONContent}>>; scenes:Scene[]; tasks:Task[] }
export type StudioData = { ideas:Brief[]; projects:Project[]; platforms?:CustomPlatform[] }
export const emptyStudio: StudioData = {ideas:[],projects:[]}
export const newScene = ():Scene => ({id:uid(),title:'',frame:'',voice:'',duration:5})

export function newBrief(title:string, platform:Platform) {
  const board:Board = { id:uid(),name:title+t('referenceBoardSuffix'),color:'#888888',updated:Date.now(),cards:[],connections:[] }
  return { board, brief:{id:uid(),title,platform,category:'',description:'',tags:'',boardId:board.id} satisfies Brief }
}
const taskSets:Record<Format, MessageKey[]> = {
  short:['reviewTheOpeningSeconds','prepareAVerticalShot','addSubtitles'],
  long:['outlineTheEpisode','prepareTheThumbnail','reviewTheChapters'],
  review:['defineTheCriteria','filmExamples','writeAConclusion'],
  experiment:['writeTheHypothesis','recordTheConditions','prepareTheResults'],
}
export function makeProject(brief:Brief, format:Format):Project {
  return {...brief,format,status:'idea',date:'',script:{},scenes:[],tasks:taskSets[format].map(key=>({id:uid(),text:t(key),done:false}))}
}
export function studioMaterial(board:Board, value:File|string) {
  const x=240+(board.cards.length%4)*300, y=200+Math.floor(board.cards.length/4)*320
  if (typeof value !== 'string') {
    const kind=fileKind(value)
    return {...newCard(kind,x,y),title:value.name,...(kind==='image'?{image:value}:{attachment:value})}
  }
  const url=safeUrl(value)
  if (!url?.hostname.includes('.') || /\s/.test(value.trim())) return
  return {...newCard(detectEmbed(url.href)?'embed':'link',x,y),url:url.href,title:''}
}
