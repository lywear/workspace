import type { JSONContent } from '@tiptap/react'
import { newCard, safeUrl, uid, type Board, type Task } from './model'
import { detectEmbed } from './embeds'
import { fileKind } from './mediaTypes'

export const platforms = [{value:'tiktok',label:'TikTok'},{value:'youtube',label:'YouTube'}] as const
export const statuses = [
  {value:'idea',label:'Идеи'},{value:'prep',label:'Подготовка'},{value:'shoot',label:'Съёмка'},
  {value:'edit',label:'Монтаж'},{value:'ready',label:'Готово'},{value:'published',label:'Опубликовано'},
] as const
export const formats = [
  {value:'short',label:'Короткий ролик'},{value:'long',label:'Длинное YouTube-видео'},
  {value:'review',label:'Обзор'},{value:'experiment',label:'Технический эксперимент'},
] as const
export const scriptParts = [{value:'hook',label:'Хук'},{value:'main',label:'Основная часть'},{value:'ending',label:'Концовка'}] as const
export type Platform = typeof platforms[number]['value']
export type Status = typeof statuses[number]['value']
export type Format = typeof formats[number]['value']
export type ScriptPart = typeof scriptParts[number]['value']
export type Brief = { id:string; title:string; description:string; category:string; tags:string; platform:Platform; boardId:string }
export type Scene = { id:string; title:string; frame:string; voice:string; duration:number; mediaId?:string }
export type Project = Brief & { format:Format; status:Status; date:string; script:Partial<Record<ScriptPart,{body:string; richText?:JSONContent}>>; scenes:Scene[]; tasks:Task[] }
export type StudioData = { ideas:Brief[]; projects:Project[] }
export const emptyStudio: StudioData = {ideas:[],projects:[]}
export const newScene = ():Scene => ({id:uid(),title:'',frame:'',voice:'',duration:5})

export function newBrief(title:string, platform:Platform) {
  const board:Board = { id:uid(),name:title+' · Референсы',color:'#888888',updated:Date.now(),cards:[],connections:[] }
  return { board, brief:{id:uid(),title,platform,category:'',description:'',tags:'',boardId:board.id} satisfies Brief }
}
const taskSets:Record<Format,string[]> = {
  short:['Проверить первые секунды','Подготовить вертикальный кадр','Добавить субтитры'],
  long:['Собрать структуру выпуска','Подготовить обложку','Проверить главы'],
  review:['Собрать критерии','Снять примеры','Сформулировать вывод'],
  experiment:['Записать гипотезу','Зафиксировать условия','Подготовить результаты'],
}
export function makeProject(brief:Brief, format:Format):Project {
  return {...brief,format,status:'idea',date:'',script:{},scenes:[],tasks:taskSets[format].map(text=>({id:uid(),text,done:false}))}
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
