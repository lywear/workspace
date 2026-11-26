import { useEffect, useState } from 'react'
import type { Card } from './model'

export function useImage(image: Card['image']) {
  const [source, setSource] = useState('')
  useEffect(() => {
    if (!(image instanceof Blob)) return
    const url = URL.createObjectURL(image)
    setSource(url)
    return () => URL.revokeObjectURL(url)
  }, [image])
  return typeof image === 'string' ? image : image ? source : ''
}
